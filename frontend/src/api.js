const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080';
const BOOKING_URL = import.meta.env.VITE_BOOKING_URL || 'http://localhost:3003';
const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:3003';

function getToken() {
  return localStorage.getItem('token');
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  login: (email, password) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),

  register: (email, password, full_name) =>
    request('/api/auth/register', { method: 'POST', body: JSON.stringify({ email, password, full_name }) }),

  getMe: () => request('/api/users/me'),

  searchExpresses: (params) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/expresses/search?${qs}`);
  },

  getExpress: (id) => request(`/api/expresses/${id}`),

  getMyExpresses: () => request('/api/expresses'),

  createExpress: (data) =>
    request('/api/expresses', { method: 'POST', body: JSON.stringify(data) }),

  updateExpress: (id, data) =>
    request(`/api/expresses/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  deleteExpress: (id) =>
    request(`/api/expresses/${id}`, { method: 'DELETE' }),

  getSeats: (expressId) => request(`/api/bookings/seats/${expressId}`),

  lockSeat: (express_id, seat_number) =>
    request('/api/bookings/lock-seat', {
      method: 'POST',
      body: JSON.stringify({ express_id, seat_number }),
    }),

  createBooking: (express_id, seat_number, lock_id) =>
    request('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({ express_id, seat_number, lock_id }),
    }),

  submitPayment: async (bookingId, bill_number, bill_image) => {
    const token = getToken();
    const formData = new FormData();
    formData.append('bill_number', bill_number);
    if (bill_image) formData.append('bill_image', bill_image);

    // Payment with file upload goes directly to booking service (multipart)
    const res = await fetch(`${BOOKING_URL}/api/bookings/${bookingId}/payment`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Payment failed');
    return data;
  },

  getMyBookings: () => request('/api/bookings/my'),

  cancelBooking: (id) =>
    request(`/api/bookings/${id}/cancel`, { method: 'POST' }),

  getUsers: (role) => request(`/api/users${role ? `?role=${role}` : ''}`),

  getOwners: () => request('/api/owners'),

  getAdminStatus: () => request('/api/admin/status'),

  getAllBookings: () => request('/api/bookings'),
};

export function createSeatWebSocket(expressId, onMessage) {
  const ws = new WebSocket(`${WS_URL}/ws/seats?expressId=${expressId}`);
  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    onMessage(data);
  };
  return ws;
}

export { API_URL, WS_URL };
