"use client";

// The pricing cards, set from the approved contract. Monthly opens on Free,
// Plus and Pro; the Yearly switch shows Plus yearly and Pro yearly at their
// monthly equivalent. Free is the shared card and renders once, in both
// modes — the switch only changes which paid set shows. The big figures are
// the contract's own numbers: $4.50 for the first month with the regular $9
// struck beside it, yearly plans shown per month with what they bill and
// save. Sales are not open yet, so the paid buttons are honest muted states
// with a coming-soon note: they keep their fill and a legible label, never
// a browser-grey button.
import { useState } from "react";
import type { Strings } from "@/lib/ui-strings";

export type PlanItem = { title: string; body: string };
export type FreeCta = { label: string; href: string };

type CardSpec = {
  name: string;
  figure: string;
  per?: string;
  was?: string;
  note?: string;
  feats?: string[];
  featured?: boolean;
  yearly?: boolean;
  action: "free" | "plus" | "pro";
};

// Each approved item's body, set into the card's slots in its own word
// order. The leading figure lifts out of the sentence; nothing is reworded.
const SPECS: Record<string, CardSpec> = {
  Free: {
    name: "Free",
    figure: "$0",
    note: "English speaking practice free, forever: speak or type, get on-device replies with per-sentence corrections, no account needed. Nothing is uploaded.",
    action: "free",
  },
  Plus: {
    name: "Plus",
    figure: "$4.50",
    was: "$9",
    note: "for your first month, then $9 a month.",
    feats: ["900 cloud turns a month.", "New customers only."],
    featured: true,
    action: "plus",
  },
  Pro: {
    name: "Pro",
    figure: "$19",
    per: "a month",
    feats: ["2000 cloud turns a month."],
    action: "pro",
  },
  "Plus yearly": {
    name: "Plus yearly",
    figure: "$7.50",
    per: "a month",
    note: "billed $90 yearly. Save 17% against the monthly plan.",
    feats: ["900 cloud turns a month."],
    featured: true,
    yearly: true,
    action: "plus",
  },
  "Pro yearly": {
    name: "Pro yearly",
    figure: "$15",
    per: "a month",
    note: "billed $180 yearly. Save 21% against the monthly plan.",
    feats: ["2000 cloud turns a month."],
    yearly: true,
    action: "pro",
  },
};

function PlanCard({
  spec,
  freeCta,
  strings,
}: {
  spec: CardSpec;
  freeCta?: FreeCta;
  strings: Strings;
}) {
  return (
    <article className={spec.featured ? "ss-card ss-card--featured" : "ss-card"}>
      {spec.featured ? (
        <header className="ss-card-head">
          <h3>{spec.name}</h3>
          <span className="ss-badge">{strings.popularBadge}</span>
        </header>
      ) : (
        <h3>{spec.name}</h3>
      )}
      <p className="ss-price">
        <span className="ss-price-now">{spec.figure}</span>
        {spec.was ? <s className="ss-price-was">{spec.was}</s> : null}
        {spec.per ? <span className="ss-price-per">{spec.per}</span> : null}
      </p>
      {spec.note ? <p className="ss-price-note">{spec.note}</p> : null}
      {spec.feats?.length ? (
        <ul className="ss-feats">
          {spec.feats.map((feat) => (
            <li key={feat}>{feat}</li>
          ))}
        </ul>
      ) : null}
      {spec.action === "free" && freeCta ? (
        <a className="ss-secondary" href={freeCta.href}>
          {freeCta.label}
        </a>
      ) : spec.action === "free" ? null : (
        <>
          <button className="ss-primary" type="button" aria-disabled="true">
            {spec.action === "plus" ? strings.plusActionLabel : strings.proActionLabel}
          </button>
          <p className="ss-soon-note">{strings.comingSoon}</p>
        </>
      )}
    </article>
  );
}

export function PlansCards({
  items,
  freeCta,
  strings,
}: {
  items?: PlanItem[];
  freeCta?: FreeCta;
  strings: Strings;
}) {
  const [yearly, setYearly] = useState(false);
  // The cards come from the approved copy's plan items; with none there is
  // nothing to sell, so the section renders nothing rather than stub cards.
  if (!items?.length) return null;
  const byTitle = new Map(items.map((item) => [item.title, item]));
  const spec = (title: string): CardSpec | undefined =>
    byTitle.has(title) ? SPECS[title] : undefined;
  const free = spec("Free");
  const monthlySet = [spec("Plus"), spec("Pro")].filter(Boolean) as CardSpec[];
  const yearlySet = [spec("Plus yearly"), spec("Pro yearly")].filter(Boolean) as CardSpec[];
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
      </div>
      <div className="ss-cards">
        {free ? <PlanCard spec={free} freeCta={freeCta} strings={strings} /> : null}
        {monthlySet.length ? (
          <div className="ss-plan-set" data-billing="monthly" hidden={yearly}>
            {monthlySet.map((card) => (
              <PlanCard key={card.name} spec={card} strings={strings} />
            ))}
          </div>
        ) : null}
        {yearlySet.length ? (
          <div className="ss-plan-set" data-billing="yearly" hidden={!yearly}>
            {yearlySet.map((card) => (
              <PlanCard key={card.name} spec={card} strings={strings} />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
