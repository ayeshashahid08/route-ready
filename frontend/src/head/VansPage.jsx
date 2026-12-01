import { useState } from "react";
import { Badge, Banner, Button, Dialog, EmptyState, LoadError, PageHeader, SelectField, Skeleton, TextField, useLoad } from "../ui";
import { createVan, getUsers, getVans, updateVan } from "../api/admin";
import friendlyError from "../ui/errors";
import "./admin.css";

/*
  Vans (contract section 7). Each captain drives their own van, so a captain
  without an active van is never planned. A van can be left without a captain.
*/

const OWNERSHIP = [
  { value: "captain_owned", label: "Captain’s own van" },
  { value: "head_provided", label: "Provided by the head" },
];
const ownershipLabel = (v) => OWNERSHIP.find((o) => o.value === v)?.label || v;

export default function VansPage() {
  const vans = useLoad(getVans, []);
  const captains = useLoad(() => getUsers({ role: "captain", active: true }), []);
  const [editing, setEditing] = useState(null); // van, or "new"
  const [notice, setNotice] = useState("");

  return (
    <div className="admin-page">
      <PageHeader
        title="Vans"
        subtitle="Every captain needs an active van of their own to be given trips."
        actions={<Button onClick={() => setEditing("new")}>Add van</Button>}
      />
      {notice && <Banner tone="success">{notice}</Banner>}
      {vans.error && <LoadError message={vans.error} onRetry={vans.reload} />}

      {vans.loading && !vans.data ? (
        <Skeleton lines={3} height={64} />
      ) : vans.data && !vans.data.length ? (
        <EmptyState title="No vans yet" action={<Button onClick={() => setEditing("new")}>Add the first van</Button>} />
      ) : vans.data ? (
        <ul className="card admin-list">
          {vans.data.map((v) => (
            <li key={v.vanId}>
              <button type="button" className={`admin-row${v.isActive ? "" : " is-inactive"}`} onClick={() => setEditing(v)}>
                <span className="admin-avatar" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 16V7a1 1 0 0 1 1-1h11l5 5v5h-2M3 16h2m4 0h6" />
                    <circle cx="7" cy="16.5" r="1.8" />
                    <circle cx="17" cy="16.5" r="1.8" />
                  </svg>
                </span>
                <span className="admin-main">
                  <span className="admin-name">{v.plate}</span>
                  <span className="admin-meta">
                    {v.capacity} seats · {ownershipLabel(v.ownership)}
                  </span>
                  <span className="admin-tags">
                    {v.captain ? <Badge tone="accent">{v.captain.fullName}</Badge> : <Badge tone="warning">No captain</Badge>}
                    {!v.isActive && <Badge tone="neutral">Not in use</Badge>}
                  </span>
                </span>
                <svg className="admin-chevron" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="m9 6 6 6-6 6" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {editing && (
        <VanDialog
          key={editing === "new" ? "new" : editing.vanId}
          van={editing === "new" ? null : editing}
          vans={vans.data || []}
          captains={captains.data || []}
          onClose={() => setEditing(null)}
          onSaved={(v, isNew) => {
            setEditing(null);
            setNotice(isNew ? `Van ${v.plate} was added.` : `Van ${v.plate} was updated.`);
            vans.reload();
            captains.reload();
          }}
        />
      )}
    </div>
  );
}

function VanDialog({ van, vans, captains, onClose, onSaved }) {
  const [form, setForm] = useState({
    plate: van?.plate || "",
    capacity: String(van?.capacity ?? 7),
    ownership: van?.ownership || "head_provided",
    captainId: van?.captain ? String(van.captain.id) : "",
    isActive: van ? van.isActive : true,
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  // A captain has at most one van: offer captains without one (and this van's own).
  const taken = new Set(vans.filter((v) => v.captain && v.vanId !== van?.vanId).map((v) => v.captain.id));
  const captainOptions = [
    { value: "", label: "No captain" },
    ...captains.filter((c) => !taken.has(c.id)).map((c) => ({ value: String(c.id), label: c.fullName })),
  ];

  async function submit(e) {
    e.preventDefault();
    setFormError("");
    const capacity = Number(form.capacity);
    const v = {};
    if (!van && form.plate.trim().length < 2) v.plate = "Enter the number plate.";
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 30) v.capacity = "Enter the number of student seats (1 to 30).";
    setErrors(v);
    if (Object.keys(v).length) return;

    const captainId = form.captainId ? Number(form.captainId) : null;
    setSaving(true);
    try {
      const saved = van
        ? await updateVan(van.vanId, { capacity, ownership: form.ownership, captainId, isActive: form.isActive })
        : await createVan({ plate: form.plate.trim(), capacity, ownership: form.ownership, captainId });
      onSaved(saved, !van);
    } catch (err) {
      setFormError(friendlyError(err));
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      title={van ? `Van ${van.plate}` : "Add a van"}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="van-form" loading={saving}>{van ? "Save changes" : "Add van"}</Button>
        </>
      }
    >
      <form id="van-form" className="admin-form" onSubmit={submit} noValidate>
        {formError && <Banner tone="danger">{formError}</Banner>}
        {!van && (
          <TextField label="Number plate" value={form.plate} onChange={(e) => set("plate", e.target.value.toUpperCase())} error={errors.plate} autoComplete="off" />
        )}
        <div className="admin-two">
          <TextField label="Student seats" type="number" inputMode="numeric" min="1" max="30" value={form.capacity} onChange={(e) => set("capacity", e.target.value)} error={errors.capacity} />
          <SelectField label="Owner" value={form.ownership} options={OWNERSHIP} onChange={(e) => set("ownership", e.target.value)} />
        </div>
        <SelectField
          label="Captain"
          value={form.captainId}
          options={captainOptions}
          onChange={(e) => set("captainId", e.target.value)}
          help="Only captains who don’t have a van yet are listed."
        />
        {van && (
          <label className="admin-check">
            <input type="checkbox" checked={form.isActive} onChange={(e) => set("isActive", e.target.checked)} />
            In use (a van that isn’t in use is left out of plans)
          </label>
        )}
      </form>
    </Dialog>
  );
}
