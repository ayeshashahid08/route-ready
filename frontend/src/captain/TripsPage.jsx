import { useState } from "react";
import { Badge, Banner, Button, Dialog, EmptyState, IconButton, LoadError, PageHeader, Skeleton, useLoad } from "../ui";
import { getTrips, setStopStatus, setTripStatus } from "../api/captain";
import { callLink, navigateLink, whatsappLink } from "../ui/links";
import { addDays, formatDayLong, todayISO } from "../ui/dates";
import "./captain.css";
import friendlyError from "../ui/errors";

/*
  Captain trip list (onboarding 10.5): GET /api/me/trips?date=, then
  PATCH /api/trip-stops/:stopId { status: picked_up | no_show | pending (undo) }
  PATCH /api/trips/:tripId     { status: in_progress | completed }
*/

const TRIP_STATE = {
  planned: { tone: "neutral", label: "Not started" },
  in_progress: { tone: "info", label: "In progress" },
  completed: { tone: "success", label: "Completed" },
};

export default function TripsPage() {
  const today = todayISO();
  const [date, setDate] = useState(today);
  const trips = useLoad(() => getTrips(date), [date]);

  return (
    <div className="captain-page">
      <PageHeader title="My trips" subtitle={formatDayLong(date)} />

      <div className="day-picker" role="group" aria-label="Choose a day">
        <button type="button" className={`day-chip${date === today ? " is-on" : ""}`} onClick={() => setDate(today)}>
          Today
        </button>
        <button
          type="button"
          className={`day-chip${date === addDays(today, 1) ? " is-on" : ""}`}
          onClick={() => setDate(addDays(today, 1))}
        >
          Tomorrow
        </button>
        <label className="day-other">
          <span className="sr-only">Another day</span>
          <input type="date" className="field-control" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
      </div>

      {trips.error ? (
        <LoadError message={trips.error} onRetry={trips.reload} />
      ) : !trips.data ? (
        <Skeleton lines={3} height={110} />
      ) : trips.data.length === 0 ? (
        <EmptyState title="No trips for this day">Trips appear here once the head publishes the plan for the day.</EmptyState>
      ) : (
        <div className="trip-stack">
          {trips.data.map((t) => (
            <Trip key={t.tripId} trip={t} onChange={trips.setData} />
          ))}
        </div>
      )}
    </div>
  );
}

