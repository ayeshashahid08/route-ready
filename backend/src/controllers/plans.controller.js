const { z } = require('zod');
const pool = require('../db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const parse = require('../utils/validate');
const { today, isValidDate, formatDay } = require('../utils/time');
const { notify, audit } = require('../utils/record');
const { getShift, runsOn } = require('../services/riders');
const plans = require('../services/plans');

const dateField = z.string().refine(isValidDate, 'date must be a date YYYY-MM-DD');
const shiftField = z.string().trim().toUpperCase().min(1);
const idParam = z.object({ planId: z.coerce.number().int().positive() });

async function shiftFor(code, date) {
  const shift = await getShift(pool, code);
  if (!shift) throw new ApiError(400, 'VALIDATION_ERROR', `Unknown shift ${code}`);
  if (!runsOn(shift, date)) {
    throw new ApiError(400, 'SHIFT_NOT_RUNNING', `Shift ${code} does not run on ${formatDay(date)}`);
  }
  return shift;
}

// A draft plan, locked for the rest of the transaction.
async function lockDraft(conn, planId) {
  const plan = await plans.lockPlan(conn, planId);
  if (plan.status !== 'draft') {
    throw new ApiError(409, 'PLAN_PUBLISHED', 'This plan is published and can no longer be changed');
  }
  return plan;
}

exports.eligibleCaptains = asyncHandler(async (req, res) => {
  const { date, shiftCode } = parse(z.object({ date: dateField, shiftCode: shiftField }), req.query);
  await shiftFor(shiftCode, date);
  const plan = await plans.findPlan(pool, date, shiftCode);
  const list = await plans.eligibleCaptains(pool, date, shiftCode, plan ? plan.plan_id : null);
  res.json(list.map(({ id, fullName, phone, plate }) => ({ id, fullName, phone, plate })));
});

exports.listPlans = asyncHandler(async (req, res) => {
  const { date } = parse(z.object({ date: dateField }), req.query);
  res.json(await plans.planSummaries(pool, date));
});

exports.getPlan = asyncHandler(async (req, res) => {
  const { planId } = parse(idParam, req.params);
  res.json(await plans.planView(pool, planId));
});

exports.generate = asyncHandler(async (req, res) => {
  const { date, shiftCode } = parse(z.object({ date: dateField, shiftCode: shiftField }), req.body);
  if (date < today()) throw new ApiError(400, 'DATE_IN_PAST', 'Plans can only be made for today or later');
  const shift = await shiftFor(shiftCode, date);

  const planId = await pool.transaction(async (conn) => {
    const id = await plans.generate(conn, date, shift);
    await audit(conn, req.user.id, 'plan.generated', 'plan', id, { date, shiftCode });
    return id;
  });
  res.json(await plans.planView(pool, planId));
});

exports.moveStudent = asyncHandler(async (req, res) => {
  const { planId } = parse(idParam, req.params);
  const { studentId, toTripId } = parse(
    z.object({ studentId: z.number().int().positive(), toTripId: z.number().int().positive() }),
    req.body
  );

  await pool.transaction(async (conn) => {
    await lockDraft(conn, planId);
    const target = await plans.tripInfo(conn, toTripId);
    if (!target || target.plan_id !== planId) throw new ApiError(404, 'NOT_FOUND', 'That van is not in this plan');

    // The student must ride this shift: already on a van, or listed as unplaced.
    const view = await plans.planView(conn, planId);
    const onTrip = view.trips.find((t) => t.stops.some((s) => s.student.id === studentId));
    const unplaced = view.unplaced.find((u) => u.student.id === studentId);
    if (!onTrip && !unplaced) throw new ApiError(404, 'NOT_FOUND', 'That student does not ride this shift');
    if (onTrip && onTrip.tripId === toTripId) return; // already there
    if (unplaced && unplaced.reason === 'no_location') {
      throw new ApiError(409, 'CONFLICT', 'This student has no home location yet, so they cannot be placed');
    }
    if ((await plans.seatsUsed(conn, toTripId)) >= target.capacity) {
      throw new ApiError(409, 'CONFLICT', 'That van has no free seat');
    }

    const [[u]] = await conn.query('SELECT user_id, home_lat, home_lng FROM users WHERE user_id = ?', [studentId]);
    if (onTrip) {
      await conn.query('DELETE FROM trip_stops WHERE plan_id = ? AND student_id = ?', [planId, studentId]);
      await plans.retimeTrip(conn, onTrip.tripId);
    }
    await plans.insertIntoTrip(conn, toTripId, { id: u.user_id, lat: u.home_lat, lng: u.home_lng });
    await audit(conn, req.user.id, 'plan.student_moved', 'plan', planId, {
      studentId, fromTripId: onTrip ? onTrip.tripId : null, toTripId,
    });
  });
  res.json(await plans.planView(pool, planId));
});

exports.swapCaptain = asyncHandler(async (req, res) => {
  const { planId } = parse(idParam, req.params);
  const { tripId, newCaptainId } = parse(
    z.object({ tripId: z.number().int().positive(), newCaptainId: z.number().int().positive() }),
    req.body
  );

  await pool.transaction(async (conn) => {
    const plan = await lockDraft(conn, planId);
    const trip = await plans.tripInfo(conn, tripId);
    if (!trip || trip.plan_id !== planId) throw new ApiError(404, 'NOT_FOUND', 'That van is not in this plan');
    if (trip.captain_id === newCaptainId) return;

    const eligible = await plans.eligibleCaptains(conn, plan.plan_date, plan.shift_code, planId);
    const captain = eligible.find((c) => c.id === newCaptainId);
    if (!captain) throw new ApiError(400, 'VALIDATION_ERROR', 'That captain cannot drive this shift');
    if ((await plans.seatsUsed(conn, tripId)) > captain.capacity) {
      throw new ApiError(409, 'CONFLICT', `${captain.fullName}'s van is too small for this trip`);
    }

    await conn.query('UPDATE trips SET captain_id = ? WHERE trip_id = ?', [newCaptainId, tripId]);
    await plans.retimeTrip(conn, tripId); // start time depends on where the captain lives
    await audit(conn, req.user.id, 'plan.captain_swapped', 'plan', planId, {
      tripId, fromCaptainId: trip.captain_id, toCaptainId: newCaptainId,
    });
  });
  res.json(await plans.planView(pool, planId));
});

exports.publish = asyncHandler(async (req, res) => {
  const { planId } = parse(idParam, req.params);

  await pool.transaction(async (conn) => {
    const plan = await lockDraft(conn, planId);
    await conn.query(
      "UPDATE plans SET status = 'published', published_at = CURRENT_TIMESTAMP, published_by = ? WHERE plan_id = ?",
      [req.user.id, planId]
    );

    // Tell everyone involved.
    const view = await plans.planView(conn, planId);
    const day = formatDay(view.date);
    const what = view.direction === 'pickup' ? 'pickup' : 'dropoff';
    for (const t of view.trips) {
      await notify(conn, [t.captain.id],
        `You drive shift ${view.shiftCode} on ${day}: ${t.stops.length} stop${t.stops.length === 1 ? '' : 's'}, start ${t.startTime}, van ${t.van.plate}.`,
        planId);
      for (const s of t.stops) {
        await notify(conn, [s.student.id],
          `Your ${what} for ${day} (shift ${view.shiftCode}) is confirmed: van ${t.van.plate}, ${s.plannedTime}.`,
          planId);
      }
    }
    for (const u of view.unplaced) {
      const why = u.reason === 'no_location' ? ' Please set your home location.' : ' The head will contact you.';
      await notify(conn, [u.student.id],
        `We could not place you on a van for ${day} (shift ${view.shiftCode}).${why}`, planId);
    }
    await audit(conn, req.user.id, 'plan.published', 'plan', planId, {
      trips: view.trips.length, unplaced: view.unplaced.length,
    });
  });
  res.json(await plans.planView(pool, planId));
});
