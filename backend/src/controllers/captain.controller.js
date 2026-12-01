const { z } = require('zod');
const pool = require('../db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const parse = require('../utils/validate');
const { today, isValidDate, hhmm } = require('../utils/time');

// GET /me/trips?date=  The captain's trips in published plans for one day.
exports.getTrips = asyncHandler(async (req, res) => {
  const { date } = parse(
    z.object({ date: z.string().refine(isValidDate, 'date must be a date YYYY-MM-DD').optional() }),
    req.query
  );
  const day = date || today();

  const [trips] = await pool.query(
    `SELECT t.trip_id, t.plan_id, t.status, t.start_time, p.plan_date, p.shift_code,
            s.direction, s.campus_time, v.plate_number
     FROM trips t JOIN plans p ON p.plan_id = t.plan_id
     JOIN shifts s ON s.shift_code = p.shift_code
     LEFT JOIN vans v ON v.captain_id = t.captain_id
     WHERE t.captain_id = ? AND p.plan_date = ? AND p.status = 'published'
     ORDER BY t.start_time`,
    [req.user.id, day]
  );
  if (!trips.length) return res.json([]);

  const [stops] = await pool.query(
    `SELECT st.stop_id, st.trip_id, st.planned_time, st.status,
            u.user_id, u.full_name, u.phone, u.home_lat, u.home_lng, u.address_note
     FROM trip_stops st JOIN users u ON u.user_id = st.student_id
     WHERE st.trip_id IN (?) AND st.status <> 'cancelled'
     ORDER BY st.trip_id, st.stop_order`,
    [trips.map((t) => t.trip_id)]
  );

  res.json(
    trips.map((t) => ({
      tripId: t.trip_id,
      planId: t.plan_id,
      date: t.plan_date,
      shiftCode: t.shift_code,
      direction: t.direction,
      status: t.status,
      startTime: hhmm(t.start_time),
      campusTime: hhmm(t.campus_time),
      van: { plate: t.plate_number },
      stops: stops
        .filter((s) => s.trip_id === t.trip_id)
        .map((s, i) => ({
          stopId: s.stop_id,
          order: i + 1,
          plannedTime: hhmm(s.planned_time),
          status: s.status,
          student: {
            id: s.user_id,
            fullName: s.full_name,
            phone: s.phone,
            lat: s.home_lat,
            lng: s.home_lng,
            addressNote: s.address_note,
          },
        })),
    }))
  );
});

// A trip of this captain in a published plan, or 404 (also for other captains' trips,
// so ids of other people's trips cannot be probed).
async function ownTrip(tripId, captainId) {
  const [[t]] = await pool.query(
    `SELECT t.* FROM trips t JOIN plans p ON p.plan_id = t.plan_id
     WHERE t.trip_id = ? AND t.captain_id = ? AND p.status = 'published'`,
    [tripId, captainId]
  );
  if (!t) throw new ApiError(404, 'NOT_FOUND', 'Trip not found');
  return t;
}

exports.setStopStatus = asyncHandler(async (req, res) => {
  const { stopId } = parse(z.object({ stopId: z.coerce.number().int().positive() }), req.params);
  const { status } = parse(z.object({ status: z.enum(['picked_up', 'no_show', 'pending']) }), req.body);

  const [[stop]] = await pool.query('SELECT * FROM trip_stops WHERE stop_id = ?', [stopId]);
  if (!stop) throw new ApiError(404, 'NOT_FOUND', 'Stop not found');
  const trip = await ownTrip(stop.trip_id, req.user.id);
  if (stop.status === 'cancelled') throw new ApiError(409, 'CONFLICT', 'This student cancelled the ride');
  if (trip.status === 'completed') throw new ApiError(409, 'CONFLICT', 'This trip is already completed');

  await pool.query('UPDATE trip_stops SET status = ?, status_updated_at = CURRENT_TIMESTAMP WHERE stop_id = ?', [
    status, stopId,
  ]);
  res.json({ stopId, status });
});

// planned -> in_progress -> completed
const NEXT = { in_progress: ['planned'], completed: ['planned', 'in_progress'] };

exports.setTripStatus = asyncHandler(async (req, res) => {
  const { tripId } = parse(z.object({ tripId: z.coerce.number().int().positive() }), req.params);
  const { status } = parse(z.object({ status: z.enum(['in_progress', 'completed']) }), req.body);

  const trip = await ownTrip(tripId, req.user.id);
  if (trip.status !== status) {
    if (!NEXT[status].includes(trip.status)) {
      throw new ApiError(409, 'CONFLICT', `A ${trip.status.replace('_', ' ')} trip cannot become ${status.replace('_', ' ')}`);
    }
    await pool.query('UPDATE trips SET status = ? WHERE trip_id = ?', [status, tripId]);
  }
  res.json({ tripId, status });
});
