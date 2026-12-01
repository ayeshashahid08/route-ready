import { Navigate } from "react-router-dom";
import { getMe } from "../api/auth";
import { LoadError, Skeleton, useLoad } from "../ui";

/*
  Contract, "First login rule": the frontend reads GET /api/me and sends people to
  the setup page while they must change their password or have no home location yet.
*/
export default function SetupGuard({ children }) {
  const me = useLoad(getMe, []);
  if (me.error) return <LoadError message={me.error} onRetry={me.reload} />;
  if (!me.data) return <Skeleton lines={3} height={96} />;
  if (me.data.mustChangePassword || !me.data.locationSet) return <Navigate to="/setup" replace />;
  return children;
}
