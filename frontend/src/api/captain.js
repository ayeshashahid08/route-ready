import { USE_MOCK, delay, request } from "./core";
import mock from "../mock/mock-data.json";
import { isWeekend } from "../ui/dates";

/*
  Captain trip calls (docs/API.md section 5).
  Fake mode shows mock.captainTrips on any weekday you pick, and remembers
  stop and trip status changes in memory.
*/

const fakeStopStatus = {}; // stopId -> status
const fakeTripStatus = {}; // tripId -> status

function fakeTrips(date) {
  if (isWeekend(date)) return [];
  return mock.captainTrips.map((t) => ({
    ...structuredClone(t),
    date,
    status: fakeTripStatus[t.tripId] || t.status,
    stops: t.stops.map((s) => ({ ...structuredClone(s), status: fakeStopStatus[s.stopId] || s.status })),
  }));
}

/**
 * GET /api/me/trips?date=YYYY-MM-DD  (date defaults to today on the server)
 * -> [{ tripId, planId, date, shiftCode, direction, status, startTime, campusTime, van: { plate },
 *       stops: [{ stopId, order, plannedTime, status, student: { id, fullName, phone, lat, lng, addressNote } }] }]
 */
export const getTrips = (date) =>
  USE_MOCK ? delay(fakeTrips(date)) : request(`/api/me/trips${date ? `?date=${date}` : ""}`);

/** PATCH /api/trip-stops/:stopId  { status: "picked_up" | "no_show" | "pending" } -> { stopId, status } */
export const setStopStatus = (stopId, status) => {
  if (USE_MOCK) {
    fakeStopStatus[stopId] = status;
    return delay({ stopId, status });
  }
  return request(`/api/trip-stops/${stopId}`, { method: "PATCH", body: JSON.stringify({ status }) });
};

/** PATCH /api/trips/:tripId  { status: "in_progress" | "completed" } -> { tripId, status } */
export const setTripStatus = (tripId, status) => {
  if (USE_MOCK) {
    fakeTripStatus[tripId] = status;
    return delay({ tripId, status });
  }
  return request(`/api/trips/${tripId}`, { method: "PATCH", body: JSON.stringify({ status }) });
};
