const express = require('express');
const cors = require('cors');
const pool = require('./db');
const { authMiddleware, requireRole, requireOwnerAccess } = require('./auth');
const { initElasticsearch, indexExpress, deleteFromIndex, searchExpresses } = require('./elasticsearch');

const app = express();
const PORT = process.env.PORT || 3002;

app.use(cors());
app.use(express.json());

app.get('/health', (_, res) => res.json({ status: 'ok', service: 'bus-service' }));

// Sync all expresses to Elasticsearch on startup
async function syncToElasticsearch() {
  const result = await pool.query("SELECT * FROM expresses WHERE status = 'active'");
  for (const row of result.rows) {
    await indexExpress(row);
  }
  console.log(`Synced ${result.rows.length} expresses to Elasticsearch`);
}

// ─── SEARCH (Customer) ───────────────────────────────────────────
app.get('/api/expresses/search', async (req, res) => {
  try {
    const { origin, destination, date, leaving_time, place } = req.query;

    // Try Elasticsearch first
    const esResults = await searchExpresses({
      origin: origin || (place ? place.split(' to ')[0]?.trim() : undefined),
      destination: destination || (place ? place.split(' to ')[1]?.trim() : undefined),
      date,
      leaving_time,
    });

    if (esResults) {
      // Enrich with owner name
      const enriched = await enrichWithOwner(esResults);
      return res.json(enriched);
    }

    // Fallback: PostgreSQL search
    let query = `
      SELECT e.*, bo.name as owner_name, bo.company_code
      FROM expresses e
      JOIN bus_owners bo ON e.owner_id = bo.id
      WHERE e.status = 'active'
    `;
    const params = [];
    let idx = 1;

    if (origin) {
      query += ` AND e.origin ILIKE $${idx++}`;
      params.push(`%${origin}%`);
    }
    if (destination) {
      query += ` AND e.destination ILIKE $${idx++}`;
      params.push(`%${destination}%`);
    }
    if (place) {
      query += ` AND e.place ILIKE $${idx++}`;
      params.push(`%${place}%`);
    }
    if (date) {
      query += ` AND e.travel_date = $${idx++}`;
      params.push(date);
    }
    if (leaving_time) {
      query += ` AND e.leaving_time = $${idx++}`;
      params.push(leaving_time);
    }

    query += ' ORDER BY e.travel_date, e.leaving_time';
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Search failed' });
  }
});

async function enrichWithOwner(expresses) {
  if (!expresses.length) return [];
  const ids = [...new Set(expresses.map((e) => e.owner_id))];
  const owners = await pool.query('SELECT id, name, company_code FROM bus_owners WHERE id = ANY($1)', [ids]);
  const ownerMap = Object.fromEntries(owners.rows.map((o) => [o.id, o]));
  return expresses.map((e) => ({
    ...e,
    owner_name: ownerMap[e.owner_id]?.name,
    company_code: ownerMap[e.owner_id]?.company_code,
  }));
}

// ─── GET single express ──────────────────────────────────────────
app.get('/api/expresses/:id', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT e.*, bo.name as owner_name, bo.company_code
       FROM expresses e JOIN bus_owners bo ON e.owner_id = bo.id
       WHERE e.id = $1`,
      [req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Express not found' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch express' });
  }
});

// ─── LIST owner's expresses (data isolation) ─────────────────────
app.get('/api/expresses', authMiddleware, requireOwnerAccess, async (req, res) => {
  try {
    let query = `
      SELECT e.*, bo.name as owner_name
      FROM expresses e JOIN bus_owners bo ON e.owner_id = bo.id
    `;
    const params = [];

    if (req.user.role === 'bus_owner') {
      query += ' WHERE e.owner_id = $1';
      params.push(req.user.owner_id);
    }

    query += ' ORDER BY e.travel_date DESC, e.leaving_time';
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch expresses' });
  }
});

// ─── CREATE express (Bus Owner only, own data) ───────────────────
app.post('/api/expresses', authMiddleware, requireRole('bus_owner', 'admin'), async (req, res) => {
  try {
    const { bus_id, origin, destination, travel_date, leaving_time, total_seats, price_per_seat } = req.body;
    const owner_id = req.user.role === 'admin' ? req.body.owner_id : req.user.owner_id;

    if (!bus_id || !origin || !destination || !travel_date || !leaving_time) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const result = await pool.query(
      `INSERT INTO expresses (owner_id, bus_id, origin, destination, travel_date, leaving_time, total_seats, price_per_seat)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [owner_id, bus_id, origin, destination, travel_date, leaving_time, total_seats || 40, price_per_seat || 15000]
    );

    const express = result.rows[0];
    await indexExpress(express);
    res.status(201).json(express);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Duplicate express for this bus/date/time' });
    }
    console.error(err);
    res.status(500).json({ error: 'Failed to create express' });
  }
});

// ─── UPDATE express (data isolation) ─────────────────────────────
app.put('/api/expresses/:id', authMiddleware, requireRole('bus_owner', 'admin'), async (req, res) => {
  try {
    const existing = await pool.query('SELECT * FROM expresses WHERE id = $1', [req.params.id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Express not found' });
    }

    const express = existing.rows[0];
    if (req.user.role === 'bus_owner' && express.owner_id !== req.user.owner_id) {
      return res.status(403).json({ error: 'You can only edit your own expresses' });
    }

    const { bus_id, origin, destination, travel_date, leaving_time, total_seats, price_per_seat, status } = req.body;
    const result = await pool.query(
      `UPDATE expresses SET
        bus_id = COALESCE($1, bus_id),
        origin = COALESCE($2, origin),
        destination = COALESCE($3, destination),
        travel_date = COALESCE($4, travel_date),
        leaving_time = COALESCE($5, leaving_time),
        total_seats = COALESCE($6, total_seats),
        price_per_seat = COALESCE($7, price_per_seat),
        status = COALESCE($8, status),
        updated_at = CURRENT_TIMESTAMP
       WHERE id = $9 RETURNING *`,
      [bus_id, origin, destination, travel_date, leaving_time, total_seats, price_per_seat, status, req.params.id]
    );

    await indexExpress(result.rows[0]);
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update express' });
  }
});

// ─── DELETE express (data isolation) ─────────────────────────────
app.delete('/api/expresses/:id', authMiddleware, requireRole('bus_owner', 'admin'), async (req, res) => {
  try {
    const existing = await pool.query('SELECT * FROM expresses WHERE id = $1', [req.params.id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Express not found' });
    }

    if (req.user.role === 'bus_owner' && existing.rows[0].owner_id !== req.user.owner_id) {
      return res.status(403).json({ error: 'You can only delete your own expresses' });
    }

    await pool.query('DELETE FROM expresses WHERE id = $1', [req.params.id]);
    await deleteFromIndex(req.params.id);
    res.json({ message: 'Express deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete express' });
  }
});

// Internal endpoint for booking service
app.get('/internal/expresses/:id', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM expresses WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Internal error' });
  }
});

async function start() {
  await initElasticsearch();
  await syncToElasticsearch();
  app.listen(PORT, () => console.log(`Bus Service running on port ${PORT}`));
}

start();
