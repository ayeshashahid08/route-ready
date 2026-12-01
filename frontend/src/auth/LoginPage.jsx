import { useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { login } from "../api/auth";
import RouteIllustration from "./RouteIllustration";
import logo from "../assets/brand/routeready-logo.png";
import "./LoginPage.css";
import friendlyError from "../ui/errors";

const ROLES = [
  { value: "head", label: "Head of Service" },
  { value: "captain", label: "Captain" },
  { value: "student", label: "Student" },
];

/*
  Turns what people type into the contract's phone format, "+923001234567".
  Accepts 03001234567, 0300 1234567, 923001234567 and +92 300 1234567.
  Returns null if it isn't a Pakistani mobile number.
*/
function normalisePhone(raw) {
  let n = raw.replace(/[^\d+]/g, "");
  if (n.startsWith("+92")) n = n.slice(3);
  else if (n.startsWith("92")) n = n.slice(2);
  else if (n.startsWith("0")) n = n.slice(1);
  return /^3\d{9}$/.test(n) ? `+92${n}` : null;
}

const Icon = {
  phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />,
  lock: (
    <>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3M12 15v2" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3 3.5M6.6 6.6C3.6 8.4 2 12 2 12s3.6 7 10 7a9 9 0 0 0 4.4-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  ),
  chevron: <path d="M6 9l6 6 6-6" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  alert: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5M12 16h.01" />
    </>
  ),
};

function Svg({ name, className = "login-icon" }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {Icon[name]}
    </svg>
  );
}

