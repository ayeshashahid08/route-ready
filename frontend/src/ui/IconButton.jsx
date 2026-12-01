import "./ui.css";

const icons = {
  call: (
    <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
  ),
  whatsapp: <path d="M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-5.4A8.5 8.5 0 1 1 21 12z" />,
  navigate: <path d="M3 11l19-9-9 19-2-8-8-2z" />,
};

/**
 * Square 44 x 44 px action button for Call, WhatsApp and Navigate.
 * It renders a link, because each action opens tel:, wa.me or Google Maps.
 *
 * icon:  "call" | "whatsapp" | "navigate"
 * label: the accessible name, e.g. "Call captain", "WhatsApp captain", "Navigate to pickup"
 * href:  the link to open
 */
export default function IconButton({ icon, label, href, disabled = false, ...rest }) {
  const external = href && href.startsWith("http");
  return (
    <a
      className="icon-btn"
      href={disabled ? undefined : href}
      aria-label={label}
      aria-disabled={disabled || undefined}
      title={label}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      {...rest}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {icons[icon]}
      </svg>
    </a>
  );
}
