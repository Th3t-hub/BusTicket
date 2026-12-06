# ExpressGo — Online Bus Ticket Booking System

A full-stack **distributed microservices** bus ticket booking system built for learning. It demonstrates JWT authentication, Redis distributed locking, Elasticsearch search, WebSocket real-time updates, and the Circuit Breaker pattern.

---

## Architecture Overview

```
┌─────────────┐     ┌─────────────────┐     ┌──────────────────┐
│   React     │────▶│   API Gateway   │────▶│   User Service   │  :3001
│  Frontend   │     │    :8080        │     └──────────────────┘
│   :5173     │     │  Circuit Breaker│     ┌──────────────────┐
└─────────────┘     │                 │────▶│   Bus Service    │  :3002
       │            └─────────────────┘     └──────────────────┘
       │ WebSocket           │              ┌──────────────────┐
       └─────────────────────┼─────────────▶│ Booking Service  │  :3003
                              │              │  + Redis Locks   │
                              ▼              └──────────────────┘
                    ┌─────────────────┐
                    │  PostgreSQL     │
                    │  Redis          │
                    │  Elasticsearch  │
                    └─────────────────┘
```

### Why Node.js (not Spring Boot)?

For a student project, **Node.js + Express** is recommended because:
- Faster to set up and understand
- Less boilerplate code
- Native WebSocket support
- Same microservices concepts apply (you can migrate to Spring Boot later)

---

## Project Structure

```
BusTicket/
├── docker-compose.yml          # Runs ALL services together
├── init-db/
│   └── 01-schema.sql           # Database tables + seed data
├── services/
│   ├── api-gateway/            # Single entry point + Circuit Breaker
│   ├── user-service/           # Login, register, JWT
│   ├── bus-service/            # Express CRUD + Elasticsearch search
│   └── booking-service/        # Booking + Redis locks + WebSockets
└── frontend/                   # React + Tailwind CSS
    └── src/
        ├── pages/
        │   ├── Search.jsx           # Customer: search buses
        │   ├── SeatSelection.jsx    # Customer: pick seats (real-time)
        │   ├── Payment.jsx          # Customer: submit bill
        │   ├── OwnerDashboard.jsx   # Bus Owner: CRUD expresses
        │   └── AdminDashboard.jsx   # Admin: monitoring
        └── api.js                   # API client
```

---

## Step-by-Step: Run in Visual Studio Code

### Prerequisites (install once)

