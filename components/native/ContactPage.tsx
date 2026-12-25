"use client";

// The contact page. The message form is where the eye lands: a real form that
// posts to the site's own Worker, with the reply email, the message, a styled
// submit button and a live status line. The approved sections follow below.
import { useState, type FormEvent } from "react";
import { Points, Section } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/render-inline";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";

type Item = { title: string; body: string };
type ContactSection = { id: string; title: string; body: string; items?: Item[] };
type ContactDoc = { title: string; h1: string; heroText: string; sections?: ContactSection[] };

export default function ContactPage({ route, content, config }: NativeRouteProps) {
  const language = config.language || "en";
  const strings = uiStringsFor(language);
  const doc = content as unknown as ContactDoc;
  const sections = doc.sections ?? [];
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setStatus(strings.contactSending);
    try {
      const res = await fetch("/api/_site/contact", { method: "POST", body: new FormData(form) });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && json.ok) {
        setStatus(strings.contactStored);
        form.reset();
      } else {
        setStatus(json.error ? `${strings.contactError} (${json.error})` : strings.contactError);
      }
    } catch {
      setStatus(strings.contactError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SiteHeader
        route={route.path}
        brand={{ brandName: config.brandName, brandLogo: config.brandLogo }}
        nav={config.nav}
        language={language}
      />
      <main id="main">
      <article>
        <div className="ss-wrap ss-doc-head">
          <h1>{doc.h1}</h1>
          <p className="ss-lede">{doc.heroText}</p>
        </div>
        <div className="ss-wrap">
          <Section id="message-form" title={strings.contactTitle}>
            <form className="ss-form" data-shipsite-contact onSubmit={submit}>
              <div className="ss-field">
                <label htmlFor="contact-email">{strings.contactEmail}</label>
                <input id="contact-email" name="email" type="email" required autoComplete="email" />
              </div>
              <div className="ss-field">
                <label htmlFor="contact-message">{strings.contactMessage}</label>
                <textarea id="contact-message" name="message" rows={6} required />
              </div>
              <button className="ss-primary" type="submit" disabled={busy} aria-busy={busy || undefined}>
                {strings.contactSend}
              </button>
              <p className="ss-form-status" data-shipsite-status role="status" aria-live="polite">
                {status}
              </p>
            </form>
          </Section>
          {sections.map((section) => (
            <Section key={section.id} id={section.id} title={section.title} lead={renderCopy(section.body, section.id)}>
              {section.items?.length ? (
                <Points
                  items={section.items.map((item, i) => ({
                    key: `wi-${i}`,
                    title: item.title,
                    text: renderCopy(item.body, `${section.id}-${i}`),
                  }))}
                />
              ) : null}
            </Section>
          ))}
        </div>
        <div className="ss-wrap">
          <div className="ss-closing">
            <p>{strings.readyLine}</p>
            <a className="ss-primary" href="/">{strings.startFree}</a>
          </div>
        </div>
      </article>
      </main>
      <SiteFooter
        brand={{ brandName: config.brandName, brandLogo: config.brandLogo }}
        footerGroups={config.footerGroups}
        footerNote={config.footerNote}
      />
    </>
  );
}
