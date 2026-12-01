import { useMemo, useState } from "react";
import { Badge, Banner, Button, EmptyState, LoadError, PageHeader, Skeleton, useLoad } from "../ui";
import { getRides, getShifts } from "../api/student";
import { callLink, whatsappLink } from "../ui/links";
import { addDays, formatDay, formatRelativeDay, isPast, todayISO } from "../ui/dates";
import { ChangeRideDialog, AddRideDialog } from "./RideDialogs";
import "./student.css";

/* Ride cards (onboarding 10.3): GET /api/me/rides for the next 14 days (the contract's maximum). */

const STATE = {
  scheduled: { tone: "neutral", label: "Scheduled" },
  assigned: { tone: "success", label: "Assigned" },
  unplaced: { tone: "warning", label: "Not placed" },
  cancelled: { tone: "danger", label: "Cancelled" },
};

export default function RidesPage() {
  const from = todayISO();
  const to = addDays(from, 13);
  const rides = useLoad(() => getRides(from, to), [from, to]);
  const shifts = useLoad(getShifts, []);
  const [changing, setChanging] = useState(null);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState("");

  const days = useMemo(() => {
    const byDate = {};
    for (const r of rides.data || []) (byDate[r.date] ||= []).push(r);
    return Object.entries(byDate)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, list]) => [date, list.sort((a, b) => (a.direction === b.direction ? 0 : a.direction === "pickup" ? -1 : 1))]);
  }, [rides.data]);

  const done = (text) => {
    setChanging(null);
    setAdding(false);
    setNotice(text);
    rides.reload();
  };

  return (
    <div className="student-page">
      <PageHeader
        title="My rides"
        subtitle={`${formatDay(from)} to ${formatDay(to)}. Your van and time appear once the head publishes the day’s plan.`}
        actions={
          <Button variant="secondary" onClick={() => setAdding(true)} disabled={!shifts.data}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            Add an extra ride
          </Button>
        }
      />

      {notice && (
        <Banner tone="success" action={<button type="button" className="link-button" onClick={() => setNotice("")}>Dismiss</button>}>
          {notice}
        </Banner>
      )}

      {rides.error ? (
        <LoadError message={rides.error} onRetry={rides.reload} />
      ) : !rides.data ? (
        <Skeleton lines={3} height={120} />
      ) : days.length === 0 ? (
        <EmptyState title="No rides in the next two weeks">
          Set your weekly schedule to get regular rides, or add an extra ride for a single day.
        </EmptyState>
      ) : (
        <div className="ride-days">
          {days.map(([date, list]) => (
            <section key={date} className="ride-day" aria-label={formatDay(date)}>
              <h2 className="ride-day-title">
                {formatRelativeDay(date)}
                {formatRelativeDay(date) !== formatDay(date) && <span>{formatDay(date)}</span>}
              </h2>
              <div className="ride-list">
                {list.map((r) => (
                  <RideCard key={`${r.date}|${r.direction}`} ride={r} onChange={() => setChanging(r)} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {shifts.data && (
        <>
          <ChangeRideDialog ride={changing} shifts={shifts.data} onClose={() => setChanging(null)} onDone={done} />
          <AddRideDialog
            open={adding}
            shifts={shifts.data}
            rides={rides.data || []}
            from={from}
            to={to}
            onClose={() => setAdding(false)}
            onDone={done}
          />
        </>
      )}
    </div>
  );
}

function RideCard({ ride, onChange }) {
  const s = STATE[ride.state] || STATE.scheduled;
  const a = ride.assignment;
  const pickup = ride.direction === "pickup";
  const ex = ride.exception;

  return (
    <article className={`ride card ride-${ride.state}`}>
      <div className="ride-top">
        <span className={`ride-dir ${pickup ? "is-pickup" : "is-dropoff"}`} aria-hidden="true">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {pickup ? <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" /> : <path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" />}
          </svg>
        </span>
        <div className="ride-what">
          <p className="ride-title">
            {pickup ? "Pickup" : "Drop-off"} · Shift {ride.shiftCode}
          </p>
          <p className="text-body-small text-muted">
            {pickup ? `Arrive at campus ${ride.campusTime}` : `Leave campus ${ride.campusTime}`}
          </p>
        </div>
        <Badge tone={s.tone}>{s.label}</Badge>
      </div>

      {ex && ex.type !== "cancel" && (
        <p className="ride-note">{ex.type === "add" ? "Extra ride you added" : `You changed this ride to shift ${ex.newShiftCode}`}</p>
      )}

      {ride.state === "assigned" && a && (
        <div className="ride-detail">
          <div className="ride-time">
            <span className="text-caption text-muted">{pickup ? "Pickup at" : "Drop-off around"}</span>
            <span className="ride-clock">{a.plannedTime}</span>
            <span className="text-caption text-muted">Stop {a.stopOrder}</span>
          </div>
          <div className="ride-captain">
            <p className="ride-captain-name">{a.captain.fullName}</p>
            <p className="text-body-small text-muted">Van {a.van.plate}</p>
            {a.stopStatus === "picked_up" && <Badge tone="success">{pickup ? "Picked up" : "Dropped off"}</Badge>}
            {a.stopStatus === "no_show" && <Badge tone="danger">Marked as no-show</Badge>}
          </div>
          <div className="ride-contact">
            <a className="contact-btn" href={callLink(a.captain.phone)} aria-label={`Call ${a.captain.fullName}`}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
              </svg>
              Call
            </a>
            <a
              className="contact-btn"
              href={whatsappLink(a.captain.phone)}
              target="_blank"
              rel="noreferrer"
              aria-label={`WhatsApp ${a.captain.fullName}`}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-5.4A8.5 8.5 0 1 1 21 12z" />
              </svg>
              WhatsApp
            </a>
          </div>
        </div>
      )}

      {ride.state === "scheduled" && <p className="ride-hint">Waiting for the head to publish this day’s plan.</p>}
      {ride.state === "unplaced" && (
        <p className="ride-hint">There was no seat for you in this plan. Contact the head of the van service.</p>
      )}
      {ride.state === "cancelled" && <p className="ride-hint">You cancelled this ride.</p>}

      {!isPast(ride.date) && (
        <div className="ride-foot">
          <button type="button" className="link-button" onClick={onChange}>
            {ride.state === "cancelled" ? "Book this ride again" : "Cancel or change shift"}
          </button>
        </div>
      )}
    </article>
  );
}
