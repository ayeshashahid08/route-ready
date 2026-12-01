import { useState } from "react";
import { Button, IconButton, TextField, SelectField, callLink, whatsappLink, navigateLink } from "./index";

/*
  Living style guide: every shared component and token on one page.
  Open /style-guide while running `npm run dev` to check them.
  Only fake data here.
*/

const colours = [
  ["primary", "--color-primary"], ["primary-hover", "--color-primary-hover"],
  ["accent", "--color-accent"], ["accent-hover", "--color-accent-hover"],
  ["accent-light", "--color-accent-light"], ["text-muted", "--color-text-muted"],
  ["surface", "--color-surface"], ["border", "--color-border"],
  ["success", "--color-success"], ["success-light", "--color-success-light"],
  ["warning", "--color-warning"], ["warning-light", "--color-warning-light"],
  ["danger", "--color-danger"], ["danger-light", "--color-danger-light"],
  ["info", "--color-info"], ["info-light", "--color-info-light"],
];

const s = {
  page: { maxWidth: 1040, margin: "0 auto", padding: "var(--space-32) var(--space-16)", display: "grid", gap: "var(--space-48)" },
  section: { display: "grid", gap: "var(--space-16)" },
  row: { display: "flex", flexWrap: "wrap", gap: "var(--space-12)", alignItems: "center" },
  swatch: { width: 112, borderRadius: "var(--radius-md)", border: "1px solid var(--color-border)", overflow: "hidden", background: "#fff" },
  phone: { width: 375, maxWidth: "100%", padding: "var(--space-24) var(--space-16)", border: "1px solid var(--color-border)", borderRadius: "var(--radius-lg)", background: "var(--color-surface)", display: "grid", gap: "var(--space-16)" },
  card: { background: "#fff", borderRadius: "var(--radius-lg)", boxShadow: "var(--shadow-card)", padding: "var(--space-16)", display: "grid", gap: "var(--space-4)" },
};

export default function StyleGuidePreview() {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [stop, setStop] = useState("");

  const checkEmail = () =>
    setEmailError(/^\S+@\S+\.\S+$/.test(email) ? "" : "Enter a valid university email address.");

  return (
    <main style={s.page}>
      <header style={s.section}>
        <p className="text-label text-muted">RouteReady / Design foundations</p>
        <h1 className="text-display">A clear route. A confident journey.</h1>
      </header>

      <section style={s.section}>
        <h2 className="text-h2">Colours</h2>
        <div style={s.row}>
          {colours.map(([name, v]) => (
            <div key={name} style={s.swatch}>
              <div style={{ height: 56, background: `var(${v})` }} />
              <p className="text-caption" style={{ padding: "var(--space-8)" }}>{name}</p>
            </div>
          ))}
        </div>
      </section>

      <section style={s.section}>
        <h2 className="text-h2">Typography</h2>
        <p className="text-display">Your campus, connected.</p>
        <p className="text-h1">Today’s van plan</p>
        <p className="text-h2">Upcoming departures</p>
        <p className="text-h3">Shift A · 08:00</p>
        <p className="text-body">Your van departs at 07:20.</p>
        <p className="text-body-small">Please be ready five minutes before your pickup time.</p>
        <p className="text-caption text-muted">Last updated at 07:45</p>
        <p className="text-label">Departure time</p>
      </section>

      <section style={s.section}>
        <h2 className="text-h2">Buttons</h2>
        {[["primary", "Publish plan"], ["secondary", "Review plan"], ["ghost", "View details"], ["danger", "Cancel trip"]].map(([v, text]) =>
          ["m", "l"].map((size) => (
            <div key={v + size} style={s.row}>
              <Button variant={v} size={size}>{text}</Button>
              <Button variant={v} size={size} disabled>{text}</Button>
              <Button variant={v} size={size} loading>{text}</Button>
            </div>
          ))
        )}
      </section>

      <section style={s.section}>
        <h2 className="text-h2">Mobile and quick actions</h2>
        <div style={s.phone}>
          <div style={s.card}>
            <p className="text-label text-muted">Pickup · Shift A</p>
            <p className="text-h2">07:20</p>
            <p className="text-body-small text-muted">Imran Captain · FAKE-002</p>
            <div className="icon-row" style={{ marginTop: "var(--space-8)" }}>
              <IconButton icon="call" label="Call captain" href={callLink("+923000000002")} />
              <IconButton icon="whatsapp" label="WhatsApp captain" href={whatsappLink("+923000000002")} />
              <IconButton icon="navigate" label="Navigate to pickup" href={navigateLink(31.487, 74.303)} />
              <IconButton icon="call" label="Call captain" disabled />
            </div>
          </div>
          <Button size="l" fullWidth>Publish plan</Button>
          <Button size="l" fullWidth loading>Publish plan</Button>
        </div>
      </section>

      <section style={s.section}>
        <h2 className="text-h2">Inputs and selects</h2>
        <TextField
          label="University email"
          placeholder="student@university.edu"
          help="Use your university email address."
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={checkEmail}
          error={emailError}
          type="text"
        />
        <TextField label="Email (error example)" defaultValue="student@" error="Enter a valid university email address." />
        <SelectField
          label="Pickup shift"
          placeholder="Select a shift"
          help="Pick the shift that matches your first class."
          value={stop}
          onChange={(e) => setStop(e.target.value)}
          options={[
            { value: "A", label: "A · arrive 08:00" },
            { value: "B", label: "B · arrive 10:00" },
            { value: "C", label: "C · arrive 11:00" },
          ]}
        />
        <SelectField label="Dropoff shift (disabled)" placeholder="Select a shift" disabled defaultValue="" options={[]} />
      </section>
    </main>
  );
}
