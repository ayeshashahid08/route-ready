import { useEffect, useMemo, useState } from "react";
import { Badge, Banner, Button, Dialog, EmptyState, LoadError, PageHeader, Skeleton, useLoad } from "../ui";
import { getShifts } from "../api/student";
import { generatePlan, getEligibleCaptains, getPlan, getPlans, moveStudent, publishPlan, swapCaptain } from "../api/head";
import { formatDayLong, isWeekend, nextWeekday, todayISO, weekdayOf } from "../ui/dates";
import "./plan.css";
import friendlyError from "../ui/errors";

const REASON = {
  no_location: "No home location set",
  not_enough_seats: "Not enough seats in the vans",
};

const shiftWhen = (s) => (s.direction === "pickup" ? `Pickup · arrive ${s.campusTime}` : `Dropoff · leave ${s.campusTime}`);

const initials = (name) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

const stamp = (iso) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function PlanPage() {
  const [date, setDate] = useState(() => nextWeekday(todayISO()));
  const [shiftCode, setShiftCode] = useState("A");

  const shifts = useLoad(getShifts, []);
  const summaries = useLoad(() => getPlans(date), [date]);

  // Shifts that run on the chosen weekday (D only on Tuesday and Thursday)
  const dayShifts = useMemo(
    () => (shifts.data || []).filter((s) => s.weekdays.includes(weekdayOf(date))),
    [shifts.data, date]
  );
  const shift = dayShifts.find((s) => s.shiftCode === shiftCode) || dayShifts[0];
  const summary = (summaries.data || []).find((p) => p.shiftCode === shift?.shiftCode);

  return (
    <div className="plan-page">
      <PageHeader
        title="Daily plan"
        subtitle="Pick a day and a shift, generate the plan, adjust it if needed, then publish it to students and captains."
      />

      <section className="plan-controls card" aria-label="Choose a day and shift">
        <label className="plan-date">
          <span className="text-label">Day</span>
          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="field-control"
          />
          <span className="plan-date-long">{formatDayLong(date)}</span>
        </label>

        <div className="plan-shifts" role="radiogroup" aria-label="Shift">
          {isWeekend(date) ? (
            <p className="text-body-small text-muted">The van service doesn’t run at weekends. Pick a weekday.</p>
          ) : shifts.loading && !shifts.data ? (
            <Skeleton lines={1} height={64} />
          ) : (
            dayShifts.map((s) => {
              const p = (summaries.data || []).find((x) => x.shiftCode === s.shiftCode);
              const selected = s.shiftCode === shift?.shiftCode;
              return (
                <button
                  key={s.shiftCode}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`shift-chip${selected ? " is-selected" : ""}`}
                  onClick={() => setShiftCode(s.shiftCode)}
                >
                  <span className="shift-code">{s.shiftCode}</span>
                  <span className="shift-meta">
                    <span className="shift-when">{shiftWhen(s)}</span>
                    <span className={`shift-state state-${p ? p.status : "none"}`}>
                      {p ? (p.status === "published" ? "Published" : "Draft") : "No plan"}
                      {p ? ` · ${p.riderCount} riders` : ""}
                      {p?.unplacedCount ? ` · ${p.unplacedCount} unplaced` : ""}
                    </span>
                  </span>
                </button>
              );
            })
          )}
        </div>
      </section>

      {shifts.error && <LoadError message={shifts.error} onRetry={shifts.reload} />}
      {summaries.error && <LoadError message={summaries.error} onRetry={summaries.reload} />}

      {!isWeekend(date) && shift && summaries.data && (
        <PlanView
          key={`${date}|${shift.shiftCode}`}
          date={date}
          shift={shift}
          planId={summary?.planId ?? null}
          onChanged={summaries.reload}
        />
      )}
      {!isWeekend(date) && !summaries.data && !summaries.error && <Skeleton lines={2} height={180} />}
    </div>
  );
}

