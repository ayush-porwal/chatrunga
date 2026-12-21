import { BRAND_HREF, NAV_LINKS, type NavId } from "./links";

/** The knight mark and the name, linking home. Also the title of Rspress's navbar on docs pages. */
export function Brand() {
  return (
    <a className="brand" href={BRAND_HREF}>
      <span className="brand__mark" aria-hidden="true" />
      <span>Ashwamat</span>
    </a>
  );
}

/** The landing pages' navbar: see-through over the page, the current page in the accent. */
export function SiteNav({ active }: { active: NavId }) {
  return (
    <header className="site-nav" data-glass="">
      <Brand />
      <nav className="site-nav__links" aria-label="Main">
        {NAV_LINKS.map((link) => (
          <a
            key={link.id}
            className="site-nav__link"
            href={link.href}
            aria-current={link.id === active ? "page" : undefined}
          >
            {link.text}
          </a>
        ))}
      </nav>
    </header>
  );
}
