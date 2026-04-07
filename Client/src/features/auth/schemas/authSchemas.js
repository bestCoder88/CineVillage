const COMMON_WEAK_PASSWORDS = new Set([
  "password",
  "password123",
  "12345678",
  "123456789",
  "1234567890",
  "qwerty123",
  "admin123",
  "letmein",
  "welcome123",
  "abc12345",
  "iloveyou",
]);

export const PASSWORD_REQUIREMENTS = [
  { id: "length", label: "At least 8 characters" },
  { id: "uppercase", label: "At least 1 uppercase letter (A-Z)" },
  { id: "lowercase", label: "At least 1 lowercase letter (a-z)" },
  { id: "number", label: "At least 1 number (0-9)" },
  { id: "symbol", label: "At least 1 symbol (e.g. !@#$%)" },
  { id: "notCommon", label: "Not a common or easily guessed password" },
];

export function evaluatePasswordRules(passwordValue) {
  const password = typeof passwordValue === "string" ? passwordValue : "";
  const normalized = password.trim().toLowerCase();

  return {
    length: password.length >= 8,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /\d/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
    notCommon: !COMMON_WEAK_PASSWORDS.has(normalized),
  };
}

function isPasswordValid(passwordValue) {
  const rules = evaluatePasswordRules(passwordValue);
  return Object.values(rules).every(Boolean);
}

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
  } else if (!isPasswordValid(values.password)) {
    errors.password = "Password does not meet the required security rules.";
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