function PlanView({ date, shift, planId, onChanged }) {
  const [created, setCreated] = useState(null); // a plan generated on this screen
  const plan = useLoad(() => (planId ? getPlan(planId) : Promise.resolve(created)), [planId]);
  const [captains, setCaptains] = useState([]);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState(null); // "rebuild" | "publish" | null

  const p = plan.data;
  const isDraft = p?.status === "draft";

  // The swap-captain dropdown needs the captains who can drive this shift
  useEffect(() => {
    if (!isDraft) return;
    let live = true;
    getEligibleCaptains(date, shift.shiftCode)
      .then((list) => live && setCaptains(list))
      .catch(() => live && setCaptains([]));
    return () => {
      live = false;
    };
  }, [isDraft, date, shift.shiftCode]);

  async function act(fn, successText) {
    setBusy(true);
    setActionError("");
    setNotice("");
    try {
      const updated = await fn();
      plan.setData(updated);
      setCreated(updated);
      if (successText) setNotice(successText);
      onChanged();
    } catch (err) {
      setActionError(friendlyError(err));
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  const generate = () => act(() => generatePlan(date, shift.shiftCode), p ? "Draft rebuilt." : "Draft plan generated.");
  const publish = () =>
    act(() => publishPlan(p.planId), "Plan published. Students and captains have been sent an inbox message.");
  const move = (studentId, toTripId, name, plate) =>
    act(() => moveStudent(p.planId, studentId, toTripId), `${name} moved to ${plate}.`);
  const swap = (tripId, captainId) => {
    const c = captains.find((x) => x.id === captainId);
    return act(() => swapCaptain(p.planId, tripId, captainId), `${c?.fullName ?? "Captain"} now drives this van.`);
  };

  if (plan.loading && !p) return <Skeleton lines={2} height={180} />;
  if (plan.error) return <LoadError message={plan.error} onRetry={plan.reload} />;

  if (!p) {
    return (
      <>
        {actionError && <Banner tone="danger" title="Couldn’t generate the plan">{actionError}</Banner>}
        <EmptyState
          title={`No plan for shift ${shift.shiftCode} yet`}
          action={
            <Button onClick={generate} loading={busy}>
              Generate plan
            </Button>
          }
        >
          {shiftWhen(shift)} on {formatDayLong(date)}. Generating builds a draft from students’ schedules and ride changes.
          Nothing is sent until you publish.
        </EmptyState>
      </>
    );
  }

  const riders = p.trips.reduce((n, t) => n + t.stops.length, 0);

  return (
    <section className="plan" aria-label={`Plan for shift ${p.shiftCode}`}>
      <div className="plan-bar card">
        <div className="plan-bar-info">
          <div className="plan-bar-title">
            <h2 className="text-h2">
              Shift {p.shiftCode} · {p.direction === "pickup" ? "Pickup" : "Dropoff"}
            </h2>
            {isDraft ? <Badge tone="info">Draft</Badge> : <Badge tone="success">Published</Badge>}
          </div>
          <p className="text-body-small text-muted">
            {p.direction === "pickup" ? `Arrive at campus ${p.campusTime}` : `Leave campus ${p.campusTime}`} ·{" "}
            {p.trips.length} {p.trips.length === 1 ? "van" : "vans"} · {riders} {riders === 1 ? "rider" : "riders"}
            {p.unplaced.length > 0 && ` · ${p.unplaced.length} unplaced`}
          </p>
          <p className="text-caption text-muted">
            {isDraft ? `Generated ${stamp(p.generatedAt)}` : `Published ${stamp(p.publishedAt)} · read-only`}
          </p>
        </div>
        {isDraft && (
          <div className="plan-bar-actions">
            <Button variant="secondary" onClick={() => setConfirm("rebuild")} disabled={busy}>
              Rebuild draft
            </Button>
            <Button onClick={() => setConfirm("publish")} disabled={busy}>
              Publish plan
            </Button>
          </div>
        )}
      </div>

      {actionError && (
        <Banner tone="danger" title="That didn’t work">
          {actionError}
        </Banner>
      )}
      {notice && !actionError && <Banner tone="success">{notice}</Banner>}

      {p.unplaced.length > 0 && (
        <Banner
          tone="warning"
          title={`${p.unplaced.length} ${p.unplaced.length === 1 ? "student couldn’t" : "students couldn’t"} be placed`}
        >
          <ul className="unplaced-list">
            {p.unplaced.map((u) => (
              <li key={u.student.id}>
                <span className="unplaced-name">{u.student.fullName}</span>
                <span className="unplaced-reason">{REASON[u.reason] || u.reason}</span>
                {isDraft && (
                  <MoveSelect
                    label={`Place ${u.student.fullName} in a van`}
                    placeholder="Place in a van…"
                    trips={p.trips}
                    disabled={busy}
                    onMove={(tripId, plate) => move(u.student.id, tripId, u.student.fullName, plate)}
                  />
                )}
              </li>
            ))}
          </ul>
        </Banner>
      )}

      <div className="trips">
        {p.trips.map((t) => (
          <TripColumn
            key={t.tripId}
            trip={t}
            plan={p}
            isDraft={isDraft}
            busy={busy}
            captains={captains}
            onMove={move}
            onSwap={swap}
          />
        ))}
      </div>

      <Dialog
        open={confirm === "publish"}
        title="Publish this plan?"
        onClose={() => setConfirm(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)}>
              Not yet
            </Button>
            <Button onClick={publish} loading={busy}>
              Publish plan
            </Button>
          </>
        }
      >
        <p>
          Students and captains on this shift get an inbox message with their van and time. After publishing, the plan
          can’t be changed.
        </p>
        {p.unplaced.length > 0 && (
          <Banner tone="warning">
            {p.unplaced.length} {p.unplaced.length === 1 ? "student is" : "students are"} still unplaced and won’t get a
            ride.
          </Banner>
        )}
      </Dialog>

      <Dialog
        open={confirm === "rebuild"}
        title="Rebuild the draft?"
        onClose={() => setConfirm(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)}>
              Keep my changes
            </Button>
            <Button variant="danger" onClick={generate} loading={busy}>
              Rebuild draft
            </Button>
          </>
        }
      >
        <p>This builds the plan again from the latest schedules and ride changes. Any students you moved or captains you swapped will be lost.</p>
      </Dialog>
    </section>
  );
}

