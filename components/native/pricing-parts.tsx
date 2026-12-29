"use client";

// The pricing cards: Free, Pro (recommended — the card the billing switch
// acts on) and Pro yearly, side by side. The figures come from the pricing
// contract: $4.99 first month with the regular $12 struck beside it, the
// annual plan shown as $8.25 a month billed $99 yearly. Sales are not open
// yet, so the paid buttons are honestly disabled with a coming-soon note and
// keep their fill and a legible label (never a browser-grey button).
import { useState } from "react";
import type { Strings } from "@/lib/ui-strings";

export type PlanItem = { title: string; body: string };
export type FreeCta = { label: string; href: string };

// Each approved item's title is "Name · price"; render both parts, styled.
function splitTitle(title: string): { name: string; price: string } {
  const at = title.indexOf(" · ");
  if (at === -1) return { name: title, price: "" };
  return { name: title.slice(0, at), price: title.slice(at + 3) };
}

export function PlansCards({
  free,
  pro,
  annual,
  freeCta,
  strings,
}: {
  free?: PlanItem;
  pro?: PlanItem;
  annual?: PlanItem;
  freeCta?: FreeCta;
  strings: Strings;
}) {
  const [yearly, setYearly] = useState(false);
  // The cards come from the approved copy's plan items; with none there is
  // nothing to sell, so the section renders nothing rather than stub cards.
  if (!free || !pro || !annual || !freeCta) return null;
  const freeTitle = splitTitle(free.title);
  const proTitle = splitTitle(pro.title);
  const annualTitle = splitTitle(annual.title);
  return (
    <div>
      <div className="ss-billing-row">
        <div className="ss-billing" role="group" aria-label={strings.billingAria}>
          <button type="button" aria-pressed={!yearly} onClick={() => setYearly(false)}>
            {strings.billingMonthly}
          </button>
          <button type="button" aria-pressed={yearly} onClick={() => setYearly(true)}>
            {strings.billingYearly}
          </button>
        </div>
        <p className="ss-billing-save">{strings.billingSaveNote}</p>
      </div>

      <div className="ss-cards">
        <article className="ss-card">
          <h3>{freeTitle.name || free.title}</h3>
          <p className="ss-price">
            <span className="ss-price-now">{freeTitle.price || "$0"}</span>
          </p>
          <p className="ss-price-note">{strings.priceNoteFree}</p>
          <p>{free.body}</p>
          <a className="ss-secondary" href={freeCta.href}>
            {freeCta.label}
          </a>
        </article>

        <article className="ss-card ss-card--featured">
          <p className="ss-badge">{strings.popularBadge}</p>
          <h3>{proTitle.name || pro.title}</h3>
          {yearly ? (
            <>
              <p className="ss-price">
                <span className="ss-price-now">$8.25</span>
                <span className="ss-price-per">a month</span>
              </p>
              <p className="ss-price-note">{strings.priceNoteYearly}</p>
              <p>{annual.body}</p>
            </>
          ) : (
            <>
              <p className="ss-price">
                <span className="ss-price-now">$4.99</span>
                <s className="ss-price-was">{proTitle.price || "$12"}</s>
              </p>
              <p className="ss-price-note">{strings.priceNoteIntro}</p>
              <p>{pro.body}</p>
            </>
          )}
          <button className="ss-primary" type="button" disabled aria-disabled="true">
            {strings.proActionLabel}
          </button>
          <p className="ss-soon-note">{strings.comingSoon}</p>
        </article>

        <article className="ss-card">
          <h3>{annualTitle.name || annual.title}</h3>
          <p className="ss-price">
            <span className="ss-price-now">$8.25</span>
            <span className="ss-price-per">a month</span>
          </p>
          <p className="ss-price-note">{strings.priceNoteYearly}</p>
          <p>{annual.body}</p>
          <button className="ss-primary" type="button" disabled aria-disabled="true">
            {strings.proActionLabel}
          </button>
          <p className="ss-soon-note">{strings.comingSoon}</p>
        </article>
      </div>
    </div>
  );
}
