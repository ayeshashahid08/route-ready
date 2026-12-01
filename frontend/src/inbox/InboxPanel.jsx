import "./inbox.css";

/*
  The inbox list: newest first, unread highlighted, tap an item to mark it
  read, and a "Mark all as read" button. Shown from the bell in the top bar.
*/

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function when(iso) {
  const then = new Date(iso);
  const mins = Math.round((then - Date.now()) / 60000);
  if (Math.abs(mins) < 1) return "Just now";
  if (Math.abs(mins) < 60) return rtf.format(mins, "minute");
  const hours = Math.round(mins / 60);
  if (Math.abs(hours) < 24) return rtf.format(hours, "hour");
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 7) return rtf.format(days, "day");
  return then.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

export default function InboxPanel({ items, unreadCount, loading, error, onRetry, onRead, onReadAll }) {
  return (
    <div className="inbox">
      <header className="inbox-head">
        <h2 className="text-h3">Notifications</h2>
        {unreadCount > 0 && (
          <button type="button" className="inbox-all" onClick={onReadAll}>
            Mark all as read
          </button>
        )}
      </header>

      {loading && items.length === 0 ? (
        <ul className="inbox-list" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <li key={i} className="inbox-skel">
              <span />
              <span />
            </li>
          ))}
        </ul>
      ) : error && items.length === 0 ? (
        <div className="inbox-empty">
          <p className="text-body-small">{error}</p>
          <button type="button" className="inbox-all" onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="inbox-empty">
          <p className="text-body-small text-muted">You’re all caught up. Updates about your rides appear here.</p>
        </div>
      ) : (
        <ul className="inbox-list">
          {items.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                className={`inbox-item${n.isRead ? "" : " inbox-unread"}`}
                onClick={() => onRead(n.id)}
                aria-label={`${n.isRead ? "" : "Unread. "}${n.message}`}
              >
                <span className="inbox-dot" aria-hidden="true" />
                <span className="inbox-text">
                  <span className="inbox-msg">{n.message}</span>
                  <time className="inbox-time" dateTime={n.createdAt}>
                    {when(n.createdAt)}
                  </time>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
