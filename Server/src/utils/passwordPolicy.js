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

function evaluatePasswordRules(passwordValue) {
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

function getPasswordValidationErrors(passwordValue) {
  const checks = evaluatePasswordRules(passwordValue);
  const errors = [];

  if (!checks.length) {
    errors.push("Password must be at least 8 characters.");
  }
  if (!checks.uppercase) {
    errors.push("Password must include at least 1 uppercase letter.");
  }
  if (!checks.lowercase) {
    errors.push("Password must include at least 1 lowercase letter.");
  }
  if (!checks.number) {
    errors.push("Password must include at least 1 number.");
  }
  if (!checks.symbol) {
    errors.push("Password must include at least 1 symbol.");
  }
  if (!checks.notCommon) {
    errors.push("Password is too common. Choose a stronger password.");
  }

  return errors;
}

module.exports = {
  evaluatePasswordRules,
  getPasswordValidationErrors,
};
