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
      "Are you sure you want to delete your account? This cannot be undone.",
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
    const confirmed = window.confirm("Confirm sign out?");
    if (!confirmed) {
      return;
    }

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
  const profileInitials = String(username || "U")
    .slice(0, 2)
    .toUpperCase();

  return (
    <section className="profile-page" aria-label="Profile page">
      <div className="profile-center">
        <div className="profile-logo" aria-hidden>
          {profileInitials}
        </div>

        <h1 className="profile-title">Profile</h1>

        <section className="profile-details" aria-label="Details">
          <h2>Details</h2>
          <div className="profile-row">
            <span className="profile-label">Username</span>
            <span className="profile-value">{username}</span>
          </div>
          <div className="profile-row">
            <span className="profile-label">Phone Number</span>
            <span className="profile-value">{phoneNumber || "-"}</span>
          </div>
          <div className="profile-row">
            <span className="profile-label">Email</span>
            <span className="profile-value">{email}</span>
          </div>
        </section>

        <div className="profile-actions">
          <button type="button" className="profile-btn" onClick={handleLogout}>
            Log Out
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
    </section>
  );
}
