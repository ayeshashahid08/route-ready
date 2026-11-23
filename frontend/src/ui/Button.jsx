import "./ui.css";

/**
 * Button from the style guide.
 *
 * variant:  "primary" | "secondary" | "ghost" | "danger"
 * size:     "m" (44 px) | "l" (52 px)
 * fullWidth: true for phone layouts (fills its container)
 * loading:  shows a spinner and "Loading…" but keeps the button's size
 *
 * Use primary once per decision area. Use danger only for destructive actions.
 */
export default function Button({
  variant = "primary",
  size = "m",
  fullWidth = false,
  loading = false,
  disabled = false,
  type = "button",
  className = "",
  children,
  ...rest
}) {
  const classes = [
    "btn",
    `btn-${variant}`,
    `btn-${size}`,
    fullWidth ? "btn-full" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <>
          <span className="spinner" aria-hidden="true" />
          Loading…
        </>
      ) : (
        children
      )}
    </button>
  );
}
