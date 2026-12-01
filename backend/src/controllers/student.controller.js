const { z } = require('zod');
const pool = require('../db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const parse = require('../utils/validate');
const { today, isValidDate, addDays, daysBetween, weekdayOf, hhmm, formatDay } = require('../utils/time');
const { notify, audit } = require('../utils/record');
const { termFor, getShift, runsOn, rideOf } = require('../services/riders');
const plans = require('../services/plans');

const DAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

// ---------- Weekly schedule ----------

// The term the schedule screen edits: the one running today, else the next one.
async function currentTerm(conn) {
  const now = today();
  const running = await termFor(conn, now);
  if (running) return running;
  const [[next]] = await conn.query(
    'SELECT term_id, name FROM terms WHERE start_date > ? ORDER BY start_date LIMIT 1',
    [now]
  );
  if (!next) throw new ApiError(404, 'NOT_FOUND', 'No term is set up yet. Ask the head.');
  return next;
}

async function scheduleBody(conn, term, studentId) {
  const [rows] = await conn.query(
    `SELECT weekday, pickup_shift_code, dropoff_shift_code FROM student_schedule
     WHERE term_id = ? AND student_id = ? ORDER BY weekday`,
    [term.term_id, studentId]
  );
  return {
    termId: term.term_id,
    termName: term.name,
    days: rows.map((r) => ({
      weekday: r.weekday,
      pickupShiftCode: r.pickup_shift_code,
      dropoffShiftCode: r.dropoff_shift_code,
    })),
  };
}

exports.getSchedule = asyncHandler(async (req, res) => {
  const term = await currentTerm(pool);
  res.json(await scheduleBody(pool, term, req.user.id));
});

const code = z.string().trim().toUpperCase().nullish().transform((v) => v || null);
const scheduleSchema = z.object({
  days: z
    .array(z.object({ weekday: z.number().int().min(1).max(5), pickupShiftCode: code, dropoffShiftCode: code }))
    .max(5),
});

exports.saveSchedule = asyncHandler(async (req, res) => {
  const { days } = parse(scheduleSchema, req.body);

  const [shiftRows] = await pool.query('SELECT shift_code FROM shifts');
  const shifts = {};
  for (const { shift_code: c } of shiftRows) shifts[c] = await getShift(pool, c);

  const seen = new Set();
  for (const d of days) {
    const name = DAY_NAMES[d.weekday];
    if (seen.has(d.weekday)) throw new ApiError(400, 'VALIDATION_ERROR', `${name} is listed twice`);
    seen.add(d.weekday);
    if (!d.pickupShiftCode && !d.dropoffShiftCode) {
      throw new ApiError(400, 'VALIDATION_ERROR', `${name} needs at least one shift`);
    }
    for (const [c, direction] of [[d.pickupShiftCode, 'pickup'], [d.dropoffShiftCode, 'dropoff']]) {
      if (!c) continue;
      const s = shifts[c];
      if (!s || s.direction !== direction) {
        throw new ApiError(400, 'VALIDATION_ERROR', `Shift ${c} is not a ${direction} shift`);
      }
      if (!s.weekdays.includes(d.weekday)) {
        throw new ApiError(400, 'SHIFT_NOT_RUNNING', `Shift ${c} does not run on ${name}`);
      }
    }
  }

  // Replace the whole week in one transaction. Plans already made are not touched:
  // the change applies to plans generated from now on.
  const body = await pool.transaction(async (conn) => {
    const term = await currentTerm(conn);
    await conn.query('DELETE FROM student_schedule WHERE term_id = ? AND student_id = ?', [term.term_id, req.user.id]);
    if (days.length) {
      await conn.query(
        `INSERT INTO student_schedule (term_id, student_id, weekday, pickup_shift_code, dropoff_shift_code, updated_by)
         VALUES ?`,
        [days.map((d) => [term.term_id, req.user.id, d.weekday, d.pickupShiftCode, d.dropoffShiftCode, req.user.id])]
      );
    }
    await audit(conn, req.user.id, 'schedule.saved', 'user', req.user.id, { days });
    return scheduleBody(conn, term, req.user.id);
  });
  res.json(body);
});

// ---------- Rides ----------

const rangeSchema = z.object({
  from: z.string().refine(isValidDate, 'from must be a date YYYY-MM-DD'),
  to: z.string().refine(isValidDate, 'to must be a date YYYY-MM-DD'),
});

exports.getRides = asyncHandler(async (req, res) => {
  const { from, to } = parse(rangeSchema, req.query);
  const span = daysBetween(from, to);
  if (span < 0) throw new ApiError(400, 'VALIDATION_ERROR', 'from must not be after to');
  if (span > 13) throw new ApiError(400, 'VALIDATION_ERROR', 'The range can be 14 days at most');
  const me = req.user.id;

  const [shiftRows] = await pool.query('SELECT shift_code, campus_time FROM shifts');
  const campusTime = Object.fromEntries(shiftRows.map((s) => [s.shift_code, hhmm(s.campus_time)]));

  const [terms] = await pool.query('SELECT term_id, start_date, end_date FROM terms WHERE start_date <= ? AND end_date >= ?', [to, from]);
  const [schedule] = await pool.query('SELECT * FROM student_schedule WHERE student_id = ?', [me]);
  const [exceptions] = await pool.query(
    "SELECT * FROM ride_exceptions WHERE student_id = ? AND ride_date BETWEEN ? AND ? AND status = 'applied'",
    [me, from, to]
  );
  const [published] = await pool.query(
    "SELECT plan_id, plan_date, shift_code FROM plans WHERE plan_date BETWEEN ? AND ? AND status = 'published'",
    [from, to]
  );
  const [myStops] = await pool.query(
    `SELECT s.plan_id, s.stop_order, s.planned_time, s.status, s.trip_id,
            c.user_id AS captain_id, c.full_name AS captain_name, c.phone AS captain_phone, v.plate_number
     FROM trip_stops s JOIN trips t ON t.trip_id = s.trip_id
     JOIN plans p ON p.plan_id = s.plan_id
     JOIN users c ON c.user_id = t.captain_id
     LEFT JOIN vans v ON v.captain_id = t.captain_id
     WHERE s.student_id = ? AND s.status <> 'cancelled' AND p.status = 'published' AND p.plan_date BETWEEN ? AND ?`,
    [me, from, to]
  );
  // Stop order shown to the student counts only stops that still ride.
  const orderOf = {};
  for (const s of myStops) {
    const [[r]] = await pool.query(
      "SELECT COUNT(*) AS n FROM trip_stops WHERE trip_id = ? AND status <> 'cancelled' AND stop_order <= ?",
      [s.trip_id, s.stop_order]
    );
    orderOf[s.plan_id] = r.n;
  }

  const rides = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const weekday = weekdayOf(date);
    if (weekday > 5) continue;
    const term = terms.find((t) => t.start_date <= date && t.end_date >= date);
    const day = term && schedule.find((s) => s.term_id === term.term_id && s.weekday === weekday);

    for (const direction of ['pickup', 'dropoff']) {
      const base = day ? day[direction === 'pickup' ? 'pickup_shift_code' : 'dropoff_shift_code'] : null;
      const ex = exceptions.find((e) => e.ride_date === date && e.direction === direction);
      const cancelled = ex && ex.exception_type === 'cancel';
      const shiftCode = ex && !cancelled ? ex.new_shift_code : base;
      if (!shiftCode) continue; // no ride that day in that direction

      let state = 'scheduled';
      let assignment = null;
      if (cancelled) {
        state = 'cancelled';
      } else {
        const plan = published.find((p) => p.plan_date === date && p.shift_code === shiftCode);
        const stop = plan && myStops.find((s) => s.plan_id === plan.plan_id);
        if (stop) {
          state = 'assigned';
          assignment = {
            captain: { id: stop.captain_id, fullName: stop.captain_name, phone: stop.captain_phone },
            van: { plate: stop.plate_number },
            stopOrder: orderOf[stop.plan_id],
            plannedTime: hhmm(stop.planned_time),
            stopStatus: stop.status,
          };
        } else if (plan) {
          state = 'unplaced';
        }
      }

      rides.push({
        date,
        direction,
        shiftCode,
        campusTime: campusTime[shiftCode],
        state,
        exception: ex
          ? { exceptionId: ex.exception_id, type: ex.exception_type, newShiftCode: ex.new_shift_code, status: ex.status }
          : null,
        assignment,
      });
    }
  }
  res.json(rides);
});

