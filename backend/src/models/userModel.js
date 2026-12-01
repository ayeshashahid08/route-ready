const pool = require('../db');
const { today } = require('../utils/time');

// Every query uses ? placeholders. The driver sends the values separately from the SQL,
// so user input can never change the query itself (SQL injection protection).

async function findByPhone(phone) {
  const [rows] = await pool.query('SELECT * FROM users WHERE phone = ?', [phone]);
  return rows[0] || null;
}

async function findById(id) {
  const [rows] = await pool.query('SELECT * FROM users WHERE user_id = ?', [id]);
  return rows[0] || null;
}

async function getRoles(userId) {
  const [rows] = await pool.query('SELECT role FROM user_roles WHERE user_id = ?', [userId]);
  return rows.map((r) => r.role);
}

async function setPassword(userId, hash) {
  await pool.query(
    'UPDATE users SET password_hash = ?, must_change_password = FALSE WHERE user_id = ?',
    [hash, userId]
  );
}

// Days until the licence expires (negative if already expired). null if no documents yet.
async function getLicenceDaysLeft(captainId) {
  const [rows] = await pool.query(
    'SELECT DATEDIFF(licence_expiry, ?) AS days FROM captain_documents WHERE captain_id = ?',
    [today(), captainId]
  );
  return rows.length ? rows[0].days : null;
}

module.exports = { findByPhone, findById, getRoles, setPassword, getLicenceDaysLeft };
