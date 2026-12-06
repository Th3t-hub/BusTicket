import { useState, useEffect } from 'react';
import { api } from '../api';

export default function AdminDashboard() {
  const [status, setStatus] = useState(null);
  const [users, setUsers] = useState([]);
  const [owners, setOwners] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.getAdminStatus(),
      api.getUsers(),
      api.getOwners(),
      api.getAllBookings(),
    ])
      .then(([statusData, usersData, ownersData, bookingsData]) => {
        setStatus(statusData);
        setUsers(usersData);
        setOwners(ownersData);
        setBookings(bookingsData);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex justify-center p-12">Loading admin dashboard...</div>;

  const customers = users.filter((u) => u.role === 'customer');
  const busOwners = users.filter((u) => u.role === 'bus_owner');

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold mb-6">System Admin Dashboard</h1>

      {/* Service Health */}
      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-4">Microservice Health</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {status && Object.entries(status).map(([name, info]) => (
            <div key={name} className="card">
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium capitalize">{name} Service</span>
                <span className={`w-3 h-3 rounded-full ${
                  info.status === 'ok' ? 'bg-green-500' : 'bg-red-500'
                }`} />
              </div>
              <p className="text-xs text-gray-500">
                Circuit Breaker: {info.circuit?.state || 'N/A'}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Stats */}
      <section className="mb-8">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: 'Bus Companies', value: owners.length },
            { label: 'Bus Owners', value: busOwners.length },
            { label: 'Customers', value: customers.length },
            { label: 'Total Bookings', value: bookings.length },
          ].map((stat) => (
            <div key={stat.label} className="card text-center">
              <div className="text-3xl font-bold text-primary-600">{stat.value}</div>
              <div className="text-sm text-gray-500 mt-1">{stat.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Bus Owners */}
      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-4">Bus Companies</h2>
        <div className="card p-0 overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left text-xs font-medium text-gray-500 px-4 py-3">ID</th>
                <th className="text-left text-xs font-medium text-gray-500 px-4 py-3">Company</th>
                <th className="text-left text-xs font-medium text-gray-500 px-4 py-3">Code</th>
                <th className="text-left text-xs font-medium text-gray-500 px-4 py-3">Contact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {owners.map((o) => (
                <tr key={o.id}>
                  <td className="px-4 py-3 text-sm">{o.id}</td>
                  <td className="px-4 py-3 text-sm font-medium">{o.name}</td>
                  <td className="px-4 py-3 text-sm font-mono">{o.company_code}</td>
                  <td className="px-4 py-3 text-sm text-gray-500">{o.contact_email}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Bookings */}
      <section>
        <h2 className="text-lg font-semibold mb-4">Recent Bookings</h2>
        <div className="card p-0 overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left text-xs font-medium text-gray-500 px-4 py-3">Customer</th>
                <th className="text-left text-xs font-medium text-gray-500 px-4 py-3">Route</th>
                <th className="text-left text-xs font-medium text-gray-500 px-4 py-3">Seat</th>
                <th className="text-left text-xs font-medium text-gray-500 px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {bookings.slice(0, 10).map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-3 text-sm">{b.customer_name}</td>
                  <td className="px-4 py-3 text-sm">{b.origin} → {b.destination}</td>
                  <td className="px-4 py-3 text-sm">{b.seat_number}</td>
                  <td className="px-4 py-3">
                    <span className="text-xs px-2 py-0.5 rounded bg-gray-100">{b.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
