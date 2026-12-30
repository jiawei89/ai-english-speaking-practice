"use client";

// The contact page. The working message form is the first body block,
// visible at once: the message field, the reply email, a styled submit and a
// live status line that says whether the message was stored. What visitors
// write about sits beside it; the page ends where the copy ends — on the
// limits section, which hands the practice job back to the tool. No closing
// band of its own: the copy's last word is the tool.
import { useState, type FormEvent } from "react";
import { Points, Section } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/render-inline";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";

type Item = { title: string; body: string };
type ContactSection = { id: string; title: string; body: string; items?: Item[] };
type ContactCta = { label: string; href: string; primary?: boolean };
type ContactDoc = { title: string; h1: string; heroText: string; ctas?: ContactCta[]; sections?: ContactSection[] };

export default function ContactPage({ route, content, config }: NativeRouteProps) {
  const language = config.language || "en";
  const strings = uiStringsFor(language);
  const doc = content as unknown as ContactDoc;
  const sections = doc.sections ?? [];
  const [first, second, ...rest] = sections;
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
        config={config}
        language={language}
      />
      <main id="main">
        <div className="ss-wrap ss-doc-head">
          <h1>{doc.h1}</h1>
          <p className="ss-lede">{doc.heroText}</p>
          {doc.ctas?.length ? (
            <p className="ss-doc-ctas">
              {doc.ctas.map((c) => (
                <a key={c.href} className="ss-primary" href="#message-form">
                  {c.label}
                </a>
              ))}
            </p>
          ) : null}
        </div>

        <div className="ss-wrap ss-contact-grid">
          <div className="ss-contact-form" id="message-form">
            <h2>{strings.contactTitle}</h2>
            <form className="ss-form" data-shipsite-contact onSubmit={submit}>
              <div className="ss-field">
                <label htmlFor="contact-topic">{strings.contactTopic}</label>
                <span className="ss-field-select">
                  <select id="contact-topic" name="topic" defaultValue="">
                    <option value="">{strings.contactTopicPlaceholder}</option>
                    {strings.contactTopicOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </span>
              </div>
              <div className="ss-field">
                <label htmlFor="contact-message">{strings.contactMessage}</label>
                <textarea id="contact-message" name="message" rows={6} required />
              </div>
              <div className="ss-field">
                <label htmlFor="contact-email">{strings.contactEmail}</label>
                <input id="contact-email" name="email" type="email" required autoComplete="email" />
              </div>
              <button className="ss-primary" type="submit" disabled={busy} aria-busy={busy || undefined}>
                {strings.contactSend}
              </button>
              <p className="ss-form-status" data-shipsite-status role="status" aria-live="polite">
                {status}
              </p>
            </form>
          </div>
          <div className="ss-contact-aside">
            {first ? (
              <Section key={first.id} id={first.id} title={first.title} lead={renderCopy(first.body, first.id)}>
                {first.items?.length ? (
                  <Points
                    items={first.items.map((item, i) => ({
                      key: `wt-${i}`,
                      title: item.title,
                      text: renderCopy(item.body, `${first.id}-${i}`),
                    }))}
                  />
                ) : null}
              </Section>
            ) : null}
            {second ? (
              <Section key={second.id} id={second.id} title={second.title} lead={renderCopy(second.body, second.id)}>
                {second.items?.length ? (
                  <Points
                    items={second.items.map((item, i) => ({
                      key: `ch-${i}`,
                      title: item.title,
                      text: renderCopy(item.body, `${second.id}-${i}`),
                    }))}
                  />
                ) : null}
              </Section>
            ) : null}
          </div>
        </div>

        <div className="ss-wrap ss-doc-body">
          {rest.map((section) => (
            <Section key={section.id} id={section.id} title={section.title} lead={renderCopy(section.body, section.id)} />
          ))}
        </div>
      </main>
      <SiteFooter
        config={config}
      />
    </>
  );
}
