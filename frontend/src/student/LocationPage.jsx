import { useState } from "react";
import { Banner, LoadError, PageHeader, Skeleton, useLoad } from "../ui";
import { getMe } from "../api/auth";
import LocationForm from "./LocationForm";
import "./student.css";

/* Change home location later (same form as first login). Used by students and captains. */
export default function LocationPage({ role = "student" }) {
  const me = useLoad(getMe, []);
  const [notice, setNotice] = useState("");

  return (
    <div className="student-page narrow">
      <PageHeader
        title="Home location"
        subtitle={role === "captain" ? "Where your trips start from." : "Where the van picks you up and drops you off."}
      />
      {notice && <Banner tone="success">{notice}</Banner>}
      {me.error ? (
        <LoadError message={me.error} onRetry={me.reload} />
      ) : !me.data ? (
        <Skeleton lines={3} height={80} />
      ) : (
        <div className="card location-card">
          <LocationForm
            role={role}
            initial={me.data.location}
            submitLabel="Save location"
            onSaved={() => setNotice("Location saved. It’s used for plans made from now on.")}
          />
        </div>
      )}
    </div>
  );
}
