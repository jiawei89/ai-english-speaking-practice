// The pricing page: conventional and scannable — the billing switch with the
// yearly saving beside it, the tiers side by side (Free, Pro, the credit
// pack), the comparison table, then the billing questions. Tiers render from
// the approved copy's plan items, so every tier the contract sells has its
// card. The site launches free first, so no paid tier is purchasable today:
// paid call-to-actions render as honest unavailable states, with no checkout
// link anywhere.
import { Faq, Section } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/render-inline";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { PlansCards, type PlanItem } from "./pricing-parts";

type PriceTable = { caption?: string; lastCheckedAt?: string; columns: string[]; rows: { cells: string[] }[] };
type PriceSection = { id: string; title: string; body: string; items?: PlanItem[]; table?: PriceTable };
type PriceCta = { label: string; href: string; primary?: boolean };
type PriceDoc = {
  title: string;
  h1: string;
  heroText: string;
  ctas?: PriceCta[];
  sections?: PriceSection[];
  faq?: { question: string; answer: string }[];
};

export default function PricingPage({ route, content, config }: NativeRouteProps) {
  const language = config.language || "en";
  const strings = uiStringsFor(language);
  const doc = content as unknown as PriceDoc;
  const sections = doc.sections ?? [];
  const plans = sections.find((s) => s.id === "plans");
  const comparison = sections.find((s) => s.id === "comparison");
  const faq = doc.faq ?? [];
  // The strategy commits to a visible last-updated marker: the freshest
  // lastCheckedAt the page's tables record in content/pricing.json — the
  // same mechanism the home page renders from.
  const lastUpdated = sections
    .map((s) => s.table?.lastCheckedAt)
    .filter((value): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value))
    .sort()
    .at(-1) ?? null;
  const free = plans?.items?.[0];
  const monthly = plans?.items?.[1];
  const yearly = plans?.items?.[2];
  const pack = plans?.items?.[3];
  const freeCta = doc.ctas?.[0];

  const renderPlans = () =>
    plans ? (
      <Section id={plans.id} title={plans.title} lead={renderCopy(plans.body, plans.id)}>
        <PlansCards
          free={free}
          monthly={monthly}
          yearly={yearly}
          pack={pack}
          freeCta={freeCta}
          strings={strings}
        />
      </Section>
    ) : null;

  const renderComparison = () =>
    comparison?.table ? (
      <Section id={comparison.id} title={comparison.title} lead={renderCopy(comparison.body, comparison.id)}>
        <div className="ss-scroll">
          <table className="ss-table">
            {comparison.table.caption ? <caption>{comparison.table.caption}</caption> : null}
            <thead>
              <tr>
                <th scope="col">
                  <span className="ss-vh">Plan</span>
                </th>
                {comparison.table.columns.map((c) => (
                  <th key={c} scope="col">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {comparison.table.rows.map((row, i) => (
                <tr key={row.cells[0] ?? i}>
                  {row.cells.map((cell, j) =>
                    j === 0 ? (
                      <th key={j} scope="row">
                        {cell}
                      </th>
                    ) : (
                      <td key={j}>{cell}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    ) : null;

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
          {lastUpdated ? (
            <p className="ss-meta">
              {strings.lastUpdated}{" "}
              <time dateTime={lastUpdated}>
                {new Date(`${lastUpdated}T00:00:00Z`).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                  timeZone: "UTC",
                })}
              </time>
            </p>
          ) : null}
        </div>
        {/* The sections sit as direct main children, so the kit's lines put
            them on the same content edge as the header and footer. */}
        {renderPlans()}
        {renderComparison()}
        {faq.length ? (
          <Section id="faq" title={strings.faqTitle}>
            <Faq items={faq.map((entry, i) => ({ key: `faq-${i}`, question: entry.question, answer: renderCopy(entry.answer, `faq-${i}`) }))} />
          </Section>
        ) : null}
      </main>
      <SiteFooter
        config={config}
      />
    </>
  );
}
