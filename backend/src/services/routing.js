// Pure functions (no database) that turn students and captains into van routes.
// Kept separate so the planning rules are easy to read and to test.
const geo = require('./geo');
const { toMinutes } = require('../utils/time');

// Order stops for one van. Nearest neighbour starting at campus gives a route that
// leaves campus and fans outward. A dropoff drives it as is; a pickup drives it
// backwards, so the van collects the farthest student first and ends at campus.
function orderStops(students, direction, campus) {
  const left = [...students];
  const route = [];
  let here = campus;
  while (left.length) {
    let best = 0;
    for (let i = 1; i < left.length; i++) {
      if (geo.distanceKm(here, left[i]) < geo.distanceKm(here, left[best])) best = i;
    }
    here = left.splice(best, 1)[0];
    route.push(here);
  }
  return direction === 'pickup' ? route.reverse() : route;
}

// Planned time (minutes after midnight) at each stop, plus the trip start time.
// stops: in driving order, each with lat/lng.  captainHome: {lat,lng} or null.
function computeTimes(stops, direction, campus, campusTime, captainHome) {
  const campusMin = toMinutes(campusTime);
  if (!stops.length) return { startMin: campusMin, times: [] };

  if (direction === 'dropoff') {
    const times = [];
    let t = campusMin;
    let here = campus;
    for (const s of stops) {
      t += geo.travelMin(here, s);
      times.push(Math.round(t));
      t += geo.DWELL_MIN;
      here = s;
    }
    return { startMin: campusMin, times };
  }

  // Pickup: work backwards from the arrival time at campus. Times are rounded down,
  // so a student is never told a time later than the van may come.
  const exact = new Array(stops.length);
  let t = campusMin - geo.ARRIVAL_BUFFER_MIN;
  let next = campus;
  for (let i = stops.length - 1; i >= 0; i--) {
    t -= geo.travelMin(stops[i], next) + geo.DWELL_MIN;
    exact[i] = t;
    next = stops[i];
  }
  const lead = captainHome ? Math.max(geo.MIN_LEAD_MIN, geo.travelMin(captainHome, stops[0])) : geo.NO_HOME_LEAD_MIN;
  return { startMin: Math.floor(exact[0] - lead), times: exact.map(Math.floor) };
}

// Where to put one extra student into an existing route so the detour is smallest.
// Returns { index, cost }: the index the student takes in `stops`, and the extra km.
function bestInsertion(stops, student, direction, campus) {
  const path = direction === 'pickup' ? [...stops, campus] : [campus, ...stops];
  const offset = direction === 'pickup' ? 0 : 1; // path index of stops[0]
  const d = geo.distanceKm;
  let bestIdx = 0;
  let bestCost = Infinity;
  for (let i = 0; i <= stops.length; i++) {
    const p = i + offset; // student would sit at path index p
    const prev = path[p - 1];
    const next = path[p];
    let cost;
    if (prev && next) cost = d(prev, student) + d(student, next) - d(prev, next);
    else cost = d(student, prev || next);
    if (cost < bestCost) {
      bestCost = cost;
      bestIdx = i;
    }
  }
  return { index: bestIdx, cost: bestCost };
}

// Split riders between captains.
//   riders:   [{ id, lat, lng }] with locations, any order
//   captains: [{ id, capacity, lat, lng, isHead }] eligible for this shift
// Returns { groups: [{ captain, riders }], overflow: [riders without a seat] }.
function assignToVans(riders, captains, campus) {
  // Use as few vans as needed. Plain captains before the head, so the head stays free
  // to manage the day; then the bigger van first.
  const pool = [...captains].sort((a, b) => a.isHead - b.isHead || b.capacity - a.capacity || a.id - b.id);
  const chosen = [];
  let seats = 0;
  for (const c of pool) {
    if (seats >= riders.length) break;
    chosen.push(c);
    seats += c.capacity;
  }

  // Not enough seats: the students who registered first keep theirs. Simple and predictable.
  const byId = [...riders].sort((a, b) => a.id - b.id);
  const seated = byId.slice(0, seats);
  const overflow = byId.slice(seats);
  if (!seated.length) return { groups: [], overflow };

  // Sweep: sort by compass angle around campus, starting just after the widest empty
  // gap, so a cluster of neighbours is never cut in half at the 0°/360° line.
  const withAngle = seated.map((r) => ({ r, a: geo.angleFrom(campus, r) })).sort((x, y) => x.a - y.a);
  let start = 0;
  let widest = -1;
  for (let i = 0; i < withAngle.length; i++) {
    const next = withAngle[(i + 1) % withAngle.length].a + (i + 1 === withAngle.length ? 2 * Math.PI : 0);
    if (next - withAngle[i].a > widest) {
      widest = next - withAngle[i].a;
      start = (i + 1) % withAngle.length;
    }
  }
  const swept = [...withAngle.slice(start), ...withAngle.slice(0, start)].map((x) => x.r);

  // Even group sizes, never over a van's capacity.
  const sizes = chosen.map(() => 0);
  for (let n = 0; n < swept.length; ) {
    for (let v = 0; v < chosen.length && n < swept.length; v++) {
      if (sizes[v] < chosen[v].capacity) {
        sizes[v]++;
        n++;
      }
    }
  }
  sizes.sort((a, b) => b - a);
  const chunks = [];
  let at = 0;
  for (const size of sizes) {
    if (size) chunks.push(swept.slice(at, (at += size)));
  }

  // Give each group to the free captain who lives nearest to it (and has room).
  const centre = (g) => ({
    lat: g.reduce((s, r) => s + r.lat, 0) / g.length,
    lng: g.reduce((s, r) => s + r.lng, 0) / g.length,
  });
  const free = [...chosen];
  const groups = chunks.map((g) => {
    const c = centre(g);
    let best = -1;
    for (let i = 0; i < free.length; i++) {
      if (free[i].capacity < g.length) continue;
      const di = free[i].lat == null ? Infinity : geo.distanceKm(free[i], c);
      const db = best < 0 || free[best].lat == null ? Infinity : geo.distanceKm(free[best], c);
      if (best < 0 || di < db) best = i;
    }
    return { captain: free.splice(best, 1)[0], riders: g };
  });
  return { groups, overflow };
}

module.exports = { orderStops, computeTimes, bestInsertion, assignToVans };
