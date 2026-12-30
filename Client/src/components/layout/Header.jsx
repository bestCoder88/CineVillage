import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";

export function Header() {
  const { isAuthenticated } = useAuth();
  return (
    <header className="cv-header">
      <div className="cv-header__inner">
        <Link to="/movies" className="cv-logo">
          <img src="/ticket.svg" alt="" width="38" height="38" />
          <span>Cine<span>Village</span></span>
        </Link>
        <nav className="cv-nav" aria-label="Main">
          <NavLink to="/movies">Movies</NavLink>
          {isAuthenticated ? (
            <>
              <NavLink to="/tickets">My bookings</NavLink>
              <NavLink to="/profile">Profile</NavLink>
            </>
          ) : (
            <NavLink className="cv-nav-login" to="/login">Log in</NavLink>
          )}
        </nav>
      </div>
    </header>
  );
}
