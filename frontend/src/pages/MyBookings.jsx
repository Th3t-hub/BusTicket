import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

const STATUS_STYLES = {
  pending_payment: 'bg-amber-100 text-amber-800',
  confirmed: 'bg-green-100 text-green-800',
  cancelled: 'bg-gray-100 text-gray-600',
};

const STATUS_LABELS = {
  pending_payment: 'Pending Payment',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
};

export default function MyBookings() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getMyBookings()
      .then(setBookings)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleCancel = async (id) => {
    if (!confirm('Cancel this booking?')) return;
    try {
      await api.cancelBooking(id);
      setBookings((prev) =>
        prev.map((b) => (b.id === id ? { ...b, status: 'cancelled' } : b))
      );
    } catch (err) {
      alert(err.message);
    }
  };

  const formatPrice = (price) =>
    new Intl.NumberFormat('my-MM', { style: 'currency', currency: 'MMK', maximumFractionDigits: 0 }).format(price);

  if (loading) return <div className="flex justify-center p-12">Loading...</div>;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold mb-6">My Bookings</h1>

      {bookings.length === 0 ? (
        <div className="card text-center py-12 text-gray-500">
          <p>No bookings yet.</p>
          <Link to="/" className="text-primary-600 hover:underline mt-2 inline-block">
            Search for buses
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => (
            <div key={b.id} className="card">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded ${STATUS_STYLES[b.status]}`}>
                      {STATUS_LABELS[b.status]}
                    </span>
                    <span className="text-sm text-gray-500">{b.owner_name}</span>
                  </div>
                  <h3 className="font-semibold text-lg">
                    {b.origin} → {b.destination}
                  </h3>
                  <div className="text-sm text-gray-600 mt-1 space-y-0.5">
                    <p>Bus {b.bus_id} · Seat {b.seat_number}</p>
                    <p>{b.travel_date?.slice(0, 10)} · Departs {b.leaving_time?.slice(0, 5)}</p>
                    <p className="font-medium text-gray-900">{formatPrice(b.total_amount)}</p>
                    {b.transaction_bill && (
                      <p className="text-xs">Bill: {b.transaction_bill}</p>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  {b.status === 'pending_payment' && (
                    <>
                      <Link to={`/payment/${b.id}`} className="btn-primary text-sm">
                        Pay Now
                      </Link>
                      <button onClick={() => handleCancel(b.id)} className="btn-secondary text-sm">
                        Cancel
                      </button>
                    </>
                  )}
                  {b.status === 'confirmed' && (
                    <button onClick={() => handleCancel(b.id)} className="btn-secondary text-sm">
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
