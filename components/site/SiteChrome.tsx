"use client";

// The site's shared chrome. The header carries the brand, one short nav row
// (config.nav plus Contact) and a phone menu; the footer
// carries config.footerGroups and the config.footerNote smallprint. Every word
// the chrome writes comes from lib/ui-strings.ts by key.

import { useState } from "react";
import { SiteEvents } from "@/components/SiteEvents";
import { uiStringsFor } from "@/lib/ui-strings";

export type NavLink = { label: string; href: string };
export type FooterGroup = { title: string; links: NavLink[] };
export type Brand = { brandName: string; brandLogo: string };

export function SiteHeader({
  route,
  brand,
  nav,
  language = "en",
}: {
  route: string;
  brand?: Brand | { brandName?: string | null; brandLogo?: string | null } | null;
  nav?: NavLink[] | null;
  language?: string | null;
}) {
  const strings = uiStringsFor(language ?? "en");
  const [open, setOpen] = useState(false);
  const links: NavLink[] = [...(nav ?? [])];
  const brandName = brand?.brandName ?? "";
  const brandLogo = brand?.brandLogo ?? "/brand/logo.svg";
  if (!links.some((link) => link.href === "/contact/")) {
    links.push({ label: "Contact", href: "/contact/" });
  }
  return (
    <header className="ss-header">
      <SiteEvents />
      <a className="skip-link" href="#main">
        {strings.skip}
      </a>
      <div className="ss-wrap ss-header-row">
        <a className="ss-brand" href="/" aria-label={brandName}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={brandLogo} alt="" width={28} height={28} />
          <span>{brandName}</span>
        </a>
        <nav className="ss-nav" aria-label="Primary">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              aria-current={route === link.href ? "page" : undefined}
            >
              {link.label}
            </a>
          ))}
        </nav>
        <div className="ss-header-end">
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
                aria-current={route === link.href ? "page" : undefined}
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
  brand,
  footerGroups,
  footerNote,
}: {
  brand?: Brand | { brandName?: string | null; brandLogo?: string | null } | null;
  footerGroups?: FooterGroup[] | null;
  footerNote?: string | null;
}) {
  const brandName = brand?.brandName ?? "";
  const brandLogo = brand?.brandLogo ?? "/brand/logo.svg";
  const groups = footerGroups ?? [];
  const note = footerNote ?? "";
  return (
    <footer className="ss-footer">
      <div className="ss-wrap ss-footer-grid">
        <div className="ss-footer-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={brandLogo} alt="" width={28} height={28} />
          <strong>{brandName}</strong>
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
        <p>{note}</p>
      </div>
    </footer>
  );
}