function Trip({ trip, onChange }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null); // tripId or stopId being saved
  const [confirmEnd, setConfirmEnd] = useState(false);
  const pickup = trip.direction === "pickup";
  const st = TRIP_STATE[trip.status] || TRIP_STATE.planned;
  const doneCount = trip.stops.filter((s) => s.status !== "pending").length;
  const pending = trip.stops.length - doneCount;
  const locked = trip.status === "completed";

  const patchTrip = (fn) => onChange((list) => list.map((t) => (t.tripId === trip.tripId ? fn(t) : t)));
  const errText = (err) => (friendlyError(err));

  async function changeTrip(status) {
    setError("");
    setBusy("trip");
    try {
      const res = await setTripStatus(trip.tripId, status);
      patchTrip((t) => ({ ...t, status: res.status }));
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(null);
      setConfirmEnd(false);
    }
  }

  // The stop changes colour straight away; if the server says no, it changes back.
  async function changeStop(stop, status) {
    setError("");
    const before = stop.status;
    const apply = (value) =>
      patchTrip((t) => ({ ...t, stops: t.stops.map((s) => (s.stopId === stop.stopId ? { ...s, status: value } : s)) }));
    apply(status);
    setBusy(stop.stopId);
    try {
      await setStopStatus(stop.stopId, status);
    } catch (err) {
      apply(before);
      setError(errText(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="ctrip card" aria-label={`Shift ${trip.shiftCode} trip`}>
      <header className="ctrip-head">
        <div className="ctrip-title">
          <h2 className="text-h2">
            Shift {trip.shiftCode} · {pickup ? "Pickup" : "Drop-off"}
          </h2>
          <Badge tone={st.tone}>{st.label}</Badge>
        </div>
        <p className="ctrip-meta">
          <span>Van {trip.van.plate}</span>
          <span>{pickup ? `Start ${trip.startTime}` : `Leave campus ${trip.startTime}`}</span>
          <span>{pickup ? `Arrive at campus ${trip.campusTime}` : `Campus ${trip.campusTime}`}</span>
        </p>
        <div className="ctrip-progress" aria-label={`${doneCount} of ${trip.stops.length} stops done`}>
          <span className="ctrip-bar">
            <span style={{ width: `${trip.stops.length ? (doneCount / trip.stops.length) * 100 : 0}%` }} />
          </span>
          <span className="text-caption text-muted">
            {doneCount} of {trip.stops.length} stops done
          </span>
        </div>
        {trip.status === "planned" && (
          <Button size="l" fullWidth onClick={() => changeTrip("in_progress")} loading={busy === "trip"}>
            Start trip
          </Button>
        )}
        {trip.status === "in_progress" && (
          <Button
            size="l"
            fullWidth
            variant="secondary"
            onClick={() => (pending > 0 ? setConfirmEnd(true) : changeTrip("completed"))}
            loading={busy === "trip"}
          >
            Complete trip
          </Button>
        )}
      </header>

      {error && <Banner tone="danger">{error}</Banner>}

      <ol className="cstops">
        {trip.stops.map((s) => (
          <Stop key={s.stopId} stop={s} pickup={pickup} locked={locked} busy={busy === s.stopId} onSet={(v) => changeStop(s, v)} />
        ))}
      </ol>

      <Dialog
        open={confirmEnd}
        title="Complete this trip?"
        onClose={() => setConfirmEnd(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmEnd(false)}>
              Go back
            </Button>
            <Button onClick={() => changeTrip("completed")} loading={busy === "trip"}>
              Complete trip
            </Button>
          </>
        }
      >
        <p>
          {pending} {pending === 1 ? "stop is" : "stops are"} still not marked. Mark each one as{" "}
          {pickup ? "picked up" : "dropped off"} or no-show first, if you can.
        </p>
      </Dialog>
    </section>
  );
}

function Stop({ stop, pickup, locked, busy, onSet }) {
  const s = stop.student;
  const doneLabel = pickup ? "Picked up" : "Dropped off";

  return (
    <li className={`cstop is-${stop.status}`}>
      <div className="cstop-row">
        <span className="cstop-order" aria-hidden="true">
          {stop.status === "picked_up" ? "✓" : stop.status === "no_show" ? "✕" : stop.order}
        </span>
        <div className="cstop-main">
          <p className="cstop-name">
            <span className="sr-only">Stop {stop.order}: </span>
            {s.fullName}
          </p>
          <p className="cstop-time">
            {pickup ? "Pickup" : "Drop-off"} {stop.plannedTime}
          </p>
          <p className={`cstop-note${s.addressNote ? "" : " is-empty"}`}>{s.addressNote || "No directions given"}</p>
        </div>
        <div className="icon-row">
          <IconButton icon="call" label={`Call ${s.fullName}`} href={callLink(s.phone)} />
          <IconButton icon="whatsapp" label={`WhatsApp ${s.fullName}`} href={whatsappLink(s.phone)} />
          <IconButton icon="navigate" label={`Navigate to ${s.fullName}`} href={navigateLink(s.lat, s.lng)} />
        </div>
      </div>

      <div className="cstop-actions">
        {stop.status === "pending" && locked ? (
          <span className="cstop-status text-muted">Not marked</span>
        ) : stop.status === "pending" ? (
          <>
            <Button onClick={() => onSet("picked_up")} disabled={locked || busy}>
              {doneLabel}
            </Button>
            <Button variant="secondary" className="btn-noshow" onClick={() => onSet("no_show")} disabled={locked || busy}>
              No-show
            </Button>
          </>
        ) : (
          <>
            <span className="cstop-status">{stop.status === "picked_up" ? doneLabel : "Marked as no-show"}</span>
            {!locked && (
              <Button variant="ghost" onClick={() => onSet("pending")} disabled={busy}>
                Undo
              </Button>
            )}
          </>
        )}
      </div>
    </li>
  );
}
