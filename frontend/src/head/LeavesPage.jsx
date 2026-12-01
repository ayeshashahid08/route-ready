import { useState } from "react";
import { Badge, Banner, Button, Dialog, EmptyState, LoadError, PageHeader, SelectField, Skeleton, TextField, useLoad } from "../ui";
import { createLeave, deleteLeave, getLeaves, getUsers } from "../api/admin";
import { getShifts } from "../api/student";
import { formatDay, formatDayLong, fromISO, isWeekend, todayISO } from "../ui/dates";
import friendlyError from "../ui/errors";
import "./admin.css";

/*
  Captain leaves (contract section 7). A captain on leave is left out of plans
  generated for that day (or that shift). Plans made before the leave are not
  changed: the page lists them so the head can generate the draft again or
  arrange cover for a published one.
*/

export default function LeavesPage() {
  const leaves = useLoad(() => getLeaves({ from: todayISO() }), []);
  const captains = useLoad(() => getUsers({ role: "captain", active: true }), []);
  const shifts = useLoad(getShifts, []);
  const [result, setResult] = useState(null); // { leave, affectedPlans } after adding
  const [removing, setRemoving] = useState(null);

  return (
    <div className="admin-page">
      <PageHeader title="Captain leaves" subtitle="Captains on leave aren’t given trips on that day, or on that one shift." />

      <LeaveForm
        captains={captains.data || []}
        shifts={shifts.data || []}
        onAdded={(res) => {
          setResult(res);
          leaves.reload();
        }}
      />

      {result && <AddedBanner result={result} onClose={() => setResult(null)} />}

      <h2 className="text-h2">Upcoming leaves</h2>
      {leaves.error && <LoadError message={leaves.error} onRetry={leaves.reload} />}
      {leaves.loading && !leaves.data ? (
        <Skeleton lines={2} height={64} />
      ) : leaves.data && !leaves.data.length ? (
        <EmptyState title="No upcoming leaves" />
      ) : leaves.data ? (
        <ul className="card admin-list">
          {leaves.data.map((l) => {
            const d = fromISO(l.date);
            return (
              <li key={l.leaveId} className="admin-row">
                <span className="leave-date" aria-hidden="true">
                  <strong>{d.getDate()}</strong>
                  <span>{d.toLocaleDateString("en-GB", { month: "short" })}</span>
                </span>
                <span className="admin-main">
                  <span className="admin-name">{l.captain.fullName}</span>
                  <span className="admin-meta">
                    {formatDayLong(l.date)} · {l.shiftCode ? `shift ${l.shiftCode} only` : "whole day"}
                    {l.reason ? ` · ${l.reason}` : ""}
                  </span>
                </span>
                <Button variant="ghost" onClick={() => setRemoving(l)} aria-label={`Remove leave of ${l.captain.fullName} on ${formatDay(l.date)}`}>
                  Remove
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {removing && (
        <RemoveDialog
          leave={removing}
          onClose={() => setRemoving(null)}
          onDone={() => {
            setRemoving(null);
            setResult(null);
            leaves.reload();
          }}
        />
      )}
    </div>
  );
}

function LeaveForm({ captains, shifts, onAdded }) {
  const empty = { captainId: "", date: "", shiftCode: "", reason: "" };
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  async function submit(e) {
    e.preventDefault();
    setFormError("");
    const v = {};
    if (!form.captainId) v.captainId = "Choose a captain.";
    if (!form.date) v.date = "Choose the day.";
    else if (form.date < todayISO()) v.date = "That day has passed.";
    else if (isWeekend(form.date)) v.date = "There are no trips at the weekend.";
    setErrors(v);
    if (Object.keys(v).length) return;

    setSaving(true);
    try {
      const res = await createLeave({
        captainId: Number(form.captainId),
        date: form.date,
        shiftCode: form.shiftCode || null,
        reason: form.reason.trim() || null,
      });
      setForm(empty);
      onAdded(res);
    } catch (err) {
      setFormError(friendlyError(err));
    }
    setSaving(false);
  }

  return (
    <form className="card leave-form" onSubmit={submit} noValidate aria-label="Add a leave">
      {formError && <Banner tone="danger">{formError}</Banner>}
      <SelectField
        label="Captain"
        placeholder="Choose a captain"
        value={form.captainId}
        options={captains.map((c) => ({ value: String(c.id), label: c.fullName }))}
        onChange={(e) => set("captainId", e.target.value)}
        error={errors.captainId}
      />
      <TextField label="Day" type="date" min={todayISO()} value={form.date} onChange={(e) => set("date", e.target.value)} error={errors.date} />
      <SelectField
        label="Shift"
        value={form.shiftCode}
        options={[
          { value: "", label: "Whole day" },
          ...shifts.map((s) => ({ value: s.shiftCode, label: `Shift ${s.shiftCode} only (${s.direction} ${s.campusTime})` })),
        ]}
        onChange={(e) => set("shiftCode", e.target.value)}
      />
      <div className="leave-reason">
        <TextField label="Reason (optional)" value={form.reason} maxLength={255} onChange={(e) => set("reason", e.target.value)} />
      </div>
      <Button type="submit" loading={saving}>Add leave</Button>
    </form>
  );
}

// After adding: say which existing plans still include this captain.
function AddedBanner({ result, onClose }) {
  const { leave, affectedPlans } = result;
  const when = `${formatDayLong(leave.date)}${leave.shiftCode ? `, shift ${leave.shiftCode}` : ""}`;
  const drafts = affectedPlans.filter((p) => p.status === "draft");
  const published = affectedPlans.filter((p) => p.status === "published");
  const close = (
    <button type="button" className="link-button" onClick={onClose}>
      Dismiss
    </button>
  );

  if (!affectedPlans.length) {
    return (
      <Banner tone="success" title="Leave added" action={close}>
        {leave.captain.fullName} won’t be given trips on {when}.
      </Banner>
    );
  }
  return (
    <Banner tone="warning" title={`Leave added, but ${leave.captain.fullName} is already in a plan`} action={close}>
      {drafts.length > 0 && (
        <p>
          Draft {drafts.length === 1 ? "plan" : "plans"} for shift {drafts.map((p) => p.shiftCode).join(", ")}: open Daily
          plan and generate {drafts.length === 1 ? "it" : "them"} again to give the trip to another captain.
        </p>
      )}
      {published.length > 0 && (
        <p>
          Published {published.length === 1 ? "plan" : "plans"} for shift {published.map((p) => p.shiftCode).join(", ")}{" "}
          <Badge tone="danger">still has this captain</Badge>. Arrange cover with another captain directly.
        </p>
      )}
    </Banner>
  );
}

function RemoveDialog({ leave, onClose, onDone }) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function confirm() {
    setSaving(true);
    try {
      await deleteLeave(leave.leaveId);
      onDone();
    } catch (err) {
      setError(friendlyError(err));
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      title="Remove this leave?"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Keep it</Button>
          <Button variant="danger" onClick={confirm} loading={saving}>Remove leave</Button>
        </>
      }
    >
      {error && <Banner tone="danger">{error}</Banner>}
      <p className="text-body">
        {leave.captain.fullName} can be given trips again on {formatDayLong(leave.date)}
        {leave.shiftCode ? ` (shift ${leave.shiftCode})` : ""}.
      </p>
    </Dialog>
  );
}
