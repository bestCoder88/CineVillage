export function Button({ children, type = "button", disabled = false, ...rest }) {
  return (
    <button className="cv-button" type={type} disabled={disabled} {...rest}>
      {children}
    </button>
  );
}
