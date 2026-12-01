// Plans in the database: build a draft, read a plan in the contract's shape, and the
// small edits used by the head's screen and by students' ride changes.
const ApiError = require('../utils/ApiError');
const { fromMinutes, toMinutes, hhmm, isoTimestamp, formatDay } = require('../utils/time');
const routing = require('./routing');
const { ridersFor, getShift } = require('./riders');
const { notify, headIds } = require('../utils/record');

// ---------- Reference data ----------

async function getCampus(conn) {
  const [rows] = await conn.query(
    "SELECT setting_key, setting_value FROM app_settings WHERE setting_key IN ('campus_lat', 'campus_lng')"
  );
  const s = Object.fromEntries(rows.map((r) => [r.setting_key, Number(r.setting_value)]));
  if (s.campus_lat === undefined || s.campus_lng === undefined) {
    throw new ApiError(409, 'CONFLICT', 'The campus location is not set yet');
  }
  return { lat: s.campus_lat, lng: s.campus_lng };
}

// Captains who can drive `shiftCode` on `date`: active, documents verified, licence valid
// on that date, an active van of their own, not marked unavailable for the shift, and
// not on leave. excludePlanId leaves out captains already driving in that plan.
async function eligibleCaptains(conn, date, shiftCode, excludePlanId = null) {
  const [rows] = await conn.query(
    `SELECT u.user_id, u.full_name, u.phone, u.home_lat, u.home_lng, v.plate_number, v.capacity,
            EXISTS (SELECT 1 FROM user_roles h WHERE h.user_id = u.user_id AND h.role = 'head') AS is_head
     FROM users u
     JOIN user_roles r ON r.user_id = u.user_id AND r.role = 'captain'
     JOIN captain_documents d ON d.captain_id = u.user_id
     JOIN vans v ON v.captain_id = u.user_id AND v.is_active
     WHERE u.is_active
       AND d.verification_status = 'verified'
       AND d.licence_expiry >= ?
       AND NOT EXISTS (SELECT 1 FROM captain_unavailable_shifts x
                       WHERE x.captain_id = u.user_id AND x.shift_code = ?)
       AND NOT EXISTS (SELECT 1 FROM captain_leaves l
                       WHERE l.captain_id = u.user_id AND l.leave_date = ?
                         AND (l.shift_code IS NULL OR l.shift_code = ?))
       AND NOT EXISTS (SELECT 1 FROM trips t WHERE t.plan_id = ? AND t.captain_id = u.user_id)
     ORDER BY u.user_id`,
    [date, shiftCode, date, shiftCode, excludePlanId]
  );
  return rows.map((r) => ({
    id: r.user_id,
    fullName: r.full_name,
    phone: r.phone,
    plate: r.plate_number,
    capacity: r.capacity,
    lat: r.home_lat,
    lng: r.home_lng,
    isHead: Boolean(r.is_head),
  }));
}

// ---------- Reading ----------

async function lockPlan(conn, planId) {
  const [rows] = await conn.query('SELECT * FROM plans WHERE plan_id = ? FOR UPDATE', [planId]);
  if (!rows[0]) throw new ApiError(404, 'NOT_FOUND', 'Plan not found');
  return rows[0];
}

async function findPlan(conn, date, shiftCode, { lock = false } = {}) {
  const [rows] = await conn.query(
    `SELECT * FROM plans WHERE plan_date = ? AND shift_code = ?${lock ? ' FOR UPDATE' : ''}`,
    [date, shiftCode]
  );
  return rows[0] || null;
}

// Active (not cancelled) stops of a plan, with student and trip info.
async function activeStops(conn, planId) {
  const [rows] = await conn.query(
    `SELECT s.stop_id, s.trip_id, s.stop_order, s.planned_time, s.status, s.student_id,
            u.full_name, u.phone, u.home_lat, u.home_lng, u.address_note
     FROM trip_stops s JOIN users u ON u.user_id = s.student_id
     WHERE s.plan_id = ? AND s.status <> 'cancelled'
     ORDER BY s.trip_id, s.stop_order`,
    [planId]
  );
  return rows;
}

// Riders of the plan's shift that have no active stop in it, with the reason.
async function unplacedOf(conn, plan, shift, stops) {
  const placed = new Set(stops.map((s) => s.student_id));
  const riders = await ridersFor(conn, plan.plan_date, shift);
  return riders
    .filter((r) => !placed.has(r.id))
    .map((r) => ({
      student: { id: r.id, fullName: r.fullName, phone: r.phone },
      reason: r.lat === null ? 'no_location' : 'not_enough_seats',
    }));
}

