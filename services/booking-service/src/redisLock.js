/**
 * Redis Distributed Locking for Seat Booking
 *
 * When two customers try to book the same seat simultaneously,
 * only one should succeed. This module implements a distributed lock
 * using Redis SET NX EX pattern.
 *
 * Flow:
 * 1. Customer selects a seat → acquireLock(seatKey)
 * 2. If lock acquired → proceed with booking (lock held for 5 minutes)
 * 3. If lock fails → another user is booking that seat
 * 4. On booking complete/cancel → releaseLock(seatKey)
 */

const Redis = require('ioredis');

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const LOCK_TTL_SECONDS = 300; // 5 minutes to complete payment
const LOCK_PREFIX = 'seat_lock:';

let redis = null;

function getRedis() {
  if (!redis) {
    redis = new Redis(REDIS_URL, {
      maxRetriesPerRequest: 3,
      retryStrategy(times) {
        if (times > 3) return null;
        return Math.min(times * 200, 2000);
      },
    });
    redis.on('error', (err) => console.error('Redis error:', err.message));
    redis.on('connect', () => console.log('Redis connected'));
  }
  return redis;
}

function seatKey(expressId, seatNumber) {
  return `${LOCK_PREFIX}${expressId}:${seatNumber}`;
}

/**
 * Try to acquire a distributed lock on a seat.
 * Returns { acquired: true, lockId } or { acquired: false }
 */
async function acquireLock(expressId, seatNumber, userId) {
  const client = getRedis();
  const key = seatKey(expressId, seatNumber);
  const lockId = `${userId}:${Date.now()}`;

  // SET key value NX EX ttl — only set if not exists, with expiry
  const result = await client.set(key, lockId, 'EX', LOCK_TTL_SECONDS, 'NX');

  if (result === 'OK') {
    return { acquired: true, lockId, key };
  }

  // Check who holds the lock
  const holder = await client.get(key);
  return { acquired: false, heldBy: holder };
}

/**
 * Release a lock (only if we own it).
 */
async function releaseLock(expressId, seatNumber, lockId) {
  const client = getRedis();
  const key = seatKey(expressId, seatNumber);

  const current = await client.get(key);
  if (current === lockId) {
    await client.del(key);
    return true;
  }
  return false;
}

/**
 * Extend lock TTL while user is on payment page.
 */
async function extendLock(expressId, seatNumber, lockId) {
  const client = getRedis();
  const key = seatKey(expressId, seatNumber);
  const current = await client.get(key);
  if (current === lockId) {
    await client.expire(key, LOCK_TTL_SECONDS);
    return true;
  }
  return false;
}

/**
 * Check if a seat is currently locked (not yet booked).
 */
async function isLocked(expressId, seatNumber) {
  const client = getRedis();
  const key = seatKey(expressId, seatNumber);
  return (await client.exists(key)) === 1;
}

/**
 * Get all locked seats for an express (for seat map display).
 */
async function getLockedSeats(expressId, totalSeats) {
  const client = getRedis();
  const locked = [];
  const pipeline = client.pipeline();
  for (let i = 1; i <= totalSeats; i++) {
    pipeline.exists(seatKey(expressId, i));
  }
  const results = await pipeline.exec();
  results.forEach(([err, exists], idx) => {
    if (!err && exists === 1) locked.push(idx + 1);
  });
  return locked;
}

module.exports = {
  getRedis,
  acquireLock,
  releaseLock,
  extendLock,
  isLocked,
  getLockedSeats,
  LOCK_TTL_SECONDS,
};
