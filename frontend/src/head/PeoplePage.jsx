import { useState } from "react";
import { Badge, Banner, Button, Dialog, EmptyState, LoadError, PageHeader, SelectField, Skeleton, TextField, useLoad } from "../ui";
import { createUser, getUsers, resetPassword, updateUser } from "../api/admin";
import { getShifts } from "../api/student";
import { normalisePhone, displayPhone } from "../ui/phone";
import { whatsappLink } from "../ui/links";
import friendlyError from "../ui/errors";
import "./admin.css";

/*
  People (contract section 7, users): add students and captains, edit them,
  switch accounts off, set a captain's unavailable shifts, reset passwords.
  New people get a temporary password and must change it at first login.
*/

const ROLE_LABEL = { student: "Student", captain: "Captain", head: "Head" };
const ROLE_FILTERS = [
  { value: "", label: "Everyone" },
  { value: "student", label: "Students" },
  { value: "captain", label: "Captains" },
  { value: "head", label: "Heads" },
];
const DOC_BADGE = {
  verified: { tone: "success", label: "Documents verified" },
  pending: { tone: "warning", label: "Documents to check" },
  rejected: { tone: "danger", label: "Documents rejected" },
};

// "Hamid Head" -> "HH". "Student 07" -> "07", so numbered names stay distinct.
function initials(name) {
  const words = name.split(/\s+/).filter(Boolean);
  const number = words.find((w) => /^\d+$/.test(w));
  if (number) return number.slice(-2);
  return words.slice(0, 2).map((w) => w[0].toUpperCase()).join("");
}

// Easy to read out on the phone: no 0/O or 1/l look-alikes.
function makePassword() {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const pick = new Uint32Array(10);
  crypto.getRandomValues(pick);
  return Array.from(pick, (n) => chars[n % chars.length]).join("");
}

// Status badges for one person, most important first.
function tagsFor(u) {
  const tags = [];
  if (!u.isActive) tags.push({ tone: "neutral", label: "Switched off" });
  if (u.mustChangePassword) tags.push({ tone: "info", label: "Hasn’t logged in yet" });
  else if (!u.locationSet && u.roles.includes("student")) tags.push({ tone: "warning", label: "No home location" });
  const c = u.captain;
  if (c) {
    if (!c.verificationStatus) tags.push({ tone: "warning", label: "No documents yet" });
    else tags.push(DOC_BADGE[c.verificationStatus]);
    if (c.licenceExpiresInDays !== null && c.licenceExpiresInDays < 0) tags.push({ tone: "danger", label: "Licence expired" });
    else if (c.licenceExpiresInDays !== null && c.licenceExpiresInDays <= 45)
      tags.push({ tone: "warning", label: `Licence ends in ${c.licenceExpiresInDays} days` });
    if (!c.van) tags.push({ tone: "warning", label: "No van" });
    if (c.unavailableShifts.length) tags.push({ tone: "neutral", label: `Not on ${c.unavailableShifts.join(", ")}` });
  }
  return tags;
}

