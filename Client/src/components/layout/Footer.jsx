export function Footer() {
  const footerStyle = {
    borderTop: '1px solid #d1d5db',
    backgroundColor: '#000000',
    padding: '24px 0',
    marginTop: '40px',
    color: '#64748b',
    fontSize: '0.85rem'
  };

  const containerStyle = {
   
    margin: '0 auto',
    padding: '0 20px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start'
  };

  const sectionHeaderStyle = {
    fontWeight: '700',
    color: '#334155',
    marginBottom: '8px',
    fontSize: '0.9rem',
    textTransform: 'uppercase',
    letterSpacing: '0.5px'
  };

  const linkStyle = {
    color: '#2563eb',
    textDecoration: 'none',
    borderBottom: '1px solid transparent',
    transition: 'border-color 0.2s'
  };

  return (
    <footer className="cv-footer" style={footerStyle}>
      <div className="cv-footer__inner" style={containerStyle}>
        
        {/* Left: System Branding & Copyright */}
        <div className="cv-footer__group">
          <div style={sectionHeaderStyle}>CineVillage Website</div>
          <p style={{ margin: 0 }}>
            &copy; 2026 CineVillage Cinema Group.
          </p>
         
        </div>

        {/* Center: Official Contact Info */}
        <div className="cv-footer__group">
          <div style={sectionHeaderStyle}>Contact Support</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span>
              <strong>Phone:</strong> +65 8678 5362
            </span>
            <span>
              <strong>Email:</strong> <a href="mailto:support@cinevillage.com" style={linkStyle}>support@cinevillage.com</a>
            </span>
          </div>
        </div>

        {/* Right: Technical Status */}
        <div className="cv-footer__group" style={{ textAlign: 'right' }}>
          <div style={sectionHeaderStyle}>System Status</div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' }}>
            <span style={{ 
              height: '8px', 
              width: '8px', 
              backgroundColor: '#10b981', 
              borderRadius: '50%', 
              display: 'inline-block' 
            }}></span>
            <span style={{ color: '#10b981', fontWeight: '600' }}>All Systems Operational</span>
          </div>
          <p style={{ margin: '8px 0 0 0', fontSize: '0.75rem' }}>
            Last Sync: {new Date().toLocaleTimeString()}
          </p>
        </div>

      </div>
    </footer>
  );
}