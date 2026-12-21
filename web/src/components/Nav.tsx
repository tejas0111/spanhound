import { Link, useLocation } from "react-router-dom";

function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 18 18" aria-hidden="true">
      <rect x="0" y="2" width="18" height="1.4" fill="currentColor" opacity="0.35" />
      <rect x="0" y="7" width="12" height="2.4" fill="currentColor" />
      <rect x="5" y="12" width="13" height="1.6" fill="currentColor" opacity="0.6" />
      <circle cx="15.6" cy="8.2" r="2.1" fill="var(--signal)" />
    </svg>
  );
}

export function Nav() {
  const location = useLocation();
  const isDocs = location.pathname.startsWith("/docs");
  const isApp = location.pathname.startsWith("/app");
  return (
    <header className="nav">
      <div className="wrap nav-inner">
        <Link className="brand" to="/" aria-label="Spanhound home">
          <BrandMark />
          Spanhound
        </Link>
        <nav className="nav-links" aria-label="Main">
          <Link className="nav-link hide-sm" to="/docs" aria-current={isDocs ? "page" : undefined}>
            Docs
          </Link>
          <Link className="nav-link" to="/app" aria-current={isApp ? "page" : undefined}>
            Console
          </Link>
          <Link className="btn btn-primary" to="/app">
            Autopsy a run
          </Link>
        </nav>
      </div>
    </header>
  );
}
