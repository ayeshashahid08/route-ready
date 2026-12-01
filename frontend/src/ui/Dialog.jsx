import { useEffect, useRef } from "react";
import "./feedback.css";

/*
  A modal dialog using the browser's <dialog> element (focus is trapped and
  Escape closes it for free). On phones it slides up from the bottom.
*/
export default function Dialog({ open, title, onClose, children, footer }) {
  const ref = useRef(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="dialog"
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // click on the backdrop
      }}
      aria-labelledby="dialog-title"
    >
      {open && (
        <div className="dialog-inner">
          <header className="dialog-head">
            <h2 id="dialog-title" className="text-h2">
              {title}
            </h2>
            <button type="button" className="dialog-close" onClick={onClose} aria-label="Close">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </header>
          <div className="dialog-body">{children}</div>
          {footer && <footer className="dialog-foot">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
