const express = require('express');
const cors = require('cors');
const pool = require('./db');
const { notFound, errorHandler } = require('./middlewares/errorHandler');

const app = express();
app.use(cors());
app.use(express.json());
app.use('/api/docs', require('./docs/swagger'));

app.get('/api/health', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT 1 AS ok');
    res.json({ status: 'ok', db: rows[0].ok === 1 });
  } catch (err) {
    console.error('DB error:', err.message);
    res.status(500).json({ status: 'error', db: false });
  }
});

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/me', require('./routes/me.routes'));
app.use('/api/shifts', require('./routes/shifts.routes'));

// These two must stay LAST: unknown URLs first, then the error handler.
app.use(notFound);
app.use(errorHandler);

module.exports = app;
