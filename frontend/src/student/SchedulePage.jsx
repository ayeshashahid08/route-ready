import { useState } from "react";
import { Banner, Button, LoadError, PageHeader, Skeleton, useLoad } from "../ui";
import { getSchedule, getShifts, saveSchedule } from "../api/student";
import { WEEKDAY_NAMES } from "../ui/dates";
import "./student.css";
import friendlyError from "../ui/errors";

/*
  Weekly schedule editor (onboarding 10.2): GET and PUT /api/me/schedule.
  Mon to Fri, one pickup and one drop-off choice per day. Only valid shifts are
  offered (pickup A, B, C, D; drop-off Y, Z; D only on Tuesday and Thursday, read
  from GET /api/shifts). A day with neither is left out, meaning no rides that day.
*/

const NONE = "";

export default function SchedulePage() {
  const shifts = useLoad(getShifts, []);
  const schedule = useLoad(getSchedule, []);

  if (shifts.error || schedule.error) {
    return (
      <div className="student-page">
        <PageHeader title="Weekly schedule" />
        <LoadError message={shifts.error || schedule.error} onRetry={() => (shifts.error ? shifts.reload() : schedule.reload())} />
      </div>
    );
  }
  if (!shifts.data || !schedule.data) {
    return (
      <div className="student-page">
        <PageHeader title="Weekly schedule" />
        <Skeleton lines={5} height={64} />
      </div>
    );
  }
  return <ScheduleEditor shifts={shifts.data} initial={schedule.data} onSaved={schedule.setData} />;
}

function ScheduleEditor({ shifts, initial, onSaved }) {
  const toRows = (days) =>
    [1, 2, 3, 4, 5].map((w) => {
      const d = days.find((x) => x.weekday === w);
      return { weekday: w, pickup: d?.pickupShiftCode || NONE, dropoff: d?.dropoffShiftCode || NONE };
    });

  const [rows, setRows] = useState(() => toRows(initial.days));
  const [saved, setSaved] = useState(() => toRows(initial.days));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const changed = JSON.stringify(rows) !== JSON.stringify(saved);
  const options = (direction, weekday) =>
    shifts.filter((s) => s.direction === direction && s.weekdays.includes(weekday));

  const set = (weekday, key, value) => {
    setNotice("");
    setRows((rs) => rs.map((r) => (r.weekday === weekday ? { ...r, [key]: value } : r)));
  };

  async function save() {
    setError("");
    setNotice("");
    // Only the days with rides are sent; each has at least one shift
    const days = rows
      .filter((r) => r.pickup || r.dropoff)
      .map((r) => ({ weekday: r.weekday, pickupShiftCode: r.pickup || null, dropoffShiftCode: r.dropoff || null }));
    setSaving(true);
    try {
      const res = await saveSchedule(days);
      onSaved(res);
      const fresh = toRows(res.days);
      setRows(fresh);
      setSaved(fresh);
      setNotice("Schedule saved. It applies to plans made from now on; days already published keep their rides.");
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setSaving(false);
    }
  }

  const rideDays = rows.filter((r) => r.pickup || r.dropoff).length;

  return (
    <div className="student-page">
      <PageHeader
        title="Weekly schedule"
        subtitle={`${initial.termName}. Choose when you need a ride each weekday. Leave both empty on days you don’t come to campus.`}
      />

      {notice && <Banner tone="success">{notice}</Banner>}
      {error && <Banner tone="danger" title="Couldn’t save your schedule">{error}</Banner>}

      <div className="schedule card">
        <div className="schedule-head" aria-hidden="true">
          <span>Day</span>
          <span>Pickup · arrive at campus by</span>
          <span>Drop-off · leave campus at</span>
        </div>
        {rows.map((r) => {
          const off = !r.pickup && !r.dropoff;
          return (
            <div key={r.weekday} className={`schedule-row${off ? " is-off" : ""}`}>
              <div className="schedule-day">
                <span>{WEEKDAY_NAMES[r.weekday - 1]}</span>
                {off && <span className="text-caption text-muted">No rides</span>}
              </div>
              <label className="schedule-cell">
                <span className="schedule-cell-label">Pickup · arrive by</span>
                <select
                  className="field-control"
                  value={r.pickup}
                  onChange={(e) => set(r.weekday, "pickup", e.target.value)}
                  aria-label={`${WEEKDAY_NAMES[r.weekday - 1]} pickup`}
                >
                  <option value={NONE}>No pickup</option>
                  {options("pickup", r.weekday).map((s) => (
                    <option key={s.shiftCode} value={s.shiftCode}>
                      {s.shiftCode} · {s.campusTime}
                    </option>
                  ))}
                </select>
              </label>
              <label className="schedule-cell">
                <span className="schedule-cell-label">Drop-off · leave at</span>
                <select
                  className="field-control"
                  value={r.dropoff}
                  onChange={(e) => set(r.weekday, "dropoff", e.target.value)}
                  aria-label={`${WEEKDAY_NAMES[r.weekday - 1]} drop-off`}
                >
                  <option value={NONE}>No drop-off</option>
                  {options("dropoff", r.weekday).map((s) => (
                    <option key={s.shiftCode} value={s.shiftCode}>
                      {s.shiftCode} · {s.campusTime}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          );
        })}
      </div>

      <div className="schedule-foot">
        <p className="text-body-small text-muted">
          {rideDays === 0 ? "You have no regular rides set." : `Rides on ${rideDays} ${rideDays === 1 ? "day" : "days"} a week.`}
          {" "}Shift D runs only on Tuesday and Thursday.
        </p>
        <div className="schedule-actions">
          {changed && (
            <Button variant="ghost" onClick={() => setRows(saved)} disabled={saving}>
              Undo changes
            </Button>
          )}
          <Button size="l" onClick={save} loading={saving} disabled={!changed}>
            Save schedule
          </Button>
        </div>
      </div>
    </div>
  );
}
