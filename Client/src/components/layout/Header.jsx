import { Link, useNavigate } from "react-router-dom";
import { deleteMyAccount, revokeCurrentAuthToken } from "../../api/auth.api";
import { useAuth } from "../../hooks/useAuth";
import { APP_NAME } from "../../config/constants";

export function Header() {
  const navigate = useNavigate();
  const { signOut } = useAuth();

  async function handleDeleteAccount(event) {
    event.preventDefault();

    const confirmed = window.confirm(
      "Are you sure you want to delete your account? You will need to create a new account to use the app again.",
    );

    if (!confirmed) {
      return;
    }

    try {
      await deleteMyAccount();
      try {
        await revokeCurrentAuthToken();
      } catch {
        // Best effort revoke.
      }
      signOut();
      navigate("/signup", { replace: true });
    } catch (error) {
      window.alert(error?.message || "Failed to delete account.");
    }
  }

  return (
    <header className="cv-header">
      <div className="cv-header__inner">
        <Link to="/signup" className="cv-logo">
          {APP_NAME}
        </Link>

        <nav className="cv-nav" aria-label="Main">
          <Link to="/movies" className="cv-nav__link">
            MOVIES
          </Link>
          <Link to="/tickets" className="cv-nav__link">
            MY TICKETS
          </Link>
          <Link to="/logout" className="cv-nav__link">
            LOGOUT
          </Link>
           <Link to="/delete-account" className="cv-nav__link" onClick={handleDeleteAccount}>
            DELETE ACCOUNT
          </Link>
        </nav>
      </div>
    </header>
  );
}