// Full plan object as in docs/API.md section 4.
async function planView(conn, planId) {
  const [[plan]] = await conn.query('SELECT * FROM plans WHERE plan_id = ?', [planId]);
  if (!plan) throw new ApiError(404, 'NOT_FOUND', 'Plan not found');
  const shift = await getShift(conn, plan.shift_code);

  const [trips] = await conn.query(
    `SELECT t.trip_id, t.status, t.start_time, u.user_id, u.full_name, u.phone, v.plate_number, v.capacity
     FROM trips t JOIN users u ON u.user_id = t.captain_id
     LEFT JOIN vans v ON v.captain_id = t.captain_id
     WHERE t.plan_id = ? ORDER BY t.trip_id`,
    [planId]
  );
  const stops = await activeStops(conn, planId);

  return {
    planId: plan.plan_id,
    date: plan.plan_date,
    shiftCode: plan.shift_code,
    direction: shift.direction,
    campusTime: shift.campusTime,
    status: plan.status,
    generatedAt: isoTimestamp(plan.generated_at),
    publishedAt: isoTimestamp(plan.published_at),
    trips: trips.map((t) => ({
      tripId: t.trip_id,
      status: t.status,
      startTime: hhmm(t.start_time),
      captain: { id: t.user_id, fullName: t.full_name, phone: t.phone },
      van: { plate: t.plate_number, capacity: t.capacity },
      stops: stops
        .filter((s) => s.trip_id === t.trip_id)
        .map((s, i) => ({
          stopId: s.stop_id,
          order: i + 1,
          plannedTime: hhmm(s.planned_time),
          status: s.status,
          student: { id: s.student_id, fullName: s.full_name, phone: s.phone },
        })),
    })),
    unplaced: await unplacedOf(conn, plan, shift, stops),
  };
}

// Short summary rows for GET /plans?date=
async function planSummaries(conn, date) {
  const [plans] = await conn.query(
    `SELECT p.*, (SELECT COUNT(*) FROM trips t WHERE t.plan_id = p.plan_id) AS trip_count
     FROM plans p WHERE p.plan_date = ? ORDER BY p.shift_code`,
    [date]
  );
  const out = [];
  for (const p of plans) {
    const shift = await getShift(conn, p.shift_code);
    const stops = await activeStops(conn, p.plan_id);
    out.push({
      planId: p.plan_id,
      date: p.plan_date,
      shiftCode: p.shift_code,
      status: p.status,
      tripCount: p.trip_count,
      riderCount: stops.length,
      unplacedCount: (await unplacedOf(conn, p, shift, stops)).length,
    });
  }
  return out;
}

// ---------- Building ----------

// Creates the draft plan for date+shift, or rebuilds the existing draft from scratch.
async function generate(conn, date, shift) {
  let plan = await findPlan(conn, date, shift.shiftCode, { lock: true });
  if (plan && plan.status === 'published') {
    throw new ApiError(409, 'PLAN_PUBLISHED', 'This plan is already published and cannot be rebuilt');
  }
  if (plan) {
    await conn.query('DELETE FROM trip_stops WHERE plan_id = ?', [plan.plan_id]);
    await conn.query('DELETE FROM trips WHERE plan_id = ?', [plan.plan_id]);
    await conn.query('UPDATE plans SET generated_at = CURRENT_TIMESTAMP WHERE plan_id = ?', [plan.plan_id]);
  } else {
    const [r] = await conn.query('INSERT INTO plans (plan_date, shift_code) VALUES (?, ?)', [date, shift.shiftCode]);
    plan = { plan_id: r.insertId };
  }

  const campus = await getCampus(conn);
  const riders = (await ridersFor(conn, date, shift)).filter((r) => r.lat !== null);
  const captains = await eligibleCaptains(conn, date, shift.shiftCode);
  const { groups } = routing.assignToVans(riders, captains, campus);

  for (const { captain, riders: group } of groups) {
    const ordered = routing.orderStops(group, shift.direction, campus);
    const home = captain.lat === null ? null : captain;
    const { startMin, times } = routing.computeTimes(ordered, shift.direction, campus, shift.campusTime, home);
    const [t] = await conn.query('INSERT INTO trips (plan_id, captain_id, start_time) VALUES (?, ?, ?)', [
      plan.plan_id, captain.id, fromMinutes(startMin),
    ]);
    await conn.query(
      'INSERT INTO trip_stops (trip_id, plan_id, student_id, stop_order, planned_time) VALUES ?',
      [ordered.map((s, i) => [t.insertId, plan.plan_id, s.id, i + 1, fromMinutes(times[i])])]
    );
  }
  return plan.plan_id;
}

// ---------- Editing one trip ----------

