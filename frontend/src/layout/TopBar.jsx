import { useCallback, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import useNotifications from "../inbox/useNotifications";
import InboxPanel from "../inbox/InboxPanel";
import useDismiss from "./useDismiss";
import logo from "../assets/brand/routeready-logo.png";
import "./layout.css";

const ROLE_LABEL = { head: "Head of Service", captain: "Captain", student: "Student" };

const initials = (name = "") =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

function Icon({ d, size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const BELL = "M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0";
const CHEVRON = "M6 9l6 6 6-6";
const SWITCH = "M7 7h11l-3-3M17 17H6l3 3";
const LOGOUT = "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9";

export default function TopBar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const area = pathname.split("/")[1]; // "head", "captain" or "student"
  const inbox = useNotifications();

  const [open, setOpen] = useState(null); // "inbox" | "menu" | null
  const close = useCallback(() => setOpen(null), []);
  const inboxRef = useRef(null);
  const menuRef = useRef(null);
  useDismiss(inboxRef, open === "inbox", close);
  useDismiss(menuRef, open === "menu", close);

  const toggle = (which) => {
    setOpen((cur) => (cur === which ? null : which));
    if (which === "inbox") inbox.refresh();
  };

  const otherRoles = user.roles.filter((r) => r !== area);
  const badge = inbox.unreadCount > 99 ? "99+" : String(inbox.unreadCount);

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link to={`/${area}`} className="topbar-logo" aria-label="RouteReady home">
          <img src={logo} alt="RouteReady" />
        </Link>

        <div className="topbar-actions">
          {/* Inbox */}
          <div className="topbar-pop" ref={inboxRef}>
            <button
              type="button"
              className={`topbar-icon${open === "inbox" ? " is-open" : ""}`}
              onClick={() => toggle("inbox")}
              aria-haspopup="dialog"
              aria-expanded={open === "inbox"}
              aria-label={inbox.unreadCount ? `Notifications, ${inbox.unreadCount} unread` : "Notifications"}
            >
              <Icon d={BELL} />
              {inbox.unreadCount > 0 && <span className="topbar-badge">{badge}</span>}
            </button>
            {open === "inbox" && (
              <div className="topbar-panel topbar-panel-inbox" role="dialog" aria-label="Notifications">
                <InboxPanel
                  items={inbox.items}
                  unreadCount={inbox.unreadCount}
                  loading={inbox.loading}
                  error={inbox.error}
                  onRetry={inbox.refresh}
                  onRead={inbox.readOne}
                  onReadAll={inbox.readAll}
                />
              </div>
            )}
          </div>

          {/* Account menu */}
          <div className="topbar-pop" ref={menuRef}>
            <button
              type="button"
              className={`topbar-user${open === "menu" ? " is-open" : ""}`}
              onClick={() => toggle("menu")}
              aria-haspopup="menu"
              aria-expanded={open === "menu"}
            >
              <span className="topbar-avatar" aria-hidden="true">
                {initials(user.fullName)}
              </span>
              <span className="topbar-who">
                <span className="topbar-name">{user.fullName}</span>
                <span className="topbar-role">{ROLE_LABEL[area]}</span>
              </span>
              <span className="topbar-chevron">
                <Icon d={CHEVRON} size={18} />
              </span>
            </button>
            {open === "menu" && (
              <div className="topbar-panel topbar-panel-menu" role="menu">
                <div className="menu-head">
                  <span className="topbar-avatar topbar-avatar-lg" aria-hidden="true">
                    {initials(user.fullName)}
                  </span>
                  <span>
                    <span className="menu-name">{user.fullName}</span>
                    <span className="menu-role">{user.roles.map((r) => ROLE_LABEL[r]).join(" · ")}</span>
                  </span>
                </div>
                {otherRoles.map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="menuitem"
                    className="menu-item"
                    onClick={() => {
                      close();
                      navigate(`/${r}`);
                    }}
                  >
                    <Icon d={SWITCH} size={18} />
                    Switch to {ROLE_LABEL[r]} view
                  </button>
                ))}
                <button
                  type="button"
                  role="menuitem"
                  className="menu-item menu-logout"
                  onClick={() => {
                    close();
                    logout();
                    navigate("/login", { replace: true });
                  }}
                >
                  <Icon d={LOGOUT} size={18} />
                  Log out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
