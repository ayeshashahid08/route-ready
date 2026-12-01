import { useState } from "react";
import { Banner, Button, TextField } from "../ui";
import { changePassword } from "../api/auth";
import friendlyError from "../ui/errors";

/* Step 1 of first login: POST /api/auth/change-password. New password: 8+ characters, different from the old one. */
export default function PasswordForm({ onDone }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setFormError("");
    const v = {};
    if (!current) v.current = "Enter the password you logged in with.";
    if (next.length < 8) v.next = "Use at least 8 characters.";
    else if (next === current) v.next = "Choose a password that’s different from the old one.";
    if (!v.next && again !== next) v.again = "The passwords don’t match.";
    setErrors(v);
    if (Object.keys(v).length) return;

    setSaving(true);
    try {
      await changePassword(current, next);
      onDone();
    } catch (err) {
      setFormError(friendlyError(err));
      setSaving(false);
    }
  }

  const clear = (k) => errors[k] && setErrors({ ...errors, [k]: undefined });

  return (
    <form className="setup-form" onSubmit={submit} noValidate>
      {formError && <Banner tone="danger">{formError}</Banner>}
      <TextField
        label="Current password"
        type="password"
        autoComplete="current-password"
        help="The password you were given by the van service."
        value={current}
        onChange={(e) => {
          setCurrent(e.target.value);
          clear("current");
        }}
        error={errors.current}
      />
      <TextField
        label="New password"
        type="password"
        autoComplete="new-password"
        help="At least 8 characters."
        value={next}
        onChange={(e) => {
          setNext(e.target.value);
          clear("next");
        }}
        error={errors.next}
      />
      <TextField
        label="Type the new password again"
        type="password"
        autoComplete="new-password"
        value={again}
        onChange={(e) => {
          setAgain(e.target.value);
          clear("again");
        }}
        error={errors.again}
      />
      <Button type="submit" size="l" fullWidth loading={saving}>
        Save new password
      </Button>
    </form>
  );
}
