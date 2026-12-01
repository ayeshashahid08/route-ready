import { Navigate, Route, Routes } from "react-router-dom";
import { Tabs } from "../ui";
import SetupGuard from "../layout/SetupGuard";
import RidesPage from "./RidesPage";
import SchedulePage from "./SchedulePage";
import LocationPage from "./LocationPage";

const TABS = [
  { to: "/student", label: "My rides", end: true },
  { to: "/student/schedule", label: "Weekly schedule" },
  { to: "/student/location", label: "Home location" },
];

export default function StudentHome() {
  return (
    <SetupGuard>
      <Tabs items={TABS} label="Student pages" />
      <Routes>
        <Route index element={<RidesPage />} />
        <Route path="schedule" element={<SchedulePage />} />
        <Route path="location" element={<LocationPage role="student" />} />
        <Route path="*" element={<Navigate to="/student" replace />} />
      </Routes>
    </SetupGuard>
  );
}
