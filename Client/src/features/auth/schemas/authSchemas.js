export function validateSignup(values) {
  const errors = {};

  if (!values.email?.trim()) {
    errors.email = "Email is required.";
  } else if (!values.email.includes("@")) {
    errors.email = "Email is invalid.";
  }

  if (!values.username?.trim()) {
    errors.username = "Username is required.";
  } else if (values.username.trim().length < 3) {
    errors.username = "Username must be at least 3 characters.";
  }

  if (!values.password) {
    errors.password = "Password is required.";
  } else if (values.password.length < 6) {
    errors.password = "Password must be at least 6 characters.";
  }

  return errors;
}

export function validateLogin(values) {
  const errors = {};

  if (!values.login?.trim()) {
    errors.login = "Username or email is required.";
  }

  if (!values.password) {
    errors.password = "Password is required.";
  }

  return errors;
}
