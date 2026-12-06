import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../api';

export default function Payment() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const [billNumber, setBillNumber] = useState('');
  const [billImage, setBillImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [bookings, setBookings] = useState([]);

  useEffect(() => {
    api.getMyBookings().then(setBookings).catch(console.error);
  }, []);

  const booking = bookings.find((b) => b.id === bookingId);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!billNumber.trim()) {
      setError('Please enter your transaction bill number');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await api.submitPayment(bookingId, billNumber, billImage);
      navigate('/my-bookings');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const formatPrice = (price) =>
    new Intl.NumberFormat('my-MM', { style: 'currency', currency: 'MMK', maximumFractionDigits: 0 }).format(price);

  return (
    <div className="max-w-lg mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold mb-6">Payment Confirmation</h1>

      {booking && (
        <div className="card mb-6 bg-gray-50">
          <h2 className="font-semibold mb-2">Booking Summary</h2>
          <div className="text-sm space-y-1 text-gray-600">
            <p>Route: {booking.origin} → {booking.destination}</p>
            <p>Date: {booking.travel_date?.slice(0, 10)} at {booking.leaving_time?.slice(0, 5)}</p>
            <p>Seat: {booking.seat_number}</p>
            <p className="text-lg font-bold text-primary-600 pt-2">
              Total: {formatPrice(booking.total_amount)}
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="card space-y-4">
        <p className="text-sm text-gray-600">
          After making your bank transfer or mobile payment, enter the transaction reference number below.
        </p>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Transaction Bill Number *
          </label>
          <input
            className="input-field"
            placeholder="e.g. TXN-20240710-12345"
            value={billNumber}
            onChange={(e) => setBillNumber(e.target.value)}
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Upload Receipt (optional)
          </label>
          <input
            type="file"
            accept="image/*"
            className="input-field py-1.5"
            onChange={(e) => setBillImage(e.target.files[0])}
          />
          <p className="text-xs text-gray-400 mt-1">PNG, JPG up to 5MB</p>
        </div>

        {error && (
          <div className="bg-red-50 text-red-600 text-sm p-3 rounded-lg">{error}</div>
        )}

        <button type="submit" className="btn-primary w-full" disabled={loading}>
          {loading ? 'Submitting...' : 'Submit Payment & Confirm Booking'}
        </button>
      </form>
    </div>
  );
}
