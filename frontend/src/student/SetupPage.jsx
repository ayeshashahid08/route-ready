import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { getMe } from "../api/auth";
import { Button, LoadError, Skeleton, useLoad } from "../ui";
import PasswordForm from "./PasswordForm";
import LocationForm from "./LocationForm";
import DocumentsForm from "../captain/DocumentsForm";
import logo from "../assets/brand/routeready-logo.png";
import "./setup.css";

/*
  First login (/setup). Shows only the steps this person still needs, based on GET /api/me:
    1. change password     when mustChangePassword is true
    2. home location       when locationSet is false
    3. captain documents   for captains with no documents yet (licenceExpiresInDays is null)
*/

const STEP_TITLE = {
  password: "Choose a new password",
  location: "Set your home location",
  documents: "Add your driving documents",
};
const STEP_SHORT = { password: "Password", location: "Home location", documents: "Documents" };

const homeFor = (roles) => (roles.includes("head") ? "/head" : roles.includes("captain") ? "/captain" : "/student");

export default function SetupPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const me = useLoad(getMe, []);
  const [done, setDone] = useState([]);

  const steps = useMemo(() => {
    if (!me.data) return [];
    const s = [];
    if (me.data.mustChangePassword) s.push("password");
    if (!me.data.locationSet) s.push("location");
    if (me.data.roles.includes("captain") && me.data.licenceExpiresInDays === null) s.push("documents");
    return s;
  }, [me.data]); // me is loaded once, so the list stays fixed while you go through it

  const current = steps.find((s) => !done.includes(s));
  const finish = (step) => setDone((d) => [...d, step]);
  const goHome = () => navigate(homeFor(user.roles), { replace: true });

  return (
    <div className="setup">
      <header className="setup-top">
        <img src={logo} alt="RouteReady" className="setup-logo" />
        <button
          type="button"
          className="setup-logout"
          onClick={() => {
            logout();
            navigate("/login", { replace: true });
          }}
        >
          Log out
        </button>
      </header>

      <main className="setup-main">
        {me.loading && !me.data ? (
          <div className="setup-card card">
            <Skeleton lines={3} height={56} />
          </div>
        ) : me.error ? (
          <LoadError message={me.error} onRetry={me.reload} />
        ) : (
          <div className="setup-card card">
            {steps.length > 0 && (
              <ol className="stepper" aria-label="Setup steps">
                {steps.map((s, i) => (
                  <li
                    key={s}
                    className={done.includes(s) ? "is-done" : s === current ? "is-current" : ""}
                    aria-current={s === current ? "step" : undefined}
                  >
                    <span className="stepper-dot">{done.includes(s) ? "✓" : i + 1}</span>
                    <span className="stepper-label">{STEP_SHORT[s]}</span>
                  </li>
                ))}
              </ol>
            )}

            {current ? (
              <>
                <header className="setup-head">
                  <p className="text-label text-muted">
                    Step {steps.indexOf(current) + 1} of {steps.length}
                  </p>
                  <h1 className="text-h1">{STEP_TITLE[current]}</h1>
                </header>
                {current === "password" && <PasswordForm onDone={() => finish("password")} />}
                {current === "location" && (
                  <LocationForm
                    role={me.data.roles.includes("student") ? "student" : "captain"}
                    submitLabel={steps.indexOf(current) === steps.length - 1 ? "Save and finish" : "Save and continue"}
                    onSaved={() => finish("location")}
                  />
                )}
                {current === "documents" && <DocumentsForm onSaved={() => finish("documents")} />}
              </>
            ) : (
              <div className="setup-done">
                <span className="setup-done-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                </span>
                <h1 className="text-h1">You’re all set</h1>
                <p className="text-body text-muted">
                  {steps.includes("documents")
                    ? "Your documents were sent for verification. You’ll get trips once the head has checked them."
                    : "Your account is ready."}
                </p>
                <Button size="l" fullWidth onClick={goHome}>
                  Continue
                </Button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
