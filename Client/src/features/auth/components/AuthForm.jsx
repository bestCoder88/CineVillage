import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Input";
import { useAuth } from "../../../hooks/useAuth";
import {
  PASSWORD_REQUIREMENTS,
  evaluatePasswordRules,
  validateLogin,
  validateSignup,
} from "../schemas/authSchemas";
import "../styles/auth.css";

const INITIAL_LOGIN = {
  login: "",
  password: "",
};

const INITIAL_SIGNUP = {
  email: "",
  username: "",
  phoneNumber: "",
  password: "",
};

export function AuthForm({ mode = "signup" }) {
  const isSignup = mode === "signup";
  const navigate = useNavigate();
  const { signIn, signUp, isAuthenticated } = useAuth();
  const { state } = useLocation();
  const screeningId = state?.screeningId;

  const [values, setValues] = useState(
    isSignup ? INITIAL_SIGNUP : INITIAL_LOGIN,
  );
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const passwordChecks = evaluatePasswordRules(values.password);

  function onChange(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function onSubmit(event) {
    event.preventDefault();
    setSubmitError("");

    const validationErrors = isSignup
      ? validateSignup(values)
      : validateLogin(values);

    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      if (isSignup) {
        await signUp(values);
      } else {
        await signIn(values);
      }
      navigate(screeningId ? `/screenings/${encodeURIComponent(screeningId)}/seats` : "/movies", {
        replace: true,
      });
    } catch (error) {
      const apiErrors = Array.isArray(error?.details?.errors)
        ? error.details.errors
        : [];
      setSubmitError(apiErrors[0] || error?.message || "Authentication failed.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="auth-panel">
      <div className="auth-art" aria-hidden="true" />
      <div className="auth-content">
        <h1 className="auth-panel__title">
          {isSignup
            ? "Create your account"
            : "Welcome back"}
        </h1>

        <p className="auth-panel__switch">
          {isSignup ? "Already have an account? " : "New to CineVillage? "}
          <Link to={isSignup ? "/login" : "/signup"} state={state}>
            {isSignup ? "Log in" : "Sign up"}
          </Link>
        </p>

        {screeningId && (
          <p className="auth-panel__notice">
            {isSignup ? "Sign up" : "Log in"} to choose seats for your selected showtime.
          </p>
        )}

        <form className="auth-form" onSubmit={onSubmit} noValidate>
          {isSignup ? (
            <>
              <Input
                id="email"
                name="email"
                type="email"
                label="Email"
                placeholder="example@email.com"
                value={values.email}
                onChange={onChange}
                error={errors.email}
                autoComplete="email"
              />

              <div className="auth-grid">
                <Input
                  id="username"
                  name="username"
                  label="Username"
                  placeholder="Username"
                  value={values.username}
                  onChange={onChange}
                  error={errors.username}
                  autoComplete="username"
                />

                <Input
                  id="phoneNumber"
                  name="phoneNumber"
                  label="Mobile (Optional)"
                  placeholder="Mobile phone"
                  value={values.phoneNumber}
                  onChange={onChange}
                  autoComplete="tel"
                />
              </div>

              <Input
                id="password"
                name="password"
                type="password"
                label="Password"
                placeholder="Enter your password"
                value={values.password}
                onChange={onChange}
                error={errors.password}
                autoComplete="new-password"
              />
              <div className="password-rules" aria-live="polite">
                <p className="password-rules__title">Password requirements</p>
                <ul className="password-rules__list">
                  {PASSWORD_REQUIREMENTS.map((rule) => {
                    const passed = Boolean(passwordChecks[rule.id]);
                    return (
                      <li
                        key={rule.id}
                        className={`password-rules__item ${passed ? "is-passed" : ""}`}
                      >
                        <span className="password-rules__status" aria-hidden>
                          {passed ? "✓" : "•"}
                        </span>
                        <span>{rule.label}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </>
          ) : (
            <>
              <Input
                id="login"
                name="login"
                label="Username or Email"
                placeholder="Username or email"
                value={values.login}
                onChange={onChange}
                error={errors.login}
                autoComplete="username"
              />

              <Input
                id="password"
                name="password"
                type="password"
                label="Password"
                placeholder="Enter your password"
                value={values.password}
                onChange={onChange}
                error={errors.password}
                autoComplete="current-password"
              />
            </>
          )}

          {submitError ? <p className="auth-form__error">{submitError}</p> : null}

          <div className="auth-form__actions">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Submitting..." : isSignup ? "Sign up" : "Log in"}
            </Button>
          </div>
        </form>

        {!isAuthenticated && (
          <div className="auth-guest">
            <Link to="/movies" aria-describedby="guest-note">Continue as guest</Link>
            <p id="guest-note">Browse movies and showtimes. You’ll need to log in to book tickets.</p>
          </div>
        )}
      </div>
    </section>
  );
}