function TripColumn({ trip, plan, isDraft, busy, captains, onMove, onSwap }) {
  const used = trip.stops.length;
  const cap = trip.van.capacity;
  const others = plan.trips.filter((t) => t.tripId !== trip.tripId);

  return (
    <article className="trip card" aria-label={`Van ${trip.van.plate}`}>
      <header className="trip-head">
        <div>
          <p className="trip-plate">{trip.van.plate}</p>
          <p className="text-caption text-muted">
            {plan.direction === "pickup" ? "Leaves" : "Leaves campus"} {trip.startTime}
          </p>
        </div>
        <div className="trip-seats" aria-label={`${used} of ${cap} seats used`}>
          <span>
            {used} / {cap} seats
          </span>
          <span className="seat-bar">
            <span style={{ width: `${Math.min(100, (used / cap) * 100)}%` }} className={used >= cap ? "is-full" : ""} />
          </span>
        </div>
      </header>

      <div className="trip-captain">
        <span className="captain-avatar" aria-hidden="true">
          {initials(trip.captain.fullName)}
        </span>
        <div className="captain-info">
          <span className="text-caption text-muted">Captain</span>
          {isDraft && captains.length > 0 ? (
            <select
              className="inline-select"
              value={trip.captain.id}
              disabled={busy}
              onChange={(e) => onSwap(trip.tripId, Number(e.target.value))}
              aria-label={`Captain for ${trip.van.plate}`}
            >
              {!captains.some((c) => c.id === trip.captain.id) && (
                <option value={trip.captain.id}>{trip.captain.fullName}</option>
              )}
              {captains.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} ({c.plate})
                </option>
              ))}
            </select>
          ) : (
            <span className="captain-name">{trip.captain.fullName}</span>
          )}
        </div>
      </div>

      {trip.stops.length === 0 ? (
        <p className="trip-empty">No students in this van.</p>
      ) : (
        <ol className="stops">
          {trip.stops.map((s) => (
            <li key={s.stopId} className="stop">
              <span className="stop-order">{s.order}</span>
              <div className="stop-main">
                <span className="stop-name">{s.student.fullName}</span>
                <span className="text-caption text-muted">
                  {plan.direction === "pickup" ? "Pickup" : "Drop-off"} {s.plannedTime}
                </span>
              </div>
              {isDraft ? (
                others.length > 0 && (
                  <MoveSelect
                    label={`Move ${s.student.fullName} to another van`}
                    placeholder="Move…"
                    trips={others}
                    disabled={busy}
                    compact
                    onMove={(tripId, plate) => onMove(s.student.id, tripId, s.student.fullName, plate)}
                  />
                )
              ) : (
                <StopStatus status={s.status} />
              )}
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}

function StopStatus({ status }) {
  if (status === "picked_up") return <Badge tone="success">Picked up</Badge>;
  if (status === "no_show") return <Badge tone="danger">No-show</Badge>;
  return <Badge>Pending</Badge>;
}

/* A dropdown of vans; full vans are listed but can't be chosen (the contract needs a free seat). */
function MoveSelect({ trips, onMove, disabled, label, placeholder, compact }) {
  return (
    <select
      className={`inline-select${compact ? " is-compact" : ""}`}
      value=""
      disabled={disabled}
      aria-label={label}
      onChange={(e) => {
        const t = trips.find((x) => x.tripId === Number(e.target.value));
        if (t) onMove(t.tripId, t.van.plate);
      }}
    >
      <option value="" disabled>
        {placeholder}
      </option>
      {trips.map((t) => {
        const full = t.stops.length >= t.van.capacity;
        return (
          <option key={t.tripId} value={t.tripId} disabled={full}>
            {t.van.plate} · {full ? "full" : `${t.van.capacity - t.stops.length} free`}
          </option>
        );
      })}
    </select>
  );
}
