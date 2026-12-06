const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const SEED_USERS = [
  { email: 'admin@expressgo.com', password: 'admin123', full_name: 'System Admin', role: 'admin', owner_id: null },
  { email: 'owner-a@expressgo.com', password: 'owner123', full_name: 'Owner A Manager', role: 'bus_owner', owner_id: 1 },
  { email: 'owner-b@expressgo.com', password: 'owner123', full_name: 'Owner B Manager', role: 'bus_owner', owner_id: 2 },
  { email: 'owner-c@expressgo.com', password: 'owner123', full_name: 'Owner C Manager', role: 'bus_owner', owner_id: 3 },
  { email: 'owner-d@expressgo.com', password: 'owner123', full_name: 'Owner D Manager', role: 'bus_owner', owner_id: 4 },
  { email: 'owner-e@expressgo.com', password: 'owner123', full_name: 'Owner E Manager', role: 'bus_owner', owner_id: 5 },
  { email: 'customer@example.com', password: 'customer123', full_name: 'Test Customer', role: 'customer', owner_id: null },
];

async function seed() {
  const client = await pool.connect();
  try {
    for (const user of SEED_USERS) {
      const existing = await client.query('SELECT id FROM users WHERE email = $1', [user.email]);
      if (existing.rows.length === 0) continue;

      const hash = await bcrypt.hash(user.password, 10);
      await client.query(
        'UPDATE users SET password_hash = $1 WHERE email = $2',
        [hash, user.email]
      );
      console.log(`Updated password for ${user.email}`);
    }
    console.log('User seed complete');
  } catch (err) {
    console.error('Seed error:', err.message);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
