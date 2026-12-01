import { Navigate, Route, Routes } from "react-router-dom";
import { Tabs } from "../ui";
import SetupGuard from "../layout/SetupGuard";
import TripsPage from "./TripsPage";
import DocumentsPage from "./DocumentsPage";
import LicenceBanner from "./LicenceBanner";
import LocationPage from "../student/LocationPage";

const TABS = [
  { to: "/captain", label: "My trips", end: true },
  { to: "/captain/documents", label: "Documents" },
  { to: "/captain/location", label: "Home location" },
];

export default function CaptainHome() {
  return (
    <SetupGuard>
      <Tabs items={TABS} label="Captain pages" />
      <div className="captain-banner">
        <LicenceBanner />
      </div>
      <Routes>
        <Route index element={<TripsPage />} />
        <Route path="documents" element={<DocumentsPage />} />
        <Route path="location" element={<LocationPage role="captain" />} />
        <Route path="*" element={<Navigate to="/captain" replace />} />
      </Routes>
    </SetupGuard>
  );
}
