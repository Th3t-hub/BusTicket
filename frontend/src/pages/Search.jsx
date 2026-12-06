import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';

export default function Search() {
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [date, setDate] = useState('');
  const [leavingTime, setLeavingTime] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();

  const handleSearch = async (e) => {
    e.preventDefault();
    setLoading(true);
    setSearched(true);
    try {
      const params = {};
      if (origin) params.origin = origin;
      if (destination) params.destination = destination;
      if (date) params.date = date;
      if (leavingTime) params.leaving_time = leavingTime;
      const data = await api.searchExpresses(params);
      setResults(data);
    } catch (err) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleBook = (expressId) => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (user.role !== 'customer') {
      alert('Only customers can book tickets. Please login as a customer.');
      return;
    }
    navigate(`/seats/${expressId}`);
  };

  const formatTime = (time) => {
    if (!time) return '';
    return time.slice(0, 5);
  };

  const formatPrice = (price) =>
    new Intl.NumberFormat('my-MM', { style: 'currency', currency: 'MMK', maximumFractionDigits: 0 }).format(price);

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Find Your Bus</h1>
        <p className="text-gray-500">Search across 5 major bus companies in Myanmar</p>
      </div>

      <form onSubmit={handleSearch} className="card mb-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">From</label>
            <input
              className="input-field"
              placeholder="Yangon"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">To</label>
            <input
              className="input-field"
              placeholder="Mandalay"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
            <input
              type="date"
              className="input-field"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Departure Time</label>
            <input
              type="time"
              className="input-field"
              value={leavingTime}
              onChange={(e) => setLeavingTime(e.target.value)}
            />
          </div>
        </div>
        <button type="submit" className="btn-primary w-full mt-4" disabled={loading}>
          {loading ? 'Searching...' : 'Search Buses'}
        </button>
      </form>

      {searched && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">
            {results.length} bus{results.length !== 1 ? 'es' : ''} found
          </h2>

          {results.length === 0 ? (
            <div className="card text-center text-gray-500 py-12">
              No buses match your search. Try different dates or routes.
            </div>
          ) : (
            results.map((bus) => (
              <div key={bus.id} className="card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-medium bg-primary-100 text-primary-700 px-2 py-0.5 rounded">
                      {bus.company_code || bus.bus_id?.split('-')[0]}
                    </span>
                    <span className="text-sm text-gray-500">{bus.owner_name}</span>
                  </div>
                  <h3 className="text-lg font-semibold">
                    {bus.origin} → {bus.destination}
                  </h3>
                  <div className="flex flex-wrap gap-4 mt-2 text-sm text-gray-600">
                    <span>Bus: {bus.bus_id}</span>
                    <span>Date: {bus.travel_date?.slice(0, 10)}</span>
                    <span>Departs: {formatTime(bus.leaving_time)}</span>
                    <span>{bus.total_seats} seats</span>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <div className="text-2xl font-bold text-primary-600">
                      {formatPrice(bus.price_per_seat)}
                    </div>
                    <div className="text-xs text-gray-500">per seat</div>
                  </div>
                  <button onClick={() => handleBook(bus.id)} className="btn-primary whitespace-nowrap">
                    Select Seats
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
