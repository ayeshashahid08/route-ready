import { useId } from "react";
import "./ui.css";

/*
  Text input and dropdown select from the style guide.
  The label always stays visible. Show `error` only after validation
  (for example on submit or when the user leaves the field), not while typing.
*/

function FieldShell({ id, label, help, error, children }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {children}
      {error ? (
        <p className="field-error" id={`${id}-msg`} role="alert">
          {error}
        </p>
      ) : help ? (
        <p className="field-help" id={`${id}-msg`}>
          {help}
        </p>
      ) : null}
    </div>
  );
}

export function TextField({ label, help, error, id, ...inputProps }) {
  const autoId = useId();
  const fieldId = id || autoId;
  return (
    <FieldShell id={fieldId} label={label} help={help} error={error}>
      <input
        id={fieldId}
        className="field-control"
        aria-invalid={error ? true : undefined}
        aria-describedby={error || help ? `${fieldId}-msg` : undefined}
        {...inputProps}
      />
    </FieldShell>
  );
}

/**
 * options: array of { value, label }
 * placeholder: text for the empty first option, e.g. "Select a pickup point"
 */
export function SelectField({ label, help, error, id, options = [], placeholder, ...selectProps }) {
  const autoId = useId();
  const fieldId = id || autoId;
  return (
    <FieldShell id={fieldId} label={label} help={help} error={error}>
      <select
        id={fieldId}
        className="field-control"
        aria-invalid={error ? true : undefined}
        aria-describedby={error || help ? `${fieldId}-msg` : undefined}
        {...selectProps}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}
