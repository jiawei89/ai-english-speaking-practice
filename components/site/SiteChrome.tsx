"use client";

// The site's shared chrome, driven entirely by the site config. The header
// carries the brand, config.nav (plus Contact) and a phone menu; the footer
// carries config.footerGroups and the config.footerNote smallprint. Every word
// the chrome writes comes from lib/ui-strings.ts by key.

import { useState } from "react";
import { usePathname } from "next/navigation";
import { SiteEvents } from "@/components/SiteEvents";
import type { SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";

export type NavLink = { label: string; href: string };
export type FooterGroup = { title: string; links: NavLink[] };

/** Route paths are compared with the trailing slash normalized away. */
function samePath(a: string, b: string): boolean {
  const strip = (p: string) => (p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p);
  return strip(a) === strip(b);
}

export function SiteHeader({
  config,
  currentPath,
  language,
}: {
  config: SiteConfig;
  /** Optional explicit path; without it the header reads the pathname itself. */
  currentPath?: string;
  language?: string | null;
}) {
  const strings = uiStringsFor(language ?? config.language ?? "en");
  const pathname = usePathname();
  const route = currentPath ?? pathname ?? "/";
  const [open, setOpen] = useState(false);
  const links: NavLink[] = [...(config.nav ?? [])];
  const brandName = config.brandName ?? "";
  const brandLogo = config.brandLogo ?? "";
  if (!links.some((link) => link.href === "/contact/")) {
    links.push({ label: strings.contact, href: "/contact/" });
  }
  return (
    <header className="ss-header">
      <SiteEvents />
      <a className="skip-link" href="#main">
        {strings.skip}
      </a>
      <div className="ss-wrap ss-header-row">
        <a className="ss-brand" href="/" aria-label={brandName}>
          {brandLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={brandLogo} alt="" className="brand-logo" width={28} height={28} />
          ) : null}
          <span>{brandName}</span>
        </a>
        <nav className="ss-nav" aria-label="Primary">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              aria-current={samePath(route, link.href) ? "page" : undefined}
            >
              {link.label}
            </a>
          ))}
        </nav>
        <div className="ss-header-end">
          <a className="ss-primary ss-btn ss-header-cta" href="/#practice">
            {strings.startFree}
          </a>
          <button
            type="button"
            className="ss-menu-btn"
            aria-expanded={open}
            aria-controls="ss-mobile-menu"
            onClick={() => setOpen((value) => !value)}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
              {open ? (
                <path d="M4 4l12 12M16 4L4 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              ) : (
                <path d="M3 5h14M3 10h14M3 15h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              )}
            </svg>
            <span className="ss-sr">{open ? strings.menuClose : strings.menu}</span>
          </button>
        </div>
      </div>
      {open ? (
        <div id="ss-mobile-menu" className="ss-mobile">
          <nav aria-label="Primary, mobile">
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                aria-current={samePath(route, link.href) ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                {link.label}
              </a>
            ))}
          </nav>
        </div>
      ) : null}
    </header>
  );
}

export function SiteFooter({
  config,
  footerNote,
  language,
}: {
  config: SiteConfig;
  footerNote?: string | null;
  language?: string | null;
}) {
  const strings = uiStringsFor(language ?? config.language ?? "en");
  const brandName = config.brandName ?? "";
  const brandLogo = config.brandLogo ?? "";
  const groups = config.footerGroups ?? [];
  const note = footerNote ?? config.footerNote ?? "";
  return (
    <footer className="ss-footer">
      <div className="ss-wrap ss-footer-grid">
        <div className="ss-footer-brand">
          {brandLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={brandLogo} alt="" className="brand-logo" width={28} height={28} />
          ) : null}
          <strong>{brandName}</strong>
          {config.contactEmail ? (
            <a href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a>
          ) : null}
        </div>
        {groups.map((group) => (
          <nav key={group.title} className="ss-footer-group" aria-label={group.title}>
            <h2>{group.title}</h2>
            {group.links.map((link) => (
              <a key={link.href} href={link.href}>
                {link.label}
              </a>
            ))}
          </nav>
        ))}
      </div>
      <div className="ss-wrap ss-footer-note">
        <p>{note || strings.rights}</p>
      </div>
    </footer>
  );
}
