"use client";

// The Pro card with its monthly/yearly billing switch. Both price blocks and
// both checkout links stay in the page's HTML; the switch only toggles which
// one shows, so a buyer who clicks either button reaches that exact checkout.
import { useState } from "react";
import { renderCopy } from "@/lib/render-inline";
import type { Strings } from "@/lib/ui-strings";

export type ProOffer = {
  label: string;
  product: string;
  price: string;
  note: string;
  body: string;
};

export function ProCard({
  monthly,
  yearly,
  strings,
  popularLabel,
}: {
  monthly: ProOffer;
  yearly: ProOffer;
  strings: Strings;
  popularLabel: string;
}) {
  const [annual, setAnnual] = useState(false);
  const offer = annual ? yearly : monthly;
  return (
    <article className="ss-card ss-card--featured">
      <p className="ss-badge">{popularLabel}</p>
      <div className="ss-billing" role="group" aria-label={strings.billingAria}>
        <button type="button" aria-pressed={!annual} onClick={() => setAnnual(false)}>
          {strings.billingMonthly}
        </button>
        <button type="button" aria-pressed={annual} onClick={() => setAnnual(true)}>
          {strings.billingYearly}
        </button>
      </div>
      <p className="ss-price">
        <span className="ss-price-now">{offer.price}</span>
        <span className="ss-price-note">{offer.note}</span>
      </p>
      <div className="ss-card-body">{renderCopy(offer.body, "pro")}</div>
      {/* Free-first launch: nothing is purchasable today, so the paid call to
          action is an honest unavailable state — no checkout link anywhere. */}
      <button type="button" className="ss-primary" disabled aria-disabled="true">
        {offer.label}
      </button>
      <p className="ss-soon-note">{strings.comingSoon}</p>
    </article>
  );
}
