const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
  decimalNumbers: true,
});

// Every connection talks to MySQL in UTC, so TIMESTAMP columns come back as UTC text
// and can be sent to the client as "2026-11-22T18:00:00Z" without guessing a timezone.
// "Today" is always worked out in Node (utils/time.js), never with CURDATE().
pool.pool.on('connection', (conn) => {
  conn.query("SET time_zone = '+00:00'");
});

// Runs fn(conn) inside a transaction: commit if it finishes, roll back if it throws.
pool.transaction = async (fn) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

module.exports = pool;
