import { useState, useEffect } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';

const EMPTY_FORM = {
  bus_id: '',
  origin: '',
  destination: '',
  travel_date: '',
  leaving_time: '',
  total_seats: 40,
  price_per_seat: 25000,
};

export default function OwnerDashboard() {
  const { user } = useAuth();
  const [expresses, setExpresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadExpresses = () => {
    setLoading(true);
    api.getMyExpresses()
      .then(setExpresses)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadExpresses();
  }, []);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setShowForm(true);
    setError('');
  };

  const openEdit = (express) => {
    setForm({
      bus_id: express.bus_id,
      origin: express.origin,
      destination: express.destination,
      travel_date: express.travel_date?.slice(0, 10),
      leaving_time: express.leaving_time?.slice(0, 5),
      total_seats: express.total_seats,
      price_per_seat: express.price_per_seat,
    });
    setEditingId(express.id);
    setShowForm(true);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editingId) {
        await api.updateExpress(editingId, form);
      } else {
        await api.createExpress(form);
      }
      setShowForm(false);
      loadExpresses();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this express? This cannot be undone.')) return;
    try {
      await api.deleteExpress(id);
      loadExpresses();
    } catch (err) {
      alert(err.message);
    }
  };

  const formatPrice = (price) =>
    new Intl.NumberFormat('my-MM', { style: 'currency', currency: 'MMK', maximumFractionDigits: 0 }).format(price);

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold">Bus Owner Dashboard</h1>
          <p className="text-gray-500 text-sm mt-1">
            Manage your expresses · {user?.full_name}
            {user?.owner_id && ` · Company #${user.owner_id}`}
          </p>
          <p className="text-xs text-amber-600 mt-1">
            Data isolation: you only see and edit your own bus routes
          </p>
        </div>
        <button onClick={openCreate} className="btn-primary">
          + Add New Express
        </button>
      </div>

      {showForm && (
        <div className="card mb-8 border-primary-200">
          <h2 className="text-lg font-semibold mb-4">
            {editingId ? 'Edit Express' : 'Create New Express'}
          </h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Bus ID *</label>
              <input
                className="input-field"
                placeholder="SME-003"
                value={form.bus_id}
                onChange={(e) => setForm({ ...form, bus_id: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Origin *</label>
              <input
                className="input-field"
                placeholder="Yangon"
                value={form.origin}
                onChange={(e) => setForm({ ...form, origin: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Destination *</label>
              <input
                className="input-field"
                placeholder="Mandalay"
                value={form.destination}
                onChange={(e) => setForm({ ...form, destination: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Travel Date *</label>
              <input
                type="date"
                className="input-field"
                value={form.travel_date}
                onChange={(e) => setForm({ ...form, travel_date: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Leaving Time *</label>
              <input
                type="time"
                className="input-field"
                value={form.leaving_time}
                onChange={(e) => setForm({ ...form, leaving_time: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Total Seats</label>
              <input
                type="number"
                className="input-field"
                min="1"
                max="60"
                value={form.total_seats}
                onChange={(e) => setForm({ ...form, total_seats: parseInt(e.target.value) })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Price per Seat (MMK)</label>
              <input
                type="number"
                className="input-field"
                min="0"
                value={form.price_per_seat}
                onChange={(e) => setForm({ ...form, price_per_seat: parseFloat(e.target.value) })}
              />
            </div>

            {error && (
              <div className="sm:col-span-2 lg:col-span-3 bg-red-50 text-red-600 text-sm p-3 rounded-lg">
                {error}
              </div>
            )}

            <div className="sm:col-span-2 lg:col-span-3 flex gap-3">
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Saving...' : editingId ? 'Update Express' : 'Create Express'}
              </button>
              <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <div className="text-center py-12">Loading your expresses...</div>
      ) : expresses.length === 0 ? (
        <div className="card text-center py-12 text-gray-500">
          <p>No expresses yet. Click "Add New Express" to create your first route.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full card p-0 overflow-hidden">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left text-xs font-medium text-gray-500 uppercase px-4 py-3">Bus ID</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase px-4 py-3">Route</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase px-4 py-3">Date</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase px-4 py-3">Time</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase px-4 py-3">Seats</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase px-4 py-3">Price</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase px-4 py-3">Status</th>
                <th className="text-right text-xs font-medium text-gray-500 uppercase px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {expresses.map((exp) => (
                <tr key={exp.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-sm">{exp.bus_id}</td>
                  <td className="px-4 py-3 text-sm">{exp.origin} → {exp.destination}</td>
                  <td className="px-4 py-3 text-sm">{exp.travel_date?.slice(0, 10)}</td>
                  <td className="px-4 py-3 text-sm">{exp.leaving_time?.slice(0, 5)}</td>
                  <td className="px-4 py-3 text-sm">{exp.total_seats}</td>
                  <td className="px-4 py-3 text-sm">{formatPrice(exp.price_per_seat)}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded ${
                      exp.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                    }`}>
                      {exp.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => openEdit(exp)}
                      className="text-primary-600 hover:underline text-sm mr-3"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDelete(exp.id)}
                      className="text-red-600 hover:underline text-sm"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
