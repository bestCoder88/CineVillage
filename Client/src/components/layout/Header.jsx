import { Link } from "react-router-dom";
import { APP_NAME } from "../../config/constants";

export function Header() {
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
            MY BOOKINGS
          </Link>
          <Link to="/profile" className="cv-nav__link">
            PROFILE
          </Link>
        </nav>
      </div>
    </header>
  );
}
