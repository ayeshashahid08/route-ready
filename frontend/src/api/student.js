import { USE_MOCK, delay, request } from "./core";
import mock from "../mock/mock-data.json";
import { addDays, nextWeekday, weekdayOf, isWeekend } from "../ui/dates";

/*
  Student calls (docs/API.md sections 2 and 3).

  Fake mode keeps the schedule and ride changes in memory, so saving and
  changing rides visibly works. Rides are built from the fake schedule for the
  requested dates, and the three examples in mock.rides (assigned, scheduled,
  cancelled) are placed on the first two weekdays of the range, so the demo
  always shows upcoming rides rather than past ones.
*/

let fakeSchedule = structuredClone(mock.schedule);
const fakeExceptions = {}; // "date|direction" -> exception
let nextExceptionId = 100;

/** GET /api/shifts -> [{ shiftCode, direction, campusTime, weekdays }] */
export const getShifts = () => (USE_MOCK ? delay(mock.shifts) : request("/api/shifts"));

/** GET /api/me/schedule -> { termId, termName, days: [{ weekday, pickupShiftCode, dropoffShiftCode }] } */
export const getSchedule = () => (USE_MOCK ? delay(structuredClone(fakeSchedule)) : request("/api/me/schedule"));

/** PUT /api/me/schedule  { days } -> same shape as GET. Send only the days with rides. */
export const saveSchedule = (days) => {
  if (USE_MOCK) {
    fakeSchedule = { ...fakeSchedule, days: structuredClone(days) };
    return delay(structuredClone(fakeSchedule));
  }
  return request("/api/me/schedule", { method: "PUT", body: JSON.stringify({ days }) });
};

function fakeRides(from, to) {
  const shifts = Object.fromEntries(mock.shifts.map((s) => [s.shiftCode, s]));
  const first = nextWeekday(from);
  const second = nextWeekday(addDays(first, 1));
  // Where each mock example lands: mock day 1 -> first weekday, mock day 2 -> second
  const mockDates = [...new Set(mock.rides.map((r) => r.date))].sort();
  const placed = Object.fromEntries(
    mock.rides.map((r) => [`${r.date === mockDates[0] ? first : second}|${r.direction}`, r])
  );

  const rides = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (isWeekend(d)) continue;
    const day = fakeSchedule.days.find((x) => x.weekday === weekdayOf(d));
    for (const direction of ["pickup", "dropoff"]) {
      const key = `${d}|${direction}`;
      const scheduled = day?.[direction === "pickup" ? "pickupShiftCode" : "dropoffShiftCode"] ?? null;
      const example = placed[key];
      const exception = fakeExceptions[key];
      let ride = null;

      if (example && example.state !== "cancelled") {
        ride = { ...structuredClone(example), date: d };
      } else if (scheduled) {
        ride = {
          date: d,
          direction,
          shiftCode: scheduled,
          campusTime: shifts[scheduled].campusTime,
          state: "scheduled",
          exception: null,
          assignment: null,
        };
      }
      if (example?.state === "cancelled" && !exception) {
        ride = { ...structuredClone(example), date: d };
      }

      if (exception) {
        const code = exception.newShiftCode || ride?.shiftCode;
        if (!code) continue;
        ride = {
          date: d,
          direction,
          shiftCode: code,
          campusTime: shifts[code].campusTime,
          state: exception.type === "cancel" ? "cancelled" : "scheduled",
          exception,
          assignment: null,
        };
      }
      if (ride) rides.push(ride);
    }
  }
  return rides;
}

/**
 * GET /api/me/rides?from=YYYY-MM-DD&to=YYYY-MM-DD (14 days at most)
 * -> [{ date, direction, shiftCode, campusTime, state, exception, assignment }]
 */
export const getRides = (from, to) =>
  USE_MOCK ? delay(fakeRides(from, to)) : request(`/api/me/rides?from=${from}&to=${to}`);

/**
 * POST /api/me/ride-exceptions
 *   { rideDate, direction, exceptionType: "cancel" | "change_shift" | "add", newShiftCode? }
 * cancel has no newShiftCode; change_shift and add need one with the same direction.
 * -> 201 { exception: { exceptionId, rideDate, direction, exceptionType, newShiftCode, status } }
 */
export const createRideException = ({ rideDate, direction, exceptionType, newShiftCode }) => {
  const body = { rideDate, direction, exceptionType };
  if (exceptionType !== "cancel") body.newShiftCode = newShiftCode;

  if (USE_MOCK) {
    const exceptionId = nextExceptionId++;
    fakeExceptions[`${rideDate}|${direction}`] = {
      exceptionId,
      type: exceptionType,
      newShiftCode: body.newShiftCode ?? null,
      status: "applied",
    };
    return delay({ exception: { exceptionId, ...body, newShiftCode: body.newShiftCode ?? null, status: "applied" } });
  }
  return request("/api/me/ride-exceptions", { method: "POST", body: JSON.stringify(body) });
};