export default function PeoplePage() {
  const [role, setRole] = useState("");
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null); // user
  const [created, setCreated] = useState(null); // { user, tempPassword } to pass on
  const [notice, setNotice] = useState("");

  const users = useLoad(() => getUsers({ role: role || undefined }), [role]);
  const text = search.trim().toLowerCase();
  const digits = text.replace(/\D/g, "").replace(/^0/, "");
  const list = (users.data || []).filter(
    (u) =>
      (showInactive || u.isActive) &&
      (!text || u.fullName.toLowerCase().includes(text) || (digits && u.phone.includes(digits)))
  );

  const replace = (u) => users.setData((all) => all.map((x) => (x.id === u.id ? u : x)));

  return (
    <div className="admin-page">
      <PageHeader
        title="People"
        subtitle="Students, captains and heads. New people get a temporary password and choose their own at first login."
        actions={<Button onClick={() => setAdding(true)}>Add person</Button>}
      />
      {notice && <Banner tone="success">{notice}</Banner>}

      <section className="card admin-filters" aria-label="Filter people">
        <TextField
          label="Search"
          type="search"
          placeholder="Name or phone number"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <SelectField label="Show" value={role} options={ROLE_FILTERS} onChange={(e) => setRole(e.target.value)} />
        <label className="admin-check">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
          Include switched-off accounts
        </label>
      </section>

      {users.error && <LoadError message={users.error} onRetry={users.reload} />}
      {users.loading && !users.data ? (
        <Skeleton lines={4} height={64} />
      ) : users.data && !list.length ? (
        <EmptyState title="Nobody matches">Try another name, or show everyone.</EmptyState>
      ) : users.data ? (
        <>
          <p className="admin-count">
            {list.length} {list.length === 1 ? "person" : "people"}
          </p>
          <ul className="card admin-list">
            {list.map((u) => (
              <li key={u.id}>
                <button type="button" className={`admin-row${u.isActive ? "" : " is-inactive"}`} onClick={() => setEditing(u)}>
                  <span className="admin-avatar" aria-hidden="true">{initials(u.fullName)}</span>
                  <span className="admin-main">
                    <span className="admin-name">{u.fullName}</span>
                    <span className="admin-meta">
                      {displayPhone(u.phone)} · {u.roles.map((r) => ROLE_LABEL[r]).join(", ")}
                      {u.captain?.van ? ` · Van ${u.captain.van.plate}` : ""}
                    </span>
                    {tagsFor(u).length > 0 && (
                      <span className="admin-tags">
                        {tagsFor(u).map((t) => (
                          <Badge key={t.label} tone={t.tone}>{t.label}</Badge>
                        ))}
                      </span>
                    )}
                  </span>
                  <svg className="admin-chevron" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <AddPersonDialog
        open={adding}
        onClose={() => setAdding(false)}
        onCreated={(user, tempPassword) => {
          setAdding(false);
          setNotice("");
          setCreated({ user, tempPassword });
          users.reload();
        }}
      />
      {editing && (
        <EditPersonDialog
          key={editing.id}
          user={editing}
          onClose={() => setEditing(null)}
          onSaved={(u, message) => {
            replace(u);
            setEditing(null);
            setNotice(message);
          }}
          onPasswordReset={(u, tempPassword) => {
            setEditing(null);
            setNotice("");
            setCreated({ user: u, tempPassword, reset: true });
          }}
        />
      )}
      <CredentialsDialog info={created} onClose={() => setCreated(null)} />
    </div>
  );
}

function RoleChoices({ value, onChange, error }) {
  return (
    <fieldset className="admin-fieldset">
      <legend>Roles</legend>
      <div className="admin-choices">
        {Object.entries(ROLE_LABEL).map(([r, label]) => (
          <label key={r} className="admin-check">
            <input
              type="checkbox"
              checked={value.includes(r)}
              onChange={(e) => onChange(e.target.checked ? [...value, r] : value.filter((x) => x !== r))}
            />
            {label}
          </label>
        ))}
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
    </fieldset>
  );
}

function AddPersonDialog({ open, onClose, onCreated }) {
  const [form, setForm] = useState({ fullName: "", phone: "", email: "", roles: ["student"] });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  function close() {
    setForm({ fullName: "", phone: "", email: "", roles: ["student"] });
    setErrors({});
    setFormError("");
    onClose();
  }

  async function submit(e) {
    e.preventDefault();
    setFormError("");
    const phone = normalisePhone(form.phone);
    const v = {};
    if (form.fullName.trim().length < 2) v.fullName = "Enter their full name.";
    if (!form.phone.trim()) v.phone = "Enter their mobile number.";
    else if (!phone) v.phone = "Enter a mobile number like 0300 1234567.";
    if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) v.email = "Enter a valid email, or leave it empty.";
    if (!form.roles.length) v.roles = "Choose at least one role.";
    setErrors(v);
    if (Object.keys(v).length) return;

    const tempPassword = makePassword();
    setSaving(true);
    try {
      const user = await createUser({
        fullName: form.fullName.trim(),
        phone,
        email: form.email.trim() || null,
        roles: form.roles,
        tempPassword,
      });
      setSaving(false);
      setForm({ fullName: "", phone: "", email: "", roles: ["student"] });
      onCreated(user, tempPassword);
    } catch (err) {
      setFormError(friendlyError(err));
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      title="Add a person"
      onClose={close}
      footer={
        <>
          <Button variant="ghost" onClick={close}>Cancel</Button>
          <Button type="submit" form="add-person" loading={saving}>Add person</Button>
        </>
      }
    >
      <form id="add-person" className="admin-form" onSubmit={submit} noValidate>
        {formError && <Banner tone="danger">{formError}</Banner>}
        <TextField label="Full name" value={form.fullName} onChange={(e) => set("fullName", e.target.value)} error={errors.fullName} autoComplete="off" />
        <TextField label="Mobile number" type="tel" placeholder="0300 1234567" value={form.phone} onChange={(e) => set("phone", e.target.value)} error={errors.phone} autoComplete="off" />
        <TextField label="Email (optional)" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} error={errors.email} autoComplete="off" />
        <RoleChoices value={form.roles} onChange={(r) => set("roles", r)} error={errors.roles} />
        <p className="text-body-small text-muted">
          A temporary password is made for them. You’ll see it next, to pass on.
          {form.roles.includes("captain") && " Captains drive only after you verify their documents and give them a van."}
        </p>
      </form>
    </Dialog>
  );
}

function EditPersonDialog({ user, onClose, onSaved, onPasswordReset }) {
  const [form, setForm] = useState({
    fullName: user.fullName,
    email: user.email || "",
    roles: user.roles,
    isActive: user.isActive,
    unavailableShifts: user.captain?.unavailableShifts || [],
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const shifts = useLoad(getShifts, []);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const isCaptain = form.roles.includes("captain");

  async function submit(e) {
    e.preventDefault();
    setFormError("");
    const v = {};
    if (form.fullName.trim().length < 2) v.fullName = "Enter their full name.";
    if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) v.email = "Enter a valid email, or leave it empty.";
    if (!form.roles.length) v.roles = "Choose at least one role.";
    setErrors(v);
    if (Object.keys(v).length) return;

    // Send only what changed.
    const changes = {};
    if (form.fullName.trim() !== user.fullName) changes.fullName = form.fullName.trim();
    if ((form.email.trim() || null) !== user.email) changes.email = form.email.trim() || null;
    if ([...form.roles].sort().join() !== [...user.roles].sort().join()) changes.roles = form.roles;
    if (form.isActive !== user.isActive) changes.isActive = form.isActive;
    if (isCaptain && [...form.unavailableShifts].sort().join() !== (user.captain?.unavailableShifts || []).join())
      changes.unavailableShifts = form.unavailableShifts;
    if (!Object.keys(changes).length) return onClose();

    setSaving(true);
    try {
      const saved = await updateUser(user.id, changes);
      onSaved(saved, `${saved.fullName} was updated.`);
    } catch (err) {
      setFormError(friendlyError(err));
      setSaving(false);
    }
  }

  async function reset() {
    const tempPassword = makePassword();
    setResetting(true);
    setFormError("");
    try {
      await resetPassword(user.id, tempPassword);
      onPasswordReset(user, tempPassword);
    } catch (err) {
      setFormError(friendlyError(err));
      setResetting(false);
    }
  }

  return (
    <Dialog
      open
      title={user.fullName}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="edit-person" loading={saving}>Save changes</Button>
        </>
      }
    >
      <form id="edit-person" className="admin-form" onSubmit={submit} noValidate>
        {formError && <Banner tone="danger">{formError}</Banner>}
        <p className="text-body-small text-muted">Mobile number {displayPhone(user.phone)} (used to log in, can’t be changed here).</p>
        <TextField label="Full name" value={form.fullName} onChange={(e) => set("fullName", e.target.value)} error={errors.fullName} />
        <TextField label="Email (optional)" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} error={errors.email} />
        <RoleChoices value={form.roles} onChange={(r) => set("roles", r)} error={errors.roles} />

        {isCaptain && (
          <fieldset className="admin-fieldset">
            <legend>Shifts this captain never drives</legend>
            <div className="admin-choices">
              {(shifts.data || []).map((s) => (
                <label key={s.shiftCode} className="admin-check">
                  <input
                    type="checkbox"
                    checked={form.unavailableShifts.includes(s.shiftCode)}
                    onChange={(e) =>
                      set(
                        "unavailableShifts",
                        e.target.checked
                          ? [...form.unavailableShifts, s.shiftCode]
                          : form.unavailableShifts.filter((c) => c !== s.shiftCode)
                      )
                    }
                  />
                  {s.shiftCode} · {s.direction === "pickup" ? "pickup" : "dropoff"} {s.campusTime}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <label className="admin-check">
          <input type="checkbox" checked={form.isActive} onChange={(e) => set("isActive", e.target.checked)} />
          Account is on (switched-off people can’t log in and aren’t planned)
        </label>

        <div className="admin-section">
          <h3>Password</h3>
          <p className="text-body-small text-muted">
            Forgot their password? Make a new temporary one. They’ll choose their own at the next login.
          </p>
          <div>
            <Button variant="secondary" onClick={reset} loading={resetting}>Make a new temporary password</Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}

// Shown once after adding a person or resetting a password: the login to pass on.
function CredentialsDialog({ info, onClose }) {
  if (!info) return <Dialog open={false} onClose={onClose} title="" />;
  const { user, tempPassword, reset } = info;
  const message =
    `Your RouteReady login\nPhone: ${displayPhone(user.phone)}\nTemporary password: ${tempPassword}\n` +
    "You’ll choose your own password when you first log in.";
  return (
    <Dialog
      open
      title={reset ? "New temporary password" : `${user.fullName} was added`}
      onClose={onClose}
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <div className="admin-form">
        <p className="text-body-small">
          Send these to {user.fullName}. The password is shown only now: once you close this, make a new one if it’s lost.
        </p>
        <dl className="admin-credentials">
          <div>
            <dt>Phone</dt>
            <dd>{displayPhone(user.phone)}</dd>
          </div>
          <div>
            <dt>Temporary password</dt>
            <dd>{tempPassword}</dd>
          </div>
        </dl>
        <div className="doc-review-actions">
          <a className="btn btn-secondary btn-m" href={`${whatsappLink(user.phone)}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
            Send on WhatsApp
          </a>
          <Button variant="ghost" onClick={() => navigator.clipboard?.writeText(message)}>Copy</Button>
        </div>
      </div>
    </Dialog>
  );
}
