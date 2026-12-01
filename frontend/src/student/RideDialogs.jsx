import { useState } from "react";
import { Banner, Button, Dialog, SelectField, TextField } from "../ui";
import { createRideException } from "../api/student";
import { addDays, formatDay, formatDayLong, isWeekend, weekdayOf } from "../ui/dates";
import friendlyError from "../ui/errors";

/*
  Ride change form (onboarding 10.4): POST /api/me/ride-exceptions.
  - cancel:        no newShiftCode
  - change_shift:  newShiftCode with the same direction, running that weekday
  - add:           an extra ride, newShiftCode with the same direction
  A new request for the same date and direction replaces the old one.
*/

const shiftLabel = (s) => `${s.shiftCode} · ${s.direction === "pickup" ? `arrive ${s.campusTime}` : `leave ${s.campusTime}`}`;
const runsOn = (shifts, direction, date) =>
  shifts.filter((s) => s.direction === direction && s.weekdays.includes(weekdayOf(date)));
const errText = (err) => (friendlyError(err));

export function ChangeRideDialog({ ride, shifts, onClose, onDone }) {
  return (
    <Dialog open={Boolean(ride)} title={ride ? "Change this ride" : ""} onClose={onClose}>
      {ride && <ChangeRideForm key={`${ride.date}|${ride.direction}`} ride={ride} shifts={shifts} onClose={onClose} onDone={onDone} />}
    </Dialog>
  );
}

function ChangeRideForm({ ride, shifts, onClose, onDone }) {
  const cancelled = ride.state === "cancelled";
  const options = runsOn(shifts, ride.direction, ride.date).filter((s) => cancelled || s.shiftCode !== ride.shiftCode);
  const [action, setAction] = useState(cancelled ? "change_shift" : "cancel");
  const [shiftCode, setShiftCode] = useState(cancelled ? ride.shiftCode : options[0]?.shiftCode || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const dir = ride.direction === "pickup" ? "pickup" : "drop-off";

  async function submit() {
    setError("");
    setSaving(true);
    try {
      await createRideException({
        rideDate: ride.date,
        direction: ride.direction,
        exceptionType: action,
        newShiftCode: action === "cancel" ? undefined : shiftCode,
      });
      onDone(
        action === "cancel"
          ? `Your ${dir} on ${formatDay(ride.date)} is cancelled.`
          : `Your ${dir} on ${formatDay(ride.date)} is now shift ${shiftCode}.`
      );
    } catch (err) {
      setError(errText(err));
      setSaving(false);
    }
  }

  return (
    <>
      <p className="text-body-small text-muted">
        {ride.direction === "pickup" ? "Pickup" : "Drop-off"} on {formatDayLong(ride.date)}, shift {ride.shiftCode}.
        {ride.state === "assigned" && " The plan for this day is already published, so the head will re-plan your van."}
      </p>

      {!cancelled && (
        <fieldset className="choice-group">
          <legend className="sr-only">What do you want to do?</legend>
          <label className={`choice${action === "cancel" ? " is-on" : ""}`}>
            <input type="radio" name="action" checked={action === "cancel"} onChange={() => setAction("cancel")} />
            <span>
              <strong>Cancel this ride</strong>
              <span className="text-body-small text-muted">You won’t be picked up or dropped off that day.</span>
            </span>
          </label>
          <label className={`choice${action === "change_shift" ? " is-on" : ""}${options.length ? "" : " is-disabled"}`}>
            <input
              type="radio"
              name="action"
              checked={action === "change_shift"}
              disabled={!options.length}
              onChange={() => setAction("change_shift")}
            />
            <span>
              <strong>Change to another shift</strong>
              <span className="text-body-small text-muted">
                {options.length ? "Same day, a different time." : "No other shift runs that day."}
              </span>
            </span>
          </label>
        </fieldset>
      )}

      {action === "change_shift" && (
        <SelectField
          label={cancelled ? "Ride on shift" : "New shift"}
          value={shiftCode}
          onChange={(e) => setShiftCode(e.target.value)}
          options={options.map((s) => ({ value: s.shiftCode, label: shiftLabel(s) }))}
        />
      )}

      {error && <Banner tone="danger">{error}</Banner>}
      <div className="dialog-actions">
        <Button variant="secondary" onClick={onClose}>
          Keep it as it is
        </Button>
        <Button variant={action === "cancel" ? "danger" : "primary"} onClick={submit} loading={saving}>
          {action === "cancel" ? "Cancel ride" : cancelled ? "Book ride" : "Change shift"}
        </Button>
      </div>
    </>
  );
}

export function AddRideDialog({ open, shifts, rides, from, to, onClose, onDone }) {
  return (
    <Dialog open={open} title="Add an extra ride" onClose={onClose}>
      {open && <AddRideForm shifts={shifts} rides={rides} from={from} to={to} onClose={onClose} onDone={onDone} />}
    </Dialog>
  );
}

function AddRideForm({ shifts, rides, from, to, onClose, onDone }) {
  const [date, setDate] = useState(() => {
    let d = from;
    while (isWeekend(d)) d = addDays(d, 1);
    return d;
  });
  const [direction, setDirection] = useState("pickup");
  const options = isWeekend(date) ? [] : runsOn(shifts, direction, date);
  const [shiftCode, setShiftCode] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const chosen = options.some((s) => s.shiftCode === shiftCode) ? shiftCode : options[0]?.shiftCode || "";
  const existing = rides.find((r) => r.date === date && r.direction === direction && r.state !== "cancelled");

  async function submit() {
    setError("");
    if (isWeekend(date)) return setError("The van service doesn’t run at weekends. Pick a weekday.");
    if (existing) {
      return setError(
        `You already have a ${direction === "pickup" ? "pickup" : "drop-off"} that day. Use “Cancel or change shift” on that ride instead.`
      );
    }
    setSaving(true);
    try {
      await createRideException({ rideDate: date, direction, exceptionType: "add", newShiftCode: chosen });
      onDone(`Extra ${direction === "pickup" ? "pickup" : "drop-off"} added for ${formatDay(date)}, shift ${chosen}.`);
    } catch (err) {
      setError(errText(err));
      setSaving(false);
    }
  }

  return (
    <>
      <p className="text-body-small text-muted">For a day that isn’t in your weekly schedule, or a one-off extra trip.</p>
      <TextField
        label="Day"
        type="date"
        min={from}
        max={to}
        value={date}
        onChange={(e) => e.target.value && setDate(e.target.value)}
        help={isWeekend(date) ? undefined : formatDayLong(date)}
        error={isWeekend(date) ? "The van service doesn’t run at weekends." : undefined}
      />
      <fieldset className="choice-group choice-row">
        <legend className="field-label">Direction</legend>
        {[
          ["pickup", "Pickup to campus"],
          ["dropoff", "Drop-off from campus"],
        ].map(([v, l]) => (
          <label key={v} className={`choice choice-compact${direction === v ? " is-on" : ""}`}>
            <input type="radio" name="direction" checked={direction === v} onChange={() => setDirection(v)} />
            <span>
              <strong>{l}</strong>
            </span>
          </label>
        ))}
      </fieldset>
      {options.length > 0 && (
        <SelectField
          label="Shift"
          value={chosen}
          onChange={(e) => setShiftCode(e.target.value)}
          options={options.map((s) => ({ value: s.shiftCode, label: shiftLabel(s) }))}
        />
      )}
      {error && <Banner tone="danger">{error}</Banner>}
      <div className="dialog-actions">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={submit} loading={saving} disabled={!chosen}>
          Add ride
        </Button>
      </div>
    </>
  );
}
