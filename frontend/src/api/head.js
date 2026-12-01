import { USE_MOCK, delay, request } from "./core";
import mock from "../mock/mock-data.json";
import { isWeekend, toMinutes, fromMinutes } from "../ui/dates";

/*
  Head plan calls (docs/API.md section 4).

  Fake mode keeps plans in memory, one per date and shift. Every weekday starts
  with the mock draft plan for shift A (two vans, Student 16 unplaced). Generating
  another shift copies the same example with times moved to that shift, so the
  page can be tried end to end. Moves, swaps and publishing change the copy.
*/

const CAPACITY_MSG = "That van has no free seat.";
const fakePlans = {}; // "date|shiftCode" -> plan
let nextPlanId = 500;

const shiftsByCode = Object.fromEntries(mock.shifts.map((s) => [s.shiftCode, s]));

function retime(plan, shift) {
  const p = structuredClone(plan);
  p.shiftCode = shift.shiftCode;
  p.direction = shift.direction;
  p.campusTime = shift.campusTime;
  if (shift.direction === "pickup") {
    const offset = toMinutes(shift.campusTime) - toMinutes(mock.plan.campusTime);
    for (const t of p.trips) {
      t.startTime = fromMinutes(toMinutes(t.startTime) + offset);
      for (const s of t.stops) s.plannedTime = fromMinutes(toMinutes(s.plannedTime) + offset);
    }
  } else {
    for (const t of p.trips) {
      t.startTime = shift.campusTime;
      t.stops.forEach((s, i) => (s.plannedTime = fromMinutes(toMinutes(shift.campusTime) + 15 + i * 12)));
    }
  }
  return p;
}

function seed(date) {
  const key = `${date}|A`;
  if (!isWeekend(date) && !fakePlans[key]) {
    fakePlans[key] = { ...structuredClone(mock.plan), date, planId: nextPlanId++ };
  }
}

const findPlan = (planId) => Object.values(fakePlans).find((p) => p.planId === Number(planId));

const fail = (message) => Promise.reject(new Error(message));

/** GET /api/plans?date= -> [{ planId, date, shiftCode, status, tripCount, riderCount, unplacedCount }] */
export const getPlans = (date) => {
  if (USE_MOCK) {
    seed(date);
    const list = Object.values(fakePlans)
      .filter((p) => p.date === date)
      .map((p) => ({
        planId: p.planId,
        date: p.date,
        shiftCode: p.shiftCode,
        status: p.status,
        tripCount: p.trips.length,
        riderCount: p.trips.reduce((n, t) => n + t.stops.length, 0),
        unplacedCount: p.unplaced.length,
      }));
    return delay(list);
  }
  return request(`/api/plans?date=${date}`);
};

/** GET /api/plans/:planId -> plan */
export const getPlan = (planId) => {
  if (USE_MOCK) {
    const p = findPlan(planId);
    return p ? delay(structuredClone(p)) : fail("Plan not found.");
  }
  return request(`/api/plans/${planId}`);
};

/** POST /api/plans/generate { date, shiftCode } -> plan. Rebuilding a draft discards manual edits. 409 if published. */
export const generatePlan = (date, shiftCode) => {
  if (USE_MOCK) {
    const key = `${date}|${shiftCode}`;
    const existing = fakePlans[key];
    if (existing?.status === "published") return fail("This plan is already published, so it can’t be rebuilt.");
    const plan = {
      ...retime(mock.plan, shiftsByCode[shiftCode]),
      date,
      planId: existing?.planId ?? nextPlanId++,
      status: "draft",
      generatedAt: new Date().toISOString(),
      publishedAt: null,
    };
    fakePlans[key] = plan;
    return delay(structuredClone(plan));
  }
  return request("/api/plans/generate", { method: "POST", body: JSON.stringify({ date, shiftCode }) });
};

/** GET /api/captains/eligible?date=&shiftCode= -> [{ id, fullName, phone, plate }] */
export const getEligibleCaptains = (date, shiftCode) =>
  USE_MOCK ? delay(mock.eligibleCaptains) : request(`/api/captains/eligible?date=${date}&shiftCode=${shiftCode}`);

/** POST /api/plans/:planId/move-student { studentId, toTripId } -> plan. Needs a free seat (409). Draft only. */
export const moveStudent = (planId, studentId, toTripId) => {
  if (USE_MOCK) {
    const p = findPlan(planId);
    if (!p || p.status !== "draft") return fail("Only draft plans can be changed.");
    const target = p.trips.find((t) => t.tripId === toTripId);
    if (target.stops.length >= target.van.capacity) return fail(CAPACITY_MSG);

    let student = null;
    for (const t of p.trips) {
      const i = t.stops.findIndex((s) => s.student.id === studentId);
      if (i >= 0) {
        student = t.stops[i].student;
        t.stops.splice(i, 1);
        t.stops.forEach((s, n) => (s.order = n + 1));
      }
    }
    const u = p.unplaced.findIndex((x) => x.student.id === studentId);
    if (u >= 0) {
      student = p.unplaced[u].student;
      p.unplaced.splice(u, 1);
    }
    const last = target.stops[target.stops.length - 1];
    target.stops.push({
      stopId: 900 + studentId,
      order: target.stops.length + 1,
      plannedTime: fromMinutes(toMinutes(last ? last.plannedTime : target.startTime) + 12),
      status: "pending",
      student,
    });
    return delay(structuredClone(p));
  }
  return request(`/api/plans/${planId}/move-student`, {
    method: "POST",
    body: JSON.stringify({ studentId, toTripId }),
  });
};

/** POST /api/plans/:planId/swap-captain { tripId, newCaptainId } -> plan. Draft only. */
export const swapCaptain = (planId, tripId, newCaptainId) => {
  if (USE_MOCK) {
    const p = findPlan(planId);
    if (!p || p.status !== "draft") return fail("Only draft plans can be changed.");
    const c = mock.eligibleCaptains.find((x) => x.id === newCaptainId);
    if (!c) return fail("That captain can’t drive this shift.");
    const trip = p.trips.find((t) => t.tripId === tripId);
    trip.captain = { id: c.id, fullName: c.fullName, phone: c.phone };
    return delay(structuredClone(p));
  }
  return request(`/api/plans/${planId}/swap-captain`, {
    method: "POST",
    body: JSON.stringify({ tripId, newCaptainId }),
  });
};

/** POST /api/plans/:planId/publish -> plan. Sends inbox messages to students and captains. */
export const publishPlan = (planId) => {
  if (USE_MOCK) {
    const p = findPlan(planId);
    if (!p) return fail("Plan not found.");
    p.status = "published";
    p.publishedAt = new Date().toISOString();
    return delay(structuredClone(p));
  }
  return request(`/api/plans/${planId}/publish`, { method: "POST" });
};
