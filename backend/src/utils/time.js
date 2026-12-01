// Date and time helpers. The contract uses "YYYY-MM-DD" dates, "HH:MM" times and
// weekdays 1=Mon ... 7=Sun. Dates are calendar days, so they are handled as plain text
// and only turned into numbers where arithmetic is needed.

const pad = (n) => String(n).padStart(2, '0');

// Today's date on the server's clock (run the server in the van service's timezone).
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const toUTC = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

// True only for real calendar dates in YYYY-MM-DD form ("2026-02-30" is false).
function isValidDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  return toUTC(iso).toISOString().slice(0, 10) === iso;
}

function addDays(iso, n) {
  const d = toUTC(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const daysBetween = (from, to) => Math.round((toUTC(to) - toUTC(from)) / 86400000);

// 1 = Monday ... 7 = Sunday
const weekdayOf = (iso) => ((toUTC(iso).getUTCDay() + 6) % 7) + 1;

// "08:00:00" or "08:00" -> 480
function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

// 480 -> "08:00". Wraps around midnight so a bad value never produces "25:10".
function fromMinutes(mins) {
  const m = ((Math.round(mins) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

// "08:00:00" -> "08:00"
const hhmm = (t) => (t ? t.slice(0, 5) : t);

// MySQL UTC text "2026-11-22 18:00:00" -> "2026-11-22T18:00:00Z"
const isoTimestamp = (s) => (s ? s.replace(' ', 'T') + 'Z' : null);

// "Mon 23 Nov", used in inbox messages.
function formatDay(iso) {
  return toUTC(iso).toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
  }).replace(',', '');
}

module.exports = {
  today, isValidDate, addDays, daysBetween, weekdayOf,
  toMinutes, fromMinutes, hhmm, isoTimestamp, formatDay,
};
