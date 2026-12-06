const express = require('express');
const cors = require('cors');
const http = require('http');
const multer = require('multer');
const path = require('path');
const axios = require('axios');
const pool = require('./db');
const { authMiddleware, requireRole } = require('./auth');
const { acquireLock, releaseLock, extendLock, getLockedSeats } = require('./redisLock');
const { initWebSocket, broadcastSeatUpdate } = require('./websocket');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3003;
const BUS_SERVICE_URL = process.env.BUS_SERVICE_URL || 'http://localhost:3002';

const upload = multer({
  dest: path.join(__dirname, '../uploads'),
  limits: { fileSize: 5 * 1024 * 1024 },
});

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.get('/health', (_, res) => res.json({ status: 'ok', service: 'booking-service' }));

// ─── GET seat availability for an express ───────────────────────
app.get('/api/bookings/seats/:expressId', async (req, res) => {
  try {
    const { expressId } = req.params;

    const expressRes = await axios.get(`${BUS_SERVICE_URL}/internal/expresses/${expressId}`);
    const express = expressRes.data;

    const booked = await pool.query(
      "SELECT seat_number FROM bookings WHERE express_id = $1 AND status != 'cancelled'",
      [expressId]
    );
    const bookedSeats = booked.rows.map((r) => r.seat_number);
    const lockedSeats = await getLockedSeats(expressId, express.total_seats);

    const seats = [];
    for (let i = 1; i <= express.total_seats; i++) {
      let status = 'available';
      if (bookedSeats.includes(i)) status = 'booked';
      else if (lockedSeats.includes(i)) status = 'locked';
      seats.push({ number: i, status });
    }

    res.json({
      express_id: expressId,
      total_seats: express.total_seats,
      price_per_seat: express.price_per_seat,
      seats,
      available_count: seats.filter((s) => s.status === 'available').length,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch seat availability' });
  }
});

// ─── LOCK a seat (step 1 of booking) ─────────────────────────────
app.post('/api/bookings/lock-seat', authMiddleware, requireRole('customer'), async (req, res) => {
  try {
    const { express_id, seat_number } = req.body;
    if (!express_id || !seat_number) {
      return res.status(400).json({ error: 'express_id and seat_number required' });
    }

    // Check if already booked
    const existing = await pool.query(
      "SELECT id FROM bookings WHERE express_id = $1 AND seat_number = $2 AND status != 'cancelled'",
      [express_id, seat_number]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Seat already booked' });
    }

    // Acquire distributed lock
    const lock = await acquireLock(express_id, seat_number, req.user.id);
    if (!lock.acquired) {
      return res.status(409).json({
        error: 'Seat is being booked by another user. Please choose a different seat.',
        code: 'SEAT_LOCKED',
      });
    }

    broadcastSeatUpdate(express_id, {
      seat_number,
      status: 'locked',
      express_id,
    });

    res.json({
      message: 'Seat locked for 5 minutes. Complete your booking.',
      lock_id: lock.lockId,
      express_id,
      seat_number,
      expires_in_seconds: 300,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to lock seat' });
  }
});

// ─── CREATE booking (step 2 — after seat lock) ───────────────────
app.post('/api/bookings', authMiddleware, requireRole('customer'), async (req, res) => {
  const client = await pool.connect();
  try {
    const { express_id, seat_number, lock_id } = req.body;
    if (!express_id || !seat_number || !lock_id) {
      return res.status(400).json({ error: 'express_id, seat_number, and lock_id required' });
    }

    // Verify lock ownership (don't re-acquire — just check existing lock)
    const { getRedis } = require('./redisLock');
    const redis = getRedis();
    const key = `seat_lock:${express_id}:${seat_number}`;
    const currentLock = await redis.get(key);
    if (!currentLock || !currentLock.startsWith(req.user.id)) {
      return res.status(409).json({ error: 'Seat lock expired or invalid. Please select again.' });
    }

    const expressRes = await axios.get(`${BUS_SERVICE_URL}/internal/expresses/${express_id}`);
    const express = expressRes.data;
    const total_amount = parseFloat(express.price_per_seat);

    await client.query('BEGIN');

    const result = await client.query(
      `INSERT INTO bookings (express_id, customer_id, seat_number, status, total_amount)
       VALUES ($1, $2, $3, 'pending_payment', $4)
       RETURNING *`,
      [express_id, req.user.id, seat_number, total_amount]
    );

    await client.query('COMMIT');

    // Keep lock until payment or timeout
    broadcastSeatUpdate(express_id, {
      seat_number,
      status: 'pending',
      express_id,
    });

    res.status(201).json(result.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Seat already booked' });
    }
    console.error(err);
    res.status(500).json({ error: 'Booking failed' });
  } finally {
    client.release();
  }
});

// ─── SUBMIT payment receipt ─────────────────────────────────────
app.post('/api/bookings/:id/payment', authMiddleware, requireRole('customer'), upload.single('bill_image'), async (req, res) => {
  try {
    const { bill_number } = req.body;
    const bookingId = req.params.id;

    const booking = await pool.query('SELECT * FROM bookings WHERE id = $1', [bookingId]);
    if (booking.rows.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }
    if (booking.rows[0].customer_id !== req.user.id) {
      return res.status(403).json({ error: 'Not your booking' });
    }
    if (booking.rows[0].status !== 'pending_payment') {
      return res.status(400).json({ error: 'Booking is not pending payment' });
    }

    const billImageUrl = req.file ? `/uploads/${req.file.filename}` : null;

    await pool.query('BEGIN');

    await pool.query(
      `UPDATE bookings SET status = 'confirmed', transaction_bill = $1, bill_image_url = $2, updated_at = CURRENT_TIMESTAMP
       WHERE id = $3`,
      [bill_number, billImageUrl, bookingId]
    );

    await pool.query(
      'INSERT INTO payment_receipts (booking_id, bill_number, bill_image_url) VALUES ($1, $2, $3)',
      [bookingId, bill_number, billImageUrl]
    );

    await pool.query('COMMIT');

    const b = booking.rows[0];
    await releaseLock(b.express_id, b.seat_number, `${req.user.id}:${Date.now()}`);
    // Force release regardless of lock id match after confirmation
    const { getRedis } = require('./redisLock');
    await getRedis().del(`seat_lock:${b.express_id}:${b.seat_number}`);

    broadcastSeatUpdate(b.express_id, {
      seat_number: b.seat_number,
      status: 'booked',
      express_id: b.express_id,
    });

    const updated = await pool.query('SELECT * FROM bookings WHERE id = $1', [bookingId]);
    res.json(updated.rows[0]);
  } catch (err) {
    await pool.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Payment submission failed' });
  }
});

// ─── GET customer's bookings ──────────────────────────────────────
app.get('/api/bookings/my', authMiddleware, requireRole('customer'), async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT b.*, e.origin, e.destination, e.travel_date, e.leaving_time, e.bus_id,
              bo.name as owner_name
       FROM bookings b
       JOIN expresses e ON b.express_id = e.id
       JOIN bus_owners bo ON e.owner_id = bo.id
       WHERE b.customer_id = $1
       ORDER BY b.created_at DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch bookings' });
  }
});

// ─── CANCEL booking ───────────────────────────────────────────────
app.post('/api/bookings/:id/cancel', authMiddleware, requireRole('customer'), async (req, res) => {
  try {
    const booking = await pool.query('SELECT * FROM bookings WHERE id = $1', [req.params.id]);
    if (booking.rows.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }
    const b = booking.rows[0];
    if (b.customer_id !== req.user.id) {
      return res.status(403).json({ error: 'Not your booking' });
    }
    if (b.status === 'cancelled') {
      return res.status(400).json({ error: 'Already cancelled' });
    }

    await pool.query(
      "UPDATE bookings SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = $1",
      [req.params.id]
    );

    const { getRedis } = require('./redisLock');
    await getRedis().del(`seat_lock:${b.express_id}:${b.seat_number}`);

    broadcastSeatUpdate(b.express_id, {
      seat_number: b.seat_number,
      status: 'available',
      express_id: b.express_id,
    });

    res.json({ message: 'Booking cancelled' });
  } catch (err) {
    res.status(500).json({ error: 'Cancel failed' });
  }
});

// ─── Admin: all bookings ──────────────────────────────────────────
app.get('/api/bookings', authMiddleware, requireRole('admin'), async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT b.*, e.origin, e.destination, u.full_name as customer_name, u.email as customer_email
       FROM bookings b
       JOIN expresses e ON b.express_id = e.id
       JOIN users u ON b.customer_id = u.id
       ORDER BY b.created_at DESC LIMIT 100`
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch bookings' });
  }
});

// Extend seat lock (heartbeat from payment page)
app.post('/api/bookings/extend-lock', authMiddleware, async (req, res) => {
  const { express_id, seat_number, lock_id } = req.body;
  const extended = await extendLock(express_id, seat_number, lock_id);
  res.json({ extended });
});

initWebSocket(server);
server.listen(PORT, () => console.log(`Booking Service running on port ${PORT}`));
