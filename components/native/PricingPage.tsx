// The pricing page: conventional and scannable — the tiers side by side (Free,
// Pro with its monthly/yearly switch, the credit pack), the comparison table,
// cancelling and refunds as their own section, then the billing questions.
// Prices and allowances render from the approved copy. The site launches free
// first, so no paid tier is purchasable today: paid call-to-actions render as
// honest unavailable states, with no checkout link anywhere on the page.
import { Faq, Section } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/render-inline";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { ProCard, type ProOffer } from "./pricing-parts";

type Item = { title: string; body: string };
type PriceTable = { caption?: string; columns: string[]; rows: { cells: string[] }[] };
type PriceSection = { id: string; title: string; body: string; items?: Item[]; table?: PriceTable };
type PriceCta = { label: string; href: string; primary?: boolean; action?: string; product?: string };
type PriceDoc = {
  title: string;
  h1: string;
  heroText: string;
  lastUpdated?: string;
  ctas?: PriceCta[];
  sections?: PriceSection[];
  faq?: { question: string; answer: string }[];
};

export default function PricingPage({ route, content, config }: NativeRouteProps) {
  const language = config.language || "en";
  const strings = uiStringsFor(language);
  const doc = content as unknown as PriceDoc;
  const sections = doc.sections ?? [];
  const ctas = doc.ctas ?? [];
  const plans = sections.find((s) => s.id === "plans");
  const comparison = sections.find((s) => s.id === "comparison");
  const faq = doc.faq ?? [];
  const free = plans?.items?.[0];
  const pack = plans?.items?.[3];
  const freeCta = ctas[0];
  const packCta = ctas[3];
  const monthly: ProOffer | undefined = ctas[1] && plans?.items?.[1]
    ? {
        label: ctas[1].label,
        product: ctas[1].product ?? "pro",
        price: "$7/month",
        note: strings.priceNoteMonthly,
        body: plans.items[1].body,
      }
    : undefined;
  const yearly: ProOffer | undefined = ctas[2] && plans?.items?.[2]
    ? {
        label: ctas[2].label,
        product: ctas[2].product ?? "pro_yearly",
        price: "$70/year",
        note: strings.priceNoteYearly,
        body: plans.items[2].body,
      }
    : undefined;

  const renderPlans = () =>
    plans ? (
      <Section id={plans.id} title={plans.title} lead={renderCopy(plans.body, plans.id)}>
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
            <ProCard monthly={monthly} yearly={yearly} strings={strings} popularLabel={strings.popularBadge} />
          ) : null}
          {pack && packCta ? (
            <article className="ss-card">
              <h3>{pack.title}</h3>
              <p className="ss-price">
                <span className="ss-price-now">$3.99</span>
                <span className="ss-price-note">{strings.priceNotePack}</span>
              </p>
              <div className="ss-card-body">{renderCopy(pack.body, "pack")}</div>
              <button type="button" className="ss-primary" disabled aria-disabled="true">
                {packCta.label}
              </button>
            </article>
          ) : null}
        </div>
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
          {doc.lastUpdated ? (
            <p className="ss-updated">
              {strings.lastUpdated}{" "}
              <time dateTime={doc.lastUpdated}>
                {new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(doc.lastUpdated))}
              </time>
            </p>
          ) : null}
        </div>
        <div className="ss-wrap">
          {renderPlans()}
          {renderComparison()}
          <Section id="cancel-refund" title={strings.cancelTitle} lead={renderCopy(strings.cancelBody, "cancel")}>
            {null}
          </Section>
          {faq.length ? (
            <Section id="faq" title={strings.faqTitle}>
              <Faq items={faq.map((entry, i) => ({ key: `faq-${i}`, question: entry.question, answer: renderCopy(entry.answer, `faq-${i}`) }))} />
            </Section>
          ) : null}
        </div>
      </main>
      <SiteFooter
        config={config}
      />
    </>
  );
}