async function tripInfo(conn, tripId) {
  const [[t]] = await conn.query(
    `SELECT t.*, p.plan_date, p.shift_code, p.status AS plan_status,
            u.home_lat, u.home_lng, v.capacity, v.plate_number
     FROM trips t JOIN plans p ON p.plan_id = t.plan_id
     JOIN users u ON u.user_id = t.captain_id
     LEFT JOIN vans v ON v.captain_id = t.captain_id
     WHERE t.trip_id = ?`,
    [tripId]
  );
  return t || null;
}

// Re-number the trip's active stops in their current order (or `order`, a list of stop
// ids) and recompute every planned time and the start time. Cancelled stops keep their
// row but move to the end. Returns [{ studentId, before, after }] for changed times.
async function retimeTrip(conn, tripId, order = null) {
  const trip = await tripInfo(conn, tripId);
  const shift = await getShift(conn, trip.shift_code);
  const campus = await getCampus(conn);

  const [rows] = await conn.query(
    `SELECT s.stop_id, s.student_id, s.status, s.planned_time, u.home_lat AS lat, u.home_lng AS lng
     FROM trip_stops s JOIN users u ON u.user_id = s.student_id
     WHERE s.trip_id = ? ORDER BY s.stop_order`,
    [tripId]
  );
  let active = rows.filter((r) => r.status !== 'cancelled');
  const cancelled = rows.filter((r) => r.status === 'cancelled');
  if (order) active = order.map((id) => active.find((r) => r.stop_id === id));

  const home = trip.home_lat === null ? null : { lat: trip.home_lat, lng: trip.home_lng };
  const { startMin, times } = routing.computeTimes(active, shift.direction, campus, shift.campusTime, home);

  // Two steps, because (trip_id, stop_order) is unique: park every row on a free
  // number first, then write the final numbers.
  await conn.query('UPDATE trip_stops SET stop_order = stop_order + 1000 WHERE trip_id = ?', [tripId]);
  const changes = [];
  for (let i = 0; i < active.length; i++) {
    const time = fromMinutes(times[i]);
    await conn.query('UPDATE trip_stops SET stop_order = ?, planned_time = ? WHERE stop_id = ?', [
      i + 1, time, active[i].stop_id,
    ]);
    if (hhmm(active[i].planned_time) !== time) {
      changes.push({ studentId: active[i].student_id, before: hhmm(active[i].planned_time), after: time });
    }
  }
  for (let i = 0; i < cancelled.length; i++) {
    await conn.query('UPDATE trip_stops SET stop_order = ? WHERE stop_id = ?', [
      active.length + i + 1, cancelled[i].stop_id,
    ]);
  }
  await conn.query('UPDATE trips SET start_time = ? WHERE trip_id = ?', [
    active.length ? fromMinutes(startMin) : shift.campusTime, tripId,
  ]);
  return changes;
}

const seatsUsed = async (conn, tripId) => {
  const [[r]] = await conn.query(
    "SELECT COUNT(*) AS n FROM trip_stops WHERE trip_id = ? AND status <> 'cancelled'",
    [tripId]
  );
  return r.n;
};

// Put a student into a trip at the cheapest position. Reuses a cancelled stop row of
// the same student in the same plan, because a student has at most one row per plan.
async function insertIntoTrip(conn, tripId, student) {
  const trip = await tripInfo(conn, tripId);
  const shift = await getShift(conn, trip.shift_code);
  const campus = await getCampus(conn);

  const [rows] = await conn.query(
    `SELECT s.stop_id, u.home_lat AS lat, u.home_lng AS lng FROM trip_stops s
     JOIN users u ON u.user_id = s.student_id
     WHERE s.trip_id = ? AND s.status <> 'cancelled' ORDER BY s.stop_order`,
    [tripId]
  );
  const at = routing.bestInsertion(rows, student, shift.direction, campus).index;

  const [[old]] = await conn.query('SELECT stop_id FROM trip_stops WHERE plan_id = ? AND student_id = ?', [
    trip.plan_id, student.id,
  ]);
  let stopId;
  if (old) {
    stopId = old.stop_id;
    await conn.query(
      "UPDATE trip_stops SET trip_id = ?, stop_order = 999, status = 'pending', status_updated_at = NULL WHERE stop_id = ?",
      [tripId, stopId]
    );
  } else {
    const [r] = await conn.query(
      "INSERT INTO trip_stops (trip_id, plan_id, student_id, stop_order, planned_time) VALUES (?, ?, ?, 999, '00:00')",
      [tripId, trip.plan_id, student.id]
    );
    stopId = r.insertId;
  }
  const order = rows.map((r) => r.stop_id);
  order.splice(at, 0, stopId);
  return retimeTrip(conn, tripId, order);
}

