import { useState } from "react";
import { Badge, Banner, Button, Dialog, EmptyState, LoadError, PageHeader, Skeleton, TextField, useLoad } from "../ui";
import { getCaptainDocuments, rejectDocuments, verifyDocuments } from "../api/admin";
import { formatDayLong } from "../ui/dates";
import { displayPhone } from "../ui/phone";
import { callLink } from "../ui/links";
import friendlyError from "../ui/errors";
import "./admin.css";

/*
  Captain document checks (contract section 7). A captain is planned only after
  their documents are verified. The head sees the full numbers here to check them.
*/

const FILTERS = [
  { value: "pending", label: "To check" },
  { value: "rejected", label: "Rejected" },
  { value: "verified", label: "Verified" },
  { value: "", label: "All" },
];
const STATUS = {
  pending: { tone: "warning", label: "To check" },
  verified: { tone: "success", label: "Verified" },
  rejected: { tone: "danger", label: "Rejected" },
};

function expiryBadge(days) {
  if (days < 0) return <Badge tone="danger">Licence expired</Badge>;
  if (days <= 45) return <Badge tone="warning">Licence ends in {days} days</Badge>;
  return null;
}

export default function DocumentsReviewPage() {
  const [status, setStatus] = useState("pending");
  const docs = useLoad(() => getCaptainDocuments(status || undefined), [status]);
  const [busy, setBusy] = useState(null); // captainId being verified
  const [rejecting, setRejecting] = useState(null); // document
  const [notice, setNotice] = useState({ tone: "success", text: "" });

  async function verify(d) {
    setBusy(d.captain.id);
    setNotice({ tone: "success", text: "" });
    try {
      await verifyDocuments(d.captain.id);
      setNotice({ tone: "success", text: `${d.captain.fullName}’s documents are verified. They can now be given trips if they have a van.` });
      docs.reload();
    } catch (err) {
      setNotice({ tone: "danger", text: friendlyError(err) });
    }
    setBusy(null);
  }

  return (
    <div className="admin-page">
      <PageHeader title="Captain documents" subtitle="Check each captain’s CNIC and driving licence before they’re given trips." />

      <nav className="tabs" aria-label="Filter documents">
        {FILTERS.map((f) => (
          <button
            key={f.value || "all"}
            type="button"
            className={`tab${status === f.value ? " tab-active" : ""}`}
            aria-pressed={status === f.value}
            onClick={() => setStatus(f.value)}
          >
            {f.label}
          </button>
        ))}
      </nav>

      {notice.text && <Banner tone={notice.tone}>{notice.text}</Banner>}
      {docs.error && <LoadError message={docs.error} onRetry={docs.reload} />}

      {docs.loading && !docs.data ? (
        <Skeleton lines={2} height={180} />
      ) : docs.data && !docs.data.length ? (
        <EmptyState title={status === "pending" ? "Nothing to check" : "No documents here"}>
          {status === "pending" ? "When a captain saves their documents, they appear here." : null}
        </EmptyState>
      ) : docs.data ? (
        <div className="doc-review-list">
          {docs.data.map((d) => {
            const s = STATUS[d.verificationStatus] || STATUS.pending;
            return (
              <article key={d.captain.id} className="card doc-review">
                <header className="doc-review-head">
                  <div>
                    <h2 className="text-h3">{d.captain.fullName}</h2>
                    <a className="text-body-small" href={callLink(d.captain.phone)}>{displayPhone(d.captain.phone)}</a>
                  </div>
                  <Badge tone={s.tone}>{s.label}</Badge>
                </header>
                <dl>
                  <dt>CNIC</dt>
                  <dd>{d.cnic}</dd>
                  <dt>Licence number</dt>
                  <dd>{d.licenceNo}</dd>
                  <dt>Licence expires</dt>
                  <dd>{formatDayLong(d.licenceExpiry)}</dd>
                </dl>
                {expiryBadge(d.licenceExpiresInDays)}
                {d.verificationStatus === "rejected" && d.rejectionReason && (
                  <Banner tone="danger" title="Reason given">{d.rejectionReason}</Banner>
                )}
                <div className="doc-review-actions">
                  {d.verificationStatus !== "verified" && (
                    <Button onClick={() => verify(d)} loading={busy === d.captain.id} disabled={d.licenceExpiresInDays < 0}>
                      Verify
                    </Button>
                  )}
                  {d.verificationStatus !== "rejected" && (
                    <Button variant="secondary" onClick={() => setRejecting(d)}>Reject</Button>
                  )}
                </div>
                {d.verificationStatus !== "verified" && d.licenceExpiresInDays < 0 && (
                  <p className="text-caption text-muted">An expired licence can’t be verified. Ask the captain to renew it.</p>
                )}
              </article>
            );
          })}
        </div>
      ) : null}

      {rejecting && (
        <RejectDialog
          doc={rejecting}
          onClose={() => setRejecting(null)}
          onDone={() => {
            setNotice({ tone: "success", text: `${rejecting.captain.fullName} was told why their documents were rejected.` });
            setRejecting(null);
            docs.reload();
          }}
        />
      )}
    </div>
  );
}

function RejectDialog({ doc, onClose, onDone }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (reason.trim().length < 3) return setError("Tell the captain what to fix.");
    setSaving(true);
    try {
      await rejectDocuments(doc.captain.id, reason.trim());
      onDone();
    } catch (err) {
      setError(friendlyError(err));
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      title={`Reject ${doc.captain.fullName}’s documents`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="danger" type="submit" form="reject-form" loading={saving}>Reject</Button>
        </>
      }
    >
      <form id="reject-form" className="admin-form" onSubmit={submit} noValidate>
        <TextField
          label="Reason (sent to the captain)"
          placeholder="For example: the licence number doesn’t match the card"
          value={reason}
          maxLength={255}
          onChange={(e) => {
            setReason(e.target.value);
            setError("");
          }}
          error={error}
        />
      </form>
    </Dialog>
  );
}
