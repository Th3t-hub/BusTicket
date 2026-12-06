/**
 * WebSocket server for real-time seat availability updates.
 * Clients subscribe to an express room and receive updates when
 * seats are booked, locked, or released.
 */

const { WebSocketServer } = require('ws');

let wss = null;
const rooms = new Map(); // expressId -> Set of WebSocket clients

function initWebSocket(server) {
  wss = new WebSocketServer({ server, path: '/ws/seats' });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url, 'http://localhost');
    const expressId = url.searchParams.get('expressId');

    if (!expressId) {
      ws.close(4000, 'expressId required');
      return;
    }

    if (!rooms.has(expressId)) rooms.set(expressId, new Set());
    rooms.get(expressId).add(ws);

    ws.on('close', () => {
      rooms.get(expressId)?.delete(ws);
    });

    ws.on('error', () => {
      rooms.get(expressId)?.delete(ws);
    });
  });

  console.log('WebSocket server ready at /ws/seats');
}

function broadcastSeatUpdate(expressId, payload) {
  const clients = rooms.get(expressId);
  if (!clients) return;

  const message = JSON.stringify({ type: 'seat_update', ...payload });
  for (const client of clients) {
    if (client.readyState === 1) {
      client.send(message);
    }
  }
}

module.exports = { initWebSocket, broadcastSeatUpdate };
