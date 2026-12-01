import { Navigate, Route, Routes } from "react-router-dom";
import PlanPage from "./PlanPage";

/* Head area. The plan page is the head's main screen. Admin screens come later (contract "planned later"). */
export default function HeadHome() {
  return (
    <Routes>
      <Route index element={<PlanPage />} />
      <Route path="*" element={<Navigate to="/head" replace />} />
    </Routes>
  );
}
