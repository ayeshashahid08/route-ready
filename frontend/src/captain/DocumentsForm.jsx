import { useState } from "react";
import { Banner, Button, TextField } from "../ui";
import { saveCaptainDocuments } from "../api/profile";
import { todayISO } from "../ui/dates";
import friendlyError from "../ui/errors";

/*
  Captain documents: PUT /api/me/captain-documents { cnic, licenceNo, licenceExpiry }.
  Saving always resets verification to "pending" (the head checks them).
*/
export default function DocumentsForm({ onSaved, submitLabel = "Send for verification" }) {
  const [cnic, setCnic] = useState("");
  const [licenceNo, setLicenceNo] = useState("");
  const [expiry, setExpiry] = useState("");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setFormError("");
    const v = {};
    if (!cnic.trim()) v.cnic = "Enter your CNIC number.";
    if (!licenceNo.trim()) v.licenceNo = "Enter your driving licence number.";
    if (!expiry) v.expiry = "Enter the date your licence expires.";
    else if (expiry < todayISO()) v.expiry = "This date has passed. Renew your licence, then enter the new expiry date.";
    setErrors(v);
    if (Object.keys(v).length) return;

    setSaving(true);
    try {
      const res = await saveCaptainDocuments({ cnic: cnic.trim(), licenceNo: licenceNo.trim(), licenceExpiry: expiry });
      onSaved?.(res);
    } catch (err) {
      setFormError(friendlyError(err));
      setSaving(false);
    }
  }

  const clear = (k) => errors[k] && setErrors({ ...errors, [k]: undefined });

  return (
    <form className="setup-form" onSubmit={submit} noValidate>
      <p className="text-body-small text-muted">
        The head of the van service checks these before you’re given trips. Only the last 4 characters are ever shown back.
      </p>
      {formError && <Banner tone="danger">{formError}</Banner>}
      <TextField
        label="CNIC number"
        autoComplete="off"
        placeholder="12345-1234567-1"
        value={cnic}
        onChange={(e) => {
          setCnic(e.target.value);
          clear("cnic");
        }}
        error={errors.cnic}
      />
      <TextField
        label="Driving licence number"
        autoComplete="off"
        value={licenceNo}
        onChange={(e) => {
          setLicenceNo(e.target.value);
          clear("licenceNo");
        }}
        error={errors.licenceNo}
      />
      <TextField
        label="Licence expiry date"
        type="date"
        min={todayISO()}
        value={expiry}
        onChange={(e) => {
          setExpiry(e.target.value);
          clear("expiry");
        }}
        error={errors.expiry}
      />
      <Button type="submit" size="l" fullWidth loading={saving}>
        {submitLabel}
      </Button>
    </form>
  );
}
