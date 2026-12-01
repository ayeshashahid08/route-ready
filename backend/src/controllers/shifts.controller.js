const pool = require('../db');
const asyncHandler = require('../utils/asyncHandler');

exports.listShifts = asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT s.shift_code, s.direction, s.campus_time,
            GROUP_CONCAT(d.weekday ORDER BY d.weekday) AS weekdays
     FROM shifts s LEFT JOIN shift_days d ON d.shift_code = s.shift_code
     GROUP BY s.shift_code, s.direction, s.campus_time
     ORDER BY s.shift_code`
  );
  res.json(
    rows.map((r) => ({
      shiftCode: r.shift_code,
      direction: r.direction,
      campusTime: r.campus_time.slice(0, 5), // "08:00:00" -> "08:00"
      weekdays: r.weekdays ? r.weekdays.split(',').map(Number) : [],
    }))
  );
});
