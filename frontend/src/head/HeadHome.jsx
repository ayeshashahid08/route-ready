import { Navigate, Route, Routes } from "react-router-dom";
import { Tabs } from "../ui";
import PlanPage from "./PlanPage";
import PeoplePage from "./PeoplePage";
import VansPage from "./VansPage";
import DocumentsReviewPage from "./DocumentsReviewPage";
import LeavesPage from "./LeavesPage";

/* Head area: the daily plan (main screen) and the admin pages (contract section 7). */
const TABS = [
  { to: "/head", label: "Daily plan", end: true },
  { to: "/head/people", label: "People" },
  { to: "/head/vans", label: "Vans" },
  { to: "/head/documents", label: "Documents" },
  { to: "/head/leaves", label: "Leaves" },
];

export default function HeadHome() {
  return (
    <>
      <Tabs items={TABS} label="Head pages" />
      <Routes>
        <Route index element={<PlanPage />} />
        <Route path="people" element={<PeoplePage />} />
        <Route path="vans" element={<VansPage />} />
        <Route path="documents" element={<DocumentsReviewPage />} />
        <Route path="leaves" element={<LeavesPage />} />
        <Route path="*" element={<Navigate to="/head" replace />} />
      </Routes>
    </>
  );
}
