import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api, createSeatWebSocket } from '../api';

const SEAT_COLORS = {
  available: 'bg-green-100 border-green-400 text-green-800 hover:bg-green-200 cursor-pointer',
  booked: 'bg-red-100 border-red-400 text-red-400 cursor-not-allowed',
  locked: 'bg-amber-100 border-amber-400 text-amber-600 cursor-not-allowed',
  selected: 'bg-blue-500 border-blue-600 text-white',
};

export default function SeatSelection() {
  const { expressId } = useParams();
  const navigate = useNavigate();
  const [express, setExpress] = useState(null);
  const [seatData, setSeatData] = useState(null);
  const [selectedSeat, setSelectedSeat] = useState(null);
  const [lockInfo, setLockInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState('');

  const loadSeats = useCallback(async () => {
    try {
      const [expressInfo, seats] = await Promise.all([
        api.getExpress(expressId),
        api.getSeats(expressId),
      ]);
      setExpress(expressInfo);
      setSeatData(seats);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [expressId]);

  useEffect(() => {
    loadSeats();
  }, [loadSeats]);

  // Real-time WebSocket updates
  useEffect(() => {
    const ws = createSeatWebSocket(expressId, (data) => {
      if (data.type === 'seat_update') {
        setSeatData((prev) => {
          if (!prev) return prev;
          const seats = prev.seats.map((s) =>
            s.number === data.seat_number
              ? { ...s, status: data.status === 'available' ? 'available' : data.status === 'booked' ? 'booked' : 'locked' }
              : s
          );
          return {
            ...prev,
            seats,
            available_count: seats.filter((s) => s.status === 'available').length,
          };
        });
      }
    });
    return () => ws.close();
  }, [expressId]);

  const handleSeatClick = async (seat) => {
    if (seat.status !== 'available') return;
    setError('');
    setSelectedSeat(seat.number);

    try {
      const lock = await api.lockSeat(expressId, seat.number);
      setLockInfo(lock);
    } catch (err) {
      setError(err.message);
      setSelectedSeat(null);
      loadSeats();
    }
  };

  const handleConfirmBooking = async () => {
    if (!selectedSeat || !lockInfo) return;
    setBooking(true);
    setError('');
    try {
      const booking = await api.createBooking(expressId, selectedSeat, lockInfo.lock_id);
      navigate(`/payment/${booking.id}`);
    } catch (err) {
      setError(err.message);
      setSelectedSeat(null);
      setLockInfo(null);
      loadSeats();
    } finally {
      setBooking(false);
    }
  };

  const formatPrice = (price) =>
    new Intl.NumberFormat('my-MM', { style: 'currency', currency: 'MMK', maximumFractionDigits: 0 }).format(price);

  if (loading) {
    return <div className="flex justify-center p-12">Loading seat map...</div>;
  }

  if (!express || !seatData) {
    return <div className="text-center p-12 text-red-500">{error || 'Express not found'}</div>;
  }

  const seatsPerRow = 4;
  const rows = [];
  for (let i = 0; i < seatData.seats.length; i += seatsPerRow) {
    rows.push(seatData.seats.slice(i, i + seatsPerRow));
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <Link to="/" className="text-primary-600 text-sm hover:underline mb-4 inline-block">
        ← Back to search
      </Link>

      <div className="card mb-6">
        <h1 className="text-xl font-bold mb-1">
          {express.origin} → {express.destination}
        </h1>
        <p className="text-gray-500 text-sm">
          {express.bus_id} · {express.travel_date?.slice(0, 10)} · Departs {express.leaving_time?.slice(0, 5)}
        </p>
        <p className="text-primary-600 font-semibold mt-2">
          {formatPrice(seatData.price_per_seat)} per seat · {seatData.available_count} available
        </p>
      </div>

      {/* Driver area */}
      <div className="card mb-4">
        <div className="bg-gray-200 rounded-lg py-2 text-center text-sm text-gray-500 mb-6">
          ▲ Front / Driver
        </div>

        {/* Seat grid */}
        <div className="space-y-3">
          {rows.map((row, rowIdx) => (
            <div key={rowIdx} className="flex justify-center gap-3">
              {row.map((seat) => {
                const isSelected = selectedSeat === seat.number;
                const colorClass = isSelected
                  ? SEAT_COLORS.selected
                  : SEAT_COLORS[seat.status] || SEAT_COLORS.available;

                return (
                  <button
                    key={seat.number}
                    onClick={() => handleSeatClick(seat)}
                    disabled={seat.status !== 'available'}
                    className={`w-14 h-14 rounded-lg border-2 flex flex-col items-center justify-center text-xs font-medium transition-all ${colorClass}`}
                    title={`Seat ${seat.number} - ${seat.status}`}
                  >
                    <span className="text-[10px] opacity-70">Seat</span>
                    <span className="font-bold">{seat.number}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap justify-center gap-4 mt-8 pt-4 border-t border-gray-100">
          {[
            { status: 'available', label: 'Available', class: SEAT_COLORS.available },
            { status: 'selected', label: 'Selected', class: SEAT_COLORS.selected },
            { status: 'locked', label: 'Being Booked', class: SEAT_COLORS.locked },
            { status: 'booked', label: 'Booked', class: SEAT_COLORS.booked },
          ].map((item) => (
            <div key={item.status} className="flex items-center gap-2 text-xs text-gray-600">
              <div className={`w-4 h-4 rounded border-2 ${item.class.split(' ').slice(0, 2).join(' ')}`} />
              {item.label}
            </div>
          ))}
        </div>
      </div>

      {error && (
        <div className="bg-red-50 text-red-600 text-sm p-3 rounded-lg mb-4">{error}</div>
      )}

      {selectedSeat && lockInfo && (
        <div className="card bg-blue-50 border-blue-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="font-semibold">Seat {selectedSeat} selected</p>
              <p className="text-sm text-gray-600">
                Locked for 5 minutes · Total: {formatPrice(seatData.price_per_seat)}
              </p>
              <p className="text-xs text-amber-600 mt-1">
                Real-time updates enabled — other users see this seat as locked
              </p>
            </div>
            <button
              onClick={handleConfirmBooking}
              disabled={booking}
              className="btn-primary whitespace-nowrap"
            >
              {booking ? 'Processing...' : 'Proceed to Payment'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
