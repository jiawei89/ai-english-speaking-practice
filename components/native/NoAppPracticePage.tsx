// The "practice without an app" guide: the direct answer first, then what a
// browser does well against an installed app, the first session step by step,
// the scenarios and the honest limits of the feedback. The guide's own table
// and the FAQ give every screen something to land on; the sources the page
// relies on are named and dated at the end.
import { Faq, Section } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/render-inline";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";

type GuideTable = { caption?: string; columns: string[]; rows: { cells: string[] }[] };
type GuideSection = { id: string; title: string; body: string; table?: GuideTable };
type Citation = { source: string; url: string; checked: string; note?: string };
type GuideDoc = {
  title: string;
  h1: string;
  heroText: string;
  lastUpdated?: string;
  sections?: GuideSection[];
  faq?: { question: string; answer: string }[];
  citations?: Citation[];
};

export default function NoAppPracticePage({ route, content, config }: NativeRouteProps) {
  const language = config.language || "en";
  const strings = uiStringsFor(language);
  const doc = content as unknown as GuideDoc;
  const sections = doc.sections ?? [];
  const faq = doc.faq ?? [];
  const citations = doc.citations ?? [];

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
            <p className="ss-meta">
              {strings.lastUpdated}{" "}
              <time dateTime={doc.lastUpdated}>
                {new Date(`${doc.lastUpdated}T00:00:00Z`).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                  timeZone: "UTC",
                })}
              </time>
            </p>
          ) : null}
        </div>

        <article className="ss-wrap ss-doc-body">
          {sections.map((section) => (
            <Section key={section.id} id={section.id} title={section.title} lead={renderCopy(section.body, section.id)}>
              {section.table ? (
                <div className="ss-scroll">
                  <table className="ss-table">
                    {section.table.caption ? <caption>{section.table.caption}</caption> : null}
                    <thead>
                      <tr>
                        {section.table.columns.map((c) => (
                          <th key={c} scope="col">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {section.table.rows.map((row, i) => (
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
              ) : null}
            </Section>
          ))}

          {faq.length ? (
            <Section id="faq" title={strings.faqTitle}>
              <Faq items={faq.map((entry, i) => ({ key: `faq-${i}`, question: entry.question, answer: renderCopy(entry.answer, `faq-${i}`) }))} />
            </Section>
          ) : null}

          {citations.length ? (
            <Section id="sources" title="Sources">
              <ol className="ss-doc-items">
                {citations.map((c, i) => (
                  <li key={c.url}>
                    <a href={c.url} rel="noopener noreferrer">
                      {c.source}
                    </a>{" "}
                    — checked <time dateTime={c.checked}>{c.checked}</time>. {c.note}
                  </li>
                ))}
              </ol>
            </Section>
          ) : null}
        </article>
      </main>
      <SiteFooter
        config={config}
      />
    </>
  );
}
