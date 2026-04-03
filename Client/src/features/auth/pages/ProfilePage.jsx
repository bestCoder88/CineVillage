import { useNavigate } from "react-router-dom";
import { deleteMyAccount, revokeCurrentAuthToken } from "../../../api/auth.api";
import { useAuth } from "../../../hooks/useAuth";
import "../styles/profile.css";

export function ProfilePage() {
  const navigate = useNavigate();
  const { currentCustomer, signOut } = useAuth();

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

  async function handleLogout(event) {
    event.preventDefault();

    try {
      await revokeCurrentAuthToken();
    } catch {
      // Local sign-out still runs even if token revoke fails.
    } finally {
      signOut();
      navigate("/login", { replace: true });
    }
  }

  const username = currentCustomer?.username || "-";
  const email = currentCustomer?.email || "-";
  const phoneNumber = String(currentCustomer?.phoneNumber || "").trim();

  return (
    <section className="profile-page" aria-label="Profile page">
      <div className="profile-shell">
        <header className="profile-header">
          <h1>Profile</h1>
          {/* <p>Manage your account details and access settings.</p> */}
        </header>

        <div className="profile-card">
          <dl className="profile-details">
            <div className="profile-row">
              <dt>Username</dt>
              <dd>{username}</dd>
            </div>
            <div className="profile-row">
              <dt>Email</dt>
              <dd>{email}</dd>
            </div>
            {phoneNumber ? (
              <div className="profile-row">
                <dt>Phone Number</dt>
                <dd>{phoneNumber}</dd>
              </div>
            ) : null}
          </dl>

          <div className="profile-actions">
            <button type="button" className="profile-btn" onClick={handleLogout}>
              Logout
            </button>
            <button
              type="button"
              className="profile-btn profile-btn-danger"
              onClick={handleDeleteAccount}
            >
              Delete Account
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