// ---------- A student's ride changed (ride exception) ----------

// Moves a student between the plans of one date after a ride exception.
//   fromShift: shift they rode before (or null), toShift: shift they ride now (or null).
// Draft plans are edited quietly (the head sees the result). Published plans keep
// everyone informed through the inbox.
async function applyRideChange(conn, student, date, fromShift, toShift) {
  if (fromShift === toShift) return;
  const day = formatDay(date);

  if (fromShift) {
    const plan = await findPlan(conn, date, fromShift, { lock: true });
    const [[stop]] = plan
      ? await conn.query(
          "SELECT stop_id, trip_id FROM trip_stops WHERE plan_id = ? AND student_id = ? AND status <> 'cancelled'",
          [plan.plan_id, student.id]
        )
      : [[]];
    if (stop) {
      const trip = await tripInfo(conn, stop.trip_id);
      if (plan.status === 'draft') {
        await conn.query('DELETE FROM trip_stops WHERE stop_id = ?', [stop.stop_id]);
        await retimeTrip(conn, stop.trip_id);
      } else {
        // Published: keep the row for the record; other students keep their times.
        await conn.query(
          "UPDATE trip_stops SET status = 'cancelled', status_updated_at = CURRENT_TIMESTAMP WHERE stop_id = ?",
          [stop.stop_id]
        );
        await notify(conn, [trip.captain_id],
          `${student.fullName} no longer rides shift ${fromShift} on ${day}. Skip their stop.`, plan.plan_id);
      }
    }
  }

  if (toShift) {
    const plan = await findPlan(conn, date, toShift, { lock: true });
    if (!plan) return; // no plan yet: the student is included when it is generated
    const published = plan.status === 'published';

    if (student.lat === null) {
      if (published) {
        await notify(conn, await headIds(conn),
          `${student.fullName} needs shift ${toShift} on ${day} but has no home location set.`, plan.plan_id);
      }
      return;
    }

    // The trip with a free seat where the student adds the smallest detour.
    const campus = await getCampus(conn);
    const shift = await getShift(conn, toShift);
    const [trips] = await conn.query(
      "SELECT trip_id FROM trips WHERE plan_id = ? AND status = 'planned' ORDER BY trip_id",
      [plan.plan_id]
    );
    let best = null;
    for (const { trip_id: tripId } of trips) {
      const info = await tripInfo(conn, tripId);
      if ((await seatsUsed(conn, tripId)) >= info.capacity) continue;
      const [stops] = await conn.query(
        `SELECT u.home_lat AS lat, u.home_lng AS lng FROM trip_stops s JOIN users u ON u.user_id = s.student_id
         WHERE s.trip_id = ? AND s.status <> 'cancelled' ORDER BY s.stop_order`,
        [tripId]
      );
      const { cost } = routing.bestInsertion(stops, student, shift.direction, campus);
      if (!best || cost < best.cost) best = { tripId, cost, info };
    }

    if (!best) {
      if (published) {
        await notify(conn, await headIds(conn),
          `No free seat for ${student.fullName} on shift ${toShift}, ${day}. Please arrange a ride.`, plan.plan_id);
        await notify(conn, [student.id],
          `There is no free seat on shift ${toShift} for ${day} yet. The head has been told.`, plan.plan_id);
      }
      return;
    }

    const changes = await insertIntoTrip(conn, best.tripId, student);
    if (published) {
      const mine = changes.find((c) => c.studentId === student.id);
      const verb = shift.direction === 'pickup' ? 'pickup' : 'dropoff';
      await notify(conn, [student.id],
        `Your ${verb} for ${day} (shift ${toShift}) is confirmed: van ${best.info.plate_number}, ${mine ? mine.after : ''}.`,
        plan.plan_id);
      await notify(conn, [best.info.captain_id],
        `${student.fullName} was added to your shift ${toShift} trip on ${day}.`, plan.plan_id);
      // Others whose time moved by 3 minutes or more are told the new time.
      const moved = changes.filter(
        (c) => c.studentId !== student.id && Math.abs(toMinutes(c.after) - toMinutes(c.before)) >= 3
      );
      for (const c of moved) {
        await notify(conn, [c.studentId],
          `Your ${verb} time for ${day} (shift ${toShift}) changed to ${c.after}.`, plan.plan_id);
      }
    }
  }
}

module.exports = {
  getCampus, eligibleCaptains, lockPlan, findPlan, planView, planSummaries,
  generate, tripInfo, retimeTrip, seatsUsed, insertIntoTrip, applyRideChange,
};
