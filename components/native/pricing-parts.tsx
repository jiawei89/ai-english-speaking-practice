"use client";

// The plan cards with the page-level monthly/yearly billing switch and the
// yearly saving beside it. Both Pro price figures stay in the page's HTML;
// the switch only toggles which one shows, so the shared Pro card renders
// once. Free-first launch: the paid actions render as honest unavailable
// states — no checkout link anywhere.
import { useState } from "react";
import { renderCopy } from "@/lib/render-inline";
import type { Strings } from "@/lib/ui-strings";

export type PlanItem = { title: string; body: string };
export type QuietCta = { label: string; href: string };

export function PlansCards({
  free,
  monthly,
  yearly,
  pack,
  freeCta,
  strings,
  popularLabel,
}: {
  free?: PlanItem;
  monthly?: PlanItem;
  yearly?: PlanItem;
  pack?: PlanItem;
  freeCta?: QuietCta;
  strings: Strings;
  popularLabel: string;
}) {
  const [annual, setAnnual] = useState(false);
  return (
    <div>
      <div className="ss-billing-row">
        <div className="ss-billing" role="group" aria-label={strings.billingAria}>
          <button type="button" aria-pressed={!annual} onClick={() => setAnnual(false)}>
            {strings.billingMonthly}
          </button>
          <button type="button" aria-pressed={annual} onClick={() => setAnnual(true)}>
            {strings.billingYearly}
          </button>
        </div>
        <p className="ss-billing-save">{strings.billingSaveNote}</p>
      </div>
      <div className="ss-cards">
        {free ? (
          <article className="ss-card">
            <h3>{free.title}</h3>
            <p className="ss-price">
              <span className="ss-price-now">$0</span>
              <span className="ss-price-note">{strings.priceNoteFree}</span>
            </p>
            <div className="ss-card-body">{renderCopy(free.body, "free")}</div>
            {freeCta ? (
              <a className="ss-primary ss-primary--quiet" href={freeCta.href}>
                {freeCta.label}
              </a>
            ) : null}
          </article>
        ) : null}
        {monthly && yearly ? (
          <article className="ss-card ss-card--featured">
            <p className="ss-badge">{popularLabel}</p>
            <h3>{monthly.title}</h3>
            <p className="ss-price" hidden={annual}>
              <span className="ss-price-now">$7</span>
              <span className="ss-price-note">{strings.priceNoteMonthly}</span>
            </p>
            <p className="ss-price" hidden={!annual}>
              <span className="ss-price-now">$5.83</span>
              <span className="ss-price-note">{strings.priceNoteYearly}</span>
            </p>
            <div className="ss-card-body" hidden={annual}>
              {renderCopy(monthly.body, "pro-monthly")}
            </div>
            <div className="ss-card-body" hidden={!annual}>
              {renderCopy(yearly.body, "pro-yearly")}
            </div>
            {/* Free-first launch: nothing is purchasable today, so the paid
                call to action is an honest unavailable state. */}
            <button type="button" className="ss-primary" disabled aria-disabled="true">
              {strings.proActionLabel}
            </button>
            <p className="ss-soon-note">{strings.comingSoon}</p>
          </article>
        ) : null}
        {pack ? (
          <article className="ss-card">
            <h3>{pack.title}</h3>
            <p className="ss-price">
              <span className="ss-price-now">$3.99</span>
              <span className="ss-price-note">{strings.packPriceNote}</span>
            </p>
            <div className="ss-card-body">{renderCopy(pack.body, "pack")}</div>
            <button type="button" className="ss-primary" disabled aria-disabled="true">
              {strings.packActionLabel}
            </button>
            <p className="ss-soon-note">{strings.comingSoon}</p>
          </article>
        ) : null}
      </div>
    </div>
  );
}
