import { useState } from "react";
import { Badge, Banner, Button, PageHeader, Skeleton, useLoad } from "../ui";
import { getCaptainDocuments } from "../api/profile";
import { formatDayLong } from "../ui/dates";
import DocumentsForm from "./DocumentsForm";
import "./captain.css";

/* GET /api/me/captain-documents (only the last 4 characters are returned) and the update form. */

const VERIFY = {
  pending: { tone: "warning", label: "Waiting for verification" },
  verified: { tone: "success", label: "Verified" },
  rejected: { tone: "danger", label: "Rejected" },
};

export default function DocumentsPage() {
  // No documents yet may come back as null or as an error; both mean "show the form".
  const docs = useLoad(() => getCaptainDocuments().catch(() => null), []);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");

  const d = docs.data;
  const v = d && (VERIFY[d.verificationStatus] || VERIFY.pending);

  return (
    <div className="captain-page narrow">
      <PageHeader title="Driving documents" subtitle="Your CNIC and licence, checked by the head of the van service." />
      {notice && <Banner tone="success">{notice}</Banner>}

      {docs.loading && !d ? (
        <Skeleton lines={2} height={80} />
      ) : !d || editing ? (
        <div className="card doc-card">
          <DocumentsForm
            submitLabel={d ? "Save and send for verification" : "Send for verification"}
            onSaved={() => {
              setEditing(false);
              setNotice("Documents sent. They’ll show as verified once the head has checked them.");
              docs.reload();
            }}
          />
          {d && (
            <Button variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          )}
        </div>
      ) : (
        <div className="card doc-card">
          <div className="doc-status">
            <Badge tone={v.tone}>{v.label}</Badge>
          </div>
          {d.verificationStatus === "rejected" && d.rejectionReason && (
            <Banner tone="danger" title="Reason">
              {d.rejectionReason}
            </Banner>
          )}
          <dl className="doc-list">
            <div>
              <dt>CNIC</dt>
              <dd>Ending in {d.cnicLast4}</dd>
            </div>
            <div>
              <dt>Licence number</dt>
              <dd>Ending in {d.licenceNoLast4}</dd>
            </div>
            <div>
              <dt>Licence expires</dt>
              <dd>{formatDayLong(d.licenceExpiry)}</dd>
            </div>
          </dl>
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Update documents
          </Button>
          <p className="text-caption text-muted">Updating sends them for verification again.</p>
        </div>
      )}
    </div>
  );
}
