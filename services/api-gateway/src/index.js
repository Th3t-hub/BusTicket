const express = require('express');
const cors = require('cors');
const axios = require('axios');
const { CircuitBreaker, ServiceUnavailableError } = require('./circuitBreaker');

const app = express();
const PORT = process.env.PORT || 8080;

const SERVICES = {
  user: process.env.USER_SERVICE_URL || 'http://localhost:3001',
  bus: process.env.BUS_SERVICE_URL || 'http://localhost:3002',
  booking: process.env.BOOKING_SERVICE_URL || 'http://localhost:3003',
};

const breakers = {
  user: new CircuitBreaker('user-service'),
  bus: new CircuitBreaker('bus-service'),
  booking: new CircuitBreaker('booking-service'),
};

app.use(cors());
app.use(express.json());

app.get('/health', (_, res) => {
  res.json({
    status: 'ok',
    service: 'api-gateway',
    circuitBreakers: Object.values(breakers).map((b) => b.getStatus()),
  });
});

async function proxyRequest(service, method, path, req, res) {
  const breaker = breakers[service];
  const baseUrl = SERVICES[service];

  try {
    const response = await breaker.execute(async () => {
      return axios({
        method,
        url: `${baseUrl}${path}`,
        data: req.body,
        headers: {
          authorization: req.headers.authorization,
          'content-type': req.headers['content-type'],
        },
        params: req.query,
        timeout: 10000,
        validateStatus: () => true,
      });
    });

    res.status(response.status).json(response.data);
  } catch (err) {
    if (err instanceof ServiceUnavailableError) {
      return res.status(503).json({
        error: err.message,
        service: err.serviceName,
        fallback: service === 'booking'
          ? 'Bus search is still available. Booking will be restored shortly.'
          : undefined,
      });
    }
    console.error(`Proxy error [${service}]:`, err.message);
    res.status(502).json({ error: 'Bad gateway', details: err.message });
  }
}

// User Service
app.post('/api/auth/register', (req, res) => proxyRequest('user', 'POST', '/api/auth/register', req, res));
app.post('/api/auth/login', (req, res) => proxyRequest('user', 'POST', '/api/auth/login', req, res));
app.get('/api/users/me', (req, res) => proxyRequest('user', 'GET', '/api/users/me', req, res));
app.get('/api/users', (req, res) => proxyRequest('user', 'GET', '/api/users', req, res));
app.get('/api/owners', (req, res) => proxyRequest('user', 'GET', '/api/owners', req, res));

// Bus Service
app.get('/api/expresses/search', (req, res) => proxyRequest('bus', 'GET', '/api/expresses/search', req, res));
app.get('/api/expresses', (req, res) => proxyRequest('bus', 'GET', '/api/expresses', req, res));
app.get('/api/expresses/:id', (req, res) => proxyRequest('bus', 'GET', `/api/expresses/${req.params.id}`, req, res));
app.post('/api/expresses', (req, res) => proxyRequest('bus', 'POST', '/api/expresses', req, res));
app.put('/api/expresses/:id', (req, res) => proxyRequest('bus', 'PUT', `/api/expresses/${req.params.id}`, req, res));
app.delete('/api/expresses/:id', (req, res) => proxyRequest('bus', 'DELETE', `/api/expresses/${req.params.id}`, req, res));

// Booking Service
app.get('/api/bookings/seats/:expressId', (req, res) =>
  proxyRequest('booking', 'GET', `/api/bookings/seats/${req.params.expressId}`, req, res));
app.post('/api/bookings/lock-seat', (req, res) => proxyRequest('booking', 'POST', '/api/bookings/lock-seat', req, res));
app.post('/api/bookings/extend-lock', (req, res) => proxyRequest('booking', 'POST', '/api/bookings/extend-lock', req, res));
app.post('/api/bookings', (req, res) => proxyRequest('booking', 'POST', '/api/bookings', req, res));
app.get('/api/bookings/my', (req, res) => proxyRequest('booking', 'GET', '/api/bookings/my', req, res));
app.get('/api/bookings', (req, res) => proxyRequest('booking', 'GET', '/api/bookings', req, res));
app.post('/api/bookings/:id/payment', (req, res) =>
  proxyRequest('booking', 'POST', `/api/bookings/${req.params.id}/payment`, req, res));
app.post('/api/bookings/:id/cancel', (req, res) =>
  proxyRequest('booking', 'POST', `/api/bookings/${req.params.id}/cancel`, req, res));

// Admin monitoring
app.get('/api/admin/status', async (_, res) => {
  const status = {};
  for (const [name, url] of Object.entries(SERVICES)) {
    try {
      const r = await axios.get(`${url}/health`, { timeout: 3000 });
      status[name] = { ...r.data, circuit: breakers[name].getStatus() };
    } catch {
      status[name] = { status: 'down', circuit: breakers[name].getStatus() };
    }
  }
  res.json(status);
});

app.listen(PORT, () => console.log(`API Gateway running on port ${PORT}`));