/* A dark input row: icon on the left, an optional control on the right, error underneath. */
function Field({ id, label, icon, error, trailing, children }) {
  return (
    <div className="lf">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className={`lf-box${error ? " lf-box-error" : ""}`}>
        <Svg name={icon} />
        {children}
        {trailing}
      </div>
      {error && (
        <p className="lf-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

export default function LoginPage() {
  const { saveLogin } = useAuth();
  const navigate = useNavigate();
  const uid = useId();

  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showReset, setShowReset] = useState(false);

  const clear = (key) => errors[key] && setErrors({ ...errors, [key]: undefined });

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError("");

    // Check the fields first; errors only appear after the user submits.
    const normalised = normalisePhone(phone);
    const next = {};
    if (!phone.trim()) next.phone = "Enter your phone number.";
    else if (!normalised) next.phone = "Enter a mobile number like 0300 1234567.";
    if (!password) next.password = "Enter your password.";
    if (!role) next.role = "Select your role.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      const res = await login(normalised, password);
      // The account decides which roles a person has. The role picked here
      // only chooses which area to open, so it must be one the account has.
      if (!res.user.roles.includes(role)) {
        const label = ROLES.find((r) => r.value === role).label;
        setFormError(`This account isn’t registered as ${label}. Choose the role you were given.`);
        setLoading(false);
        return;
      }
      saveLogin(res.token, res.user);
      // First login: the user must change their password before anything else.
      navigate(res.mustChangePassword ? "/setup" : `/${role}`, { replace: true });
    } catch (err) {
      setFormError(
        friendlyError(err)
      );
      setLoading(false);
    }
  }

  return (
    <div className="login">
      <svg className="login-waves" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="rr-wave-fill-tl" x1="0" y1="0" x2="0.8" y2="0.8">
            <stop offset="0" stopColor="#2E9FB0" stopOpacity="0.08" />
            <stop offset="0.55" stopColor="#2E9FB0" stopOpacity="0.45" />
            <stop offset="1" stopColor="#A9E3E8" stopOpacity="0.95" />
          </linearGradient>
          <linearGradient id="rr-wave-fill-br" x1="1" y1="1" x2="0.25" y2="0.25">
            <stop offset="0" stopColor="#2E9FB0" stopOpacity="0.1" />
            <stop offset="0.5" stopColor="#2E9FB0" stopOpacity="0.45" />
            <stop offset="1" stopColor="#A9E3E8" stopOpacity="0.95" />
          </linearGradient>
          <linearGradient id="rr-rim-tl" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#A9E3E8" stopOpacity="0.2" />
            <stop offset="0.5" stopColor="#A9E3E8" />
            <stop offset="1" stopColor="#2E9FB0" stopOpacity="0.3" />
          </linearGradient>
          <linearGradient id="rr-rim-br" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#2E9FB0" stopOpacity="0.2" />
            <stop offset="0.5" stopColor="#A9E3E8" />
            <stop offset="1" stopColor="#A9E3E8" stopOpacity="0.4" />
          </linearGradient>
          <filter id="rr-wave-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="10" />
          </filter>
          <filter id="rr-wave-soft" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="22" />
          </filter>
          <clipPath id="rr-clip-tl">
            <path d="M0 0H262C214 74 128 146 0 176Z" />
          </clipPath>
          <clipPath id="rr-clip-br">
            <path d="M1440 900H1064C1158 858 1290 760 1440 636Z" />
          </clipPath>
        </defs>
        {/* top left ribbon: lit fill, glowing rim */}
        <path d="M0 0H262C214 74 128 146 0 176Z" fill="url(#rr-wave-fill-tl)" />
        <g clipPath="url(#rr-clip-tl)">
          <path d="M262 0C214 74 128 146 0 176" fill="none" stroke="#2E9FB0" strokeWidth="90" filter="url(#rr-wave-soft)" opacity="0.85" />
          <path d="M262 0C214 74 128 146 0 176" fill="none" stroke="#A9E3E8" strokeWidth="26" filter="url(#rr-wave-glow)" opacity="0.75" />
        </g>
        <path d="M262 0C214 74 128 146 0 176" fill="none" stroke="#2E9FB0" strokeWidth="26" filter="url(#rr-wave-glow)" opacity="0.9" />
        <path d="M262 0C214 74 128 146 0 176" fill="none" stroke="url(#rr-rim-tl)" strokeWidth="3" />
        <path d="M150 0C120 40 70 74 0 96" fill="none" stroke="#A9E3E8" strokeOpacity="0.18" strokeWidth="1.5" />
        {/* bottom right ribbon */}
        <path d="M1440 900H1064C1158 858 1290 760 1440 636Z" fill="url(#rr-wave-fill-br)" />
        <g clipPath="url(#rr-clip-br)">
          <path d="M1064 900C1158 858 1290 760 1440 636" fill="none" stroke="#2E9FB0" strokeWidth="100" filter="url(#rr-wave-soft)" opacity="0.85" />
          <path d="M1064 900C1158 858 1290 760 1440 636" fill="none" stroke="#A9E3E8" strokeWidth="28" filter="url(#rr-wave-glow)" opacity="0.75" />
        </g>
        <path d="M1064 900C1158 858 1290 760 1440 636" fill="none" stroke="#2E9FB0" strokeWidth="28" filter="url(#rr-wave-glow)" opacity="0.9" />
        <path d="M1064 900C1158 858 1290 760 1440 636" fill="none" stroke="url(#rr-rim-br)" strokeWidth="3" />
        <path d="M1220 900C1290 862 1370 800 1440 744" fill="none" stroke="#A9E3E8" strokeOpacity="0.2" strokeWidth="1.5" />
      </svg>

      <section className="login-left">
        <img className="login-logo" src={logo} alt="RouteReady, smart transport management" />
        <p className="login-tagline">
          Your route. Your ride.
          <br />
          <em>Right on time.</em>
        </p>
        <RouteIllustration className="login-art" />
      </section>

      <section className="login-right">
        <main className="login-card">
          <header className="login-head">
            <h1>Welcome</h1>
            <p>Sign in to manage your transport.</p>
          </header>

          {formError && (
            <div className="login-alert" role="alert">
              <Svg name="alert" className="login-alert-icon" />
              <p>{formError}</p>
            </div>
          )}

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            <Field id={`${uid}-phone`} label="Phone number" icon="phone" error={errors.phone}>
              <input
                id={`${uid}-phone`}
                type="tel"
                inputMode="tel"
                autoComplete="username"
                placeholder="Enter your phone number"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  clear("phone");
                }}
                aria-invalid={errors.phone ? true : undefined}
                aria-describedby={errors.phone ? `${uid}-phone-error` : undefined}
              />
            </Field>

            <Field
              id={`${uid}-password`}
              label="Password"
              icon="lock"
              error={errors.password}
              trailing={
                <button
                  type="button"
                  className="lf-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                >
                  <Svg name={showPassword ? "eye" : "eyeOff"} />
                </button>
              }
            >
              <input
                id={`${uid}-password`}
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clear("password");
                }}
                aria-invalid={errors.password ? true : undefined}
                aria-describedby={errors.password ? `${uid}-password-error` : undefined}
              />
            </Field>

            <Field id={`${uid}-role`} label="Role" icon="users" error={errors.role} trailing={<Svg name="chevron" className="login-icon lf-chevron" />}>
              <select
                id={`${uid}-role`}
                value={role}
                className={role ? "" : "lf-placeholder"}
                onChange={(e) => {
                  setRole(e.target.value);
                  clear("role");
                }}
                aria-invalid={errors.role ? true : undefined}
                aria-describedby={errors.role ? `${uid}-role-error` : undefined}
              >
                <option value="" disabled>
                  Select your role
                </option>
                {ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </Field>

            <button type="submit" className="login-submit" disabled={loading} aria-busy={loading || undefined}>
              {loading ? (
                <>
                  <span className="login-spinner" aria-hidden="true" />
                  Signing in…
                </>
              ) : (
                <>
                  Sign In
                  <Svg name="arrow" className="login-icon login-arrow" />
                </>
              )}
            </button>
          </form>

          <div className="login-forgot">
            <span aria-hidden="true" />
            <button type="button" onClick={() => setShowReset((v) => !v)} aria-expanded={showReset}>
              Forgot your password?
            </button>
            <span aria-hidden="true" />
          </div>
          {showReset && (
            <p className="login-reset">Contact the head of the van service and they’ll reset it for you.</p>
          )}
        </main>
      </section>
    </div>
  );
}
