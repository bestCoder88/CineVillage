export function Input({ label, id, error, ...props }) {
  return (
    <label className="cv-field" htmlFor={id}>
      <span className="cv-field__label">{label}</span>
      <input id={id} className="cv-input" {...props} />
      {error ? <span className="cv-field__error">{error}</span> : null}
    </label>
  );
}