// ---------- Ride changes ----------

const exceptionSchema = z.object({
  rideDate: z.string().refine(isValidDate, 'rideDate must be a date YYYY-MM-DD'),
  direction: z.enum(['pickup', 'dropoff']),
  exceptionType: z.enum(['cancel', 'change_shift', 'add']),
  newShiftCode: z.string().trim().toUpperCase().nullish(),
});

exports.createRideException = asyncHandler(async (req, res) => {
  const body = parse(exceptionSchema, req.body);
  const { rideDate, direction, exceptionType } = body;
  const newShiftCode = body.newShiftCode || null;

  if (rideDate < today()) throw new ApiError(400, 'DATE_IN_PAST', 'That date has already passed');
  if (weekdayOf(rideDate) > 5) throw new ApiError(400, 'SHIFT_NOT_RUNNING', 'There are no rides at the weekend');
  if (exceptionType === 'cancel' && newShiftCode) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'A cancellation must not have newShiftCode');
  }
  if (exceptionType !== 'cancel') {
    if (!newShiftCode) throw new ApiError(400, 'VALIDATION_ERROR', 'newShiftCode is required');
    const shift = await getShift(pool, newShiftCode);
    if (!shift || shift.direction !== direction) {
      throw new ApiError(400, 'VALIDATION_ERROR', `Shift ${newShiftCode} is not a ${direction} shift`);
    }
    if (!runsOn(shift, rideDate)) {
      throw new ApiError(400, 'SHIFT_NOT_RUNNING', `Shift ${newShiftCode} does not run on ${formatDay(rideDate)}`);
    }
  }

  const student = {
    id: req.user.id,
    fullName: req.user.row.full_name,
    lat: req.user.row.home_lat,
    lng: req.user.row.home_lng,
  };

  const exception = await pool.transaction(async (conn) => {
    const before = await rideOf(conn, student.id, rideDate, direction);
    // cancel needs a ride to cancel. change_shift needs a ride on the timetable that
    // day (it also re-books a cancelled ride: "Book this ride again" in the app).
    const hasRide = exceptionType === 'cancel' ? before.shiftCode : before.baseShift || before.exception;
    if (exceptionType !== 'add' && !hasRide) {
      throw new ApiError(400, 'VALIDATION_ERROR', `You have no ${direction} on ${formatDay(rideDate)} to change`);
    }

    // Too late once the van for the current ride has set off.
    if (before.shiftCode) {
      const [[started]] = await conn.query(
        `SELECT t.status FROM trip_stops s JOIN trips t ON t.trip_id = s.trip_id JOIN plans p ON p.plan_id = s.plan_id
         WHERE s.student_id = ? AND p.plan_date = ? AND p.shift_code = ? AND s.status <> 'cancelled'
           AND t.status <> 'planned'`,
        [student.id, rideDate, before.shiftCode]
      );
      if (started) throw new ApiError(409, 'CONFLICT', 'Your van has already set off for this ride');
    }

    // A new request for the same date and direction replaces the old one.
    await conn.query(
      `INSERT INTO ride_exceptions (student_id, ride_date, direction, exception_type, new_shift_code, status)
       VALUES (?, ?, ?, ?, ?, 'applied')
       ON DUPLICATE KEY UPDATE exception_type = VALUES(exception_type), new_shift_code = VALUES(new_shift_code),
         status = 'applied', created_at = CURRENT_TIMESTAMP, decided_by = NULL`,
      [student.id, rideDate, direction, exceptionType, newShiftCode]
    );
    const [[row]] = await conn.query(
      'SELECT * FROM ride_exceptions WHERE student_id = ? AND ride_date = ? AND direction = ?',
      [student.id, rideDate, direction]
    );

    const afterShift = exceptionType === 'cancel' ? null : newShiftCode;
    await plans.applyRideChange(conn, student, rideDate, before.shiftCode, afterShift);

    const day = formatDay(rideDate);
    const text = {
      cancel: `Your cancellation of the ${direction} on ${day} was applied.`,
      change_shift: `Your ${direction} on ${day} was moved to shift ${newShiftCode}.`,
      add: `Your extra ${direction} on ${day} (shift ${newShiftCode}) was added.`,
    }[exceptionType];
    await notify(conn, [student.id], text);
    await audit(conn, student.id, 'ride_exception.saved', 'ride_exception', row.exception_id, {
      rideDate, direction, exceptionType, newShiftCode,
    });
    return row;
  });

  res.status(201).json({
    exception: {
      exceptionId: exception.exception_id,
      rideDate: exception.ride_date,
      direction: exception.direction,
      exceptionType: exception.exception_type,
      newShiftCode: exception.new_shift_code,
      status: exception.status,
    },
  });
});
