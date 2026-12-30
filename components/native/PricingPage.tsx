// The pricing page: the plans side by side with every price visible, the
// comparison table below with the recommended column tinted, the trust
// note, then the compact FAQ. One link back to free practice closes the
// page. Each section renders in the approved copy's own order; the words
// come from content/pricing.json unchanged.
import { Faq, Section } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/render-inline";
import { uiStringsFor } from "@/lib/ui-strings";
import { PlansCards, type PlanItem } from "./pricing-parts";
import type { NativeRouteProps } from "./registry";

type TableRow = { cells: string[] };
type PlanTable = { caption: string; columns: string[]; rows: TableRow[]; lastCheckedAt?: string };
type PricingSection = { id: string; title: string; body: string; items?: PlanItem[]; table?: PlanTable };
type PricingCta = { label: string; href: string; primary?: boolean };
type PricingDoc = {
  title: string;
  h1: string;
  heroText: string;
  ctas?: PricingCta[];
  sections?: PricingSection[];
  faq?: { question: string; answer: string }[];
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function formatDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return MONTHS[month - 1] && day ? `${MONTHS[month - 1]} ${day}, ${year}` : iso;
}

export default function PricingPage({ route, content, config }: NativeRouteProps) {
  const language = config.language || "en";
  const strings = uiStringsFor(language);
  const doc = content as unknown as PricingDoc;
  const sections = doc.sections ?? [];
  const faq = doc.faq ?? [];
  const cta = doc.ctas?.[0];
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
          {cta ? (
            <p className="ss-doc-ctas">
              <a className="ss-primary" href={cta.href}>
                {cta.label}
              </a>
            </p>
          ) : null}
        </div>

        <div className="ss-wrap ss-doc-body">
          {sections.map((section) => {
            if (section.id === "plans") {
              return (
                <Section key={section.id} id={section.id} title={section.title} lead={renderCopy(section.body, section.id)}>
                  <PlansCards items={section.items} freeCta={cta} strings={strings} />
                </Section>
              );
            }
            if (section.id === "compare" && section.table) {
              const table = section.table;
              return (
                <Section key={section.id} id={section.id} title={section.title} lead={renderCopy(section.body, section.id)}>
                  <div className="ss-scroll">
                    <table className="ss-compare">
                      <caption>{table.caption}</caption>
                      <thead>
                        <tr>
                          <th scope="col" className="ss-sr">
                            Plan
                          </th>
                          {table.columns.map((column, j) => (
                            <th key={column} scope="col" className={j === 1 ? "col-featured" : undefined}>
                              {column}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {table.rows.map((row, i) => (
                          <tr key={i}>
                            <th scope="row">{row.cells[0]}</th>
                            {row.cells.slice(1).map((cell, j) => (
                              <td key={j} className={j === 1 ? "col-featured" : undefined}>
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {table.lastCheckedAt ? (
                    <p className="ss-table-note">
                      {strings.tableChecked}{" "}
                      <time dateTime={table.lastCheckedAt}>{formatDate(table.lastCheckedAt)}</time>.
                    </p>
                  ) : null}
                </Section>
              );
            }
            return <Section key={section.id} id={section.id} title={section.title} lead={renderCopy(section.body, section.id)} />;
          })}
        </div>

        {faq.length ? (
          <div className="ss-wrap ss-faq-block">
            <Section id="faq" title={strings.faqTitle}>
              <Faq
                items={faq.map((entry, i) => ({
                  key: `faq-${i}`,
                  question: entry.question,
                  answer: renderCopy(entry.answer, `faq-${i}`),
                }))}
              />
            </Section>
          </div>
        ) : null}

        {cta ? (
          <div className="ss-wrap ss-closing">
            <a className="ss-primary" href={cta.href}>
              {cta.label}
            </a>
          </div>
        ) : null}
      </main>
      <SiteFooter
        config={config}
      />
    </>
  );
}
