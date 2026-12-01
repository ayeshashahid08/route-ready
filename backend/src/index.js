require('dotenv').config();

// Refuse to start with missing secrets. A server running without JWT_SECRET would
// fail in confusing ways at the first login.
for (const name of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_SECRET', 'ENCRYPTION_KEY']) {
  if (!process.env[name]) {
    console.error(`Missing ${name} in .env`);
    process.exit(1);
  }
}
if (!/^[0-9a-fA-F]{64}$/.test(process.env.ENCRYPTION_KEY)) {
  console.error('ENCRYPTION_KEY must be 64 hex characters. Make one with:');
  console.error("  node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"");
  process.exit(1);
}

const app = require('./app');
const pool = require('./db');

async function start() {
  await pool.query('SELECT 1'); // fail fast if MySQL is unreachable
  console.log('MySQL connected');
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`API running on port ${port}`));
}

start().catch((err) => {
  console.error('Startup failed:', err.message);
  process.exit(1);
});
