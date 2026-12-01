// Who needs a ride on a given date and shift. A student's ride for one date and
// direction is their weekly schedule, unless a ride exception replaces it:
//   cancel       -> no ride
//   change_shift -> ride on new_shift_code instead
//   add          -> ride on new_shift_code (a day with no scheduled ride)
const { weekdayOf } = require('../utils/time');

const SHIFT_COLUMN = { pickup: 'pickup_shift_code', dropoff: 'dropoff_shift_code' };

// The term whose dates include `date`, or null.
async function termFor(conn, date) {
  const [rows] = await conn.query(
    'SELECT term_id, name FROM terms WHERE ? BETWEEN start_date AND end_date ORDER BY start_date DESC LIMIT 1',
    [date]
  );
  return rows[0] || null;
}

async function getShift(conn, shiftCode) {
  const [rows] = await conn.query(
    `SELECT s.shift_code, s.direction, s.campus_time, GROUP_CONCAT(d.weekday) AS weekdays
     FROM shifts s LEFT JOIN shift_days d ON d.shift_code = s.shift_code
     WHERE s.shift_code = ? GROUP BY s.shift_code, s.direction, s.campus_time`,
    [shiftCode]
  );
  if (!rows[0]) return null;
  const r = rows[0];
  return {
    shiftCode: r.shift_code,
    direction: r.direction,
    campusTime: r.campus_time.slice(0, 5),
    weekdays: r.weekdays ? r.weekdays.split(',').map(Number) : [],
  };
}

const runsOn = (shift, date) => shift.weekdays.includes(weekdayOf(date));

// Students whose effective ride on `date` is `shift`. Includes students without a
// home location (the plan lists them as unplaced). Oldest accounts first.
async function ridersFor(conn, date, shift) {
  const term = await termFor(conn, date);
  const col = SHIFT_COLUMN[shift.direction];
  const [rows] = await conn.query(
    `SELECT u.user_id, u.full_name, u.phone, u.home_lat, u.home_lng
     FROM users u
     JOIN user_roles r ON r.user_id = u.user_id AND r.role = 'student'
     LEFT JOIN student_schedule s ON s.student_id = u.user_id AND s.term_id = ? AND s.weekday = ?
     LEFT JOIN ride_exceptions e ON e.student_id = u.user_id AND e.ride_date = ?
                                 AND e.direction = ? AND e.status = 'applied'
     WHERE u.is_active
       AND (CASE WHEN e.exception_id IS NULL THEN s.${col}
                 WHEN e.exception_type = 'cancel' THEN NULL
                 ELSE e.new_shift_code END) = ?
     ORDER BY u.user_id`,
    [term ? term.term_id : null, weekdayOf(date), date, shift.direction, shift.shiftCode]
  );
  return rows.map((u) => ({
    id: u.user_id,
    fullName: u.full_name,
    phone: u.phone,
    lat: u.home_lat,
    lng: u.home_lng,
  }));
}

// One student's ride for one date and direction:
//   { baseShift, exception (row or null), shiftCode (effective, null = no ride) }
async function rideOf(conn, studentId, date, direction) {
  const term = await termFor(conn, date);
  let baseShift = null;
  if (term) {
    const [rows] = await conn.query(
      `SELECT ${SHIFT_COLUMN[direction]} AS code FROM student_schedule
       WHERE term_id = ? AND student_id = ? AND weekday = ?`,
      [term.term_id, studentId, weekdayOf(date)]
    );
    baseShift = rows[0] ? rows[0].code : null;
  }
  const [ex] = await conn.query(
    `SELECT * FROM ride_exceptions
     WHERE student_id = ? AND ride_date = ? AND direction = ? AND status = 'applied'`,
    [studentId, date, direction]
  );
  const exception = ex[0] || null;
  let shiftCode = baseShift;
  if (exception) shiftCode = exception.exception_type === 'cancel' ? null : exception.new_shift_code;
  return { baseShift, exception, shiftCode };
}

module.exports = { termFor, getShift, runsOn, ridersFor, rideOf, SHIFT_COLUMN };