1. **Visual Studio Code** — [https://code.visualstudio.com](https://code.visualstudio.com)
2. **Docker Desktop** — [https://www.docker.com/products/docker-desktop](https://www.docker.com/products/docker-desktop)
3. **Node.js 20+** (optional, for local dev without Docker) — [https://nodejs.org](https://nodejs.org)

### Step 1: Open the project in VS Code

1. Open VS Code
2. **File → Open Folder**
3. Select `C:\Users\USER\BusTicket`
4. Recommended extensions (VS Code will prompt you):
   - **Docker** (ms-azuretools.vscode-docker)
   - **ESLint**
   - **Tailwind CSS IntelliSense**

### Step 2: Start everything with Docker

1. Open the integrated terminal: **Terminal → New Terminal** (`` Ctrl+` ``)
2. Run:

```powershell
cd C:\Users\USER\BusTicket
docker compose up --build
```

3. Wait 2–5 minutes for all services to start. You should see:
   - `User Service running on port 3001`
   - `Bus Service running on port 3002`
   - `Booking Service running on port 3003`
   - `API Gateway running on port 8080`

4. Open your browser: **http://localhost:5173**

### Step 3: Test with demo accounts

| Role        | Email                    | Password     |
|-------------|--------------------------|--------------|
| Customer    | customer@example.com     | customer123  |
| Bus Owner A | owner-a@expressgo.com    | owner123     |
| Admin       | admin@expressgo.com      | admin123     |

---

## Testing Core Features

### A. Bus Owner Dashboard

1. Login as `owner-a@expressgo.com` / `owner123`
2. You are redirected to **My Expresses**
3. Click **+ Add New Express** and fill in:
   - Bus ID: `SME-003`
   - Origin: `Yangon`, Destination: `Bagan`
   - Date, Time, Seats, Price
4. Click **Create Express** — it appears in your table
5. Click **Edit** or **Delete** — you can only see **your own** expresses (data isolation)

### B. Customer Seat Selection + Booking

1. Logout, then login as `customer@example.com` / `customer123`
2. On the home page, search for buses (e.g. From: `Yangon`, To: `Mandalay`)
3. Click **Select Seats** on any bus
4. Click an **available (green)** seat — it turns blue and gets **locked in Redis** for 5 minutes
5. Click **Proceed to Payment**
6. Enter a transaction bill number (e.g. `TXN-12345`) and submit
7. Go to **My Bookings** — status shows **Confirmed**

### C. Redis Locking (Double-Booking Prevention)

Open two browser windows as the same customer:
1. Both select the **same available seat** at the same time
2. Only **one** succeeds; the other sees: *"Seat is being booked by another user"*
3. This is the **distributed lock** in `services/booking-service/src/redisLock.js`

### D. Real-Time Seat Updates (WebSockets)

1. Open seat selection in **two browsers** (two different customers)
2. When one user locks a seat, the other browser updates **without refresh** (seat turns amber)

---

## Running Without Docker (Local Development)

If you prefer running services individually in VS Code:

### Terminal 1 — Infrastructure only

```powershell
docker compose up postgres redis elasticsearch
```

### Terminal 2–5 — Each microservice

```powershell
# User Service
cd services/user-service
npm install
$env:DATABASE_URL="postgresql://busticket:busticket123@localhost:5432/busticket"
$env:JWT_SECRET="expressgo-super-secret-jwt-key-2024"
node src/seed.js
npm run dev

# Bus Service (new terminal)
cd services/bus-service
npm install
$env:DATABASE_URL="postgresql://busticket:busticket123@localhost:5432/busticket"
$env:ELASTICSEARCH_URL="http://localhost:9200"
npm run dev

# Booking Service (new terminal)
cd services/booking-service
npm install
$env:DATABASE_URL="postgresql://busticket:busticket123@localhost:5432/busticket"
$env:REDIS_URL="redis://localhost:6379"
npm run dev

# API Gateway (new terminal)
cd services/api-gateway
npm install
npm run dev
```

### Terminal 6 — Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**

---

## Key API Endpoints (Booking Service)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/bookings/seats/:expressId` | Get seat map (available/booked/locked) |
| POST | `/api/bookings/lock-seat` | Acquire Redis lock on a seat |
| POST | `/api/bookings` | Create booking (requires valid lock) |
| POST | `/api/bookings/:id/payment` | Submit transaction bill |
| GET | `/api/bookings/my` | Customer booking history |
| POST | `/api/bookings/:id/cancel` | Cancel booking |

All booking endpoints require `Authorization: Bearer <token>` header.

---

## How Each Distributed Concept Works

### 1. Microservices
Each service has its own folder, Dockerfile, and database access. They communicate via HTTP through the API Gateway.

### 2. Redis Distributed Locking
File: `services/booking-service/src/redisLock.js`

Uses `SET key value NX EX 300` — atomic operation that only sets if key doesn't exist, with 5-minute expiry.

### 3. Elasticsearch Search
File: `services/bus-service/src/elasticsearch.js`

Indexes expresses on create/update. Search tries Elasticsearch first, falls back to PostgreSQL if ES is down.

### 4. Circuit Breaker
File: `services/api-gateway/src/circuitBreaker.js`

If booking service fails 5 times, circuit opens for 30 seconds. Users can still search buses; booking returns a friendly error.

### 5. WebSockets
File: `services/booking-service/src/websocket.js`

Clients connect to `ws://localhost:3003/ws/seats?expressId=<id>`. Seat changes are broadcast to all viewers.

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| Port already in use | Stop other apps on 5432, 6379, 8080, 5173 or change ports in docker-compose.yml |
| Database connection failed | Wait for postgres healthcheck; run `docker compose down -v` then `up --build` |
| Login fails | Run user seed: `docker compose exec user-service node src/seed.js` |
| Elasticsearch slow to start | Wait 30–60 seconds on first run; bus search falls back to PostgreSQL |
| Seat lock stuck | Locks auto-expire after 5 minutes, or restart Redis |

---

## What to Study Next

1. Read `redisLock.js` — understand the double-booking prevention
2. Read `circuitBreaker.js` — understand fault tolerance
3. Read `OwnerDashboard.jsx` — see how CRUD connects to the API
4. Read `SeatSelection.jsx` — see WebSocket + lock flow
5. Try stopping booking-service (`docker stop busticket-booking-service`) and search still works!

---

## License

Educational project — free to use and modify for learning.
