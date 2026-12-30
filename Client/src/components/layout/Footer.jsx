export function Footer() {
  return (
    <footer className="cv-footer">
      <div className="cv-footer__inner">
        <span>© {new Date().getFullYear()} CineVillage Cinema Group</span>
        <div className="cv-contact">
          <a href="tel:+6586785362">+65 8678 5362</a>
          <a href="mailto:support@cinevillage.com">support@cinevillage.com</a>
        </div>
      </div>
    </footer>
  );
}
