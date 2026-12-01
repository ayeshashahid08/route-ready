import "./feedback.css";

/*
  Small shared pieces: status badges, banners, empty states, loading skeletons,
  page headers and page tabs. Status is always written in words, never colour alone.
*/

const TONES = ["success", "warning", "danger", "info", "neutral", "accent"];

export function Badge({ tone = "neutral", children }) {
  return <span className={`badge badge-${TONES.includes(tone) ? tone : "neutral"}`}>{children}</span>;
}

const BANNER_ICON = {
  warning: "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  danger: "M12 8v5M12 16h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",
  info: "M12 16v-5M12 8h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",
  success: "M20 6 9 17l-5-5",
};

export function Banner({ tone = "info", title, children, action }) {
  return (
    <div className={`banner banner-${tone}`} role={tone === "danger" || tone === "warning" ? "alert" : "status"}>
      <svg className="banner-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={BANNER_ICON[tone] || BANNER_ICON.info} />
      </svg>
      <div className="banner-body">
        {title && <p className="banner-title">{title}</p>}
        {children && <div className="banner-text">{children}</div>}
      </div>
      {action && <div className="banner-action">{action}</div>}
    </div>
  );
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      {children && <p className="empty-text">{children}</p>}
      {action}
    </div>
  );
}

export function Skeleton({ lines = 3, height = 72 }) {
  return (
    <div className="skel-wrap" aria-busy="true" aria-label="Loading">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="skel" style={{ height }} />
      ))}
    </div>
  );
}

export function LoadError({ message, onRetry }) {
  return (
    <Banner
      tone="danger"
      title="Couldn’t load this page"
      action={
        onRetry && (
          <button type="button" className="link-button" onClick={onRetry}>
            Try again
          </button>
        )
      }
    >
      {message}
    </Banner>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <header className="page-head">
      <div>
        <h1 className="text-h1">{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}
