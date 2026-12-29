// The home page. The approved comp puts the tool itself on the first screen
// under one compact headline; the approved long copy (heroText, sections, FAQ)
// follows below in content order. Every word the page's own code writes comes
// from lib/ui-strings.ts by key; section copy renders from content/home.json
// as-is, in array order.

import type { ReactNode } from "react";
import { Faq, Points, Section } from "@/components/Layout";
import { SiteFooter, SiteHeader, type FooterGroup, type NavLink } from "@/components/site/SiteChrome";
import { uiStringsFor, type Strings } from "@/lib/ui-strings";
import { renderCopy } from "@/lib/render-inline";
import type { NativeRouteProps } from "./registry";
import type { SiteConfig } from "@/lib/site-config";
import { SampleTry, TopicTiles } from "./home-parts";
import SpeakingPractice from "./SpeakingPractice";

// The worked example's own input: the sentence the approved table quotes in
// its "You said" row. SampleTry hands it to the tool above; the table next to
// it is the engine's own output for it, so the page shows exactly what a
// visitor will get.
const SAMPLE_TOPIC = "interview";
const SAMPLE_SENTENCE =
  "Yesterday I go to the interview and they ask me why I leave my old job.";

type Cta = { label: string; href: string; primary?: boolean };

type Step = { title: string; body: string };
type Item = { title: string; body: string };
type TableRow = { cells: string[] };
type SectionTable = {
  caption?: string;
  columns: string[];
  rows: TableRow[];
  lastCheckedAt?: string;
};
type SectionImage = { src: string; alt: string; credit?: string; sourceUrl?: string };
type HomeSection = {
  id: string;
  title: string;
  body: string;
  steps?: Step[];
  items?: Item[];
  table?: SectionTable;
  image?: SectionImage;
};
type ConfigShape = {
  language?: string;
  brandName: string;
  brandLogo: string;
  nav: NavLink[];
  footerGroups: FooterGroup[];
  footerNote: string;
};

// A section's approved table in one scannable surface. The caption prints only
// when the table stands alone; inside the sample figure the figcaption already
// names it.
function sectionTable(table: SectionTable, withCaption: boolean): ReactNode {
  return (
    <div className="ss-scroll">
      <table className="ss-table">
        {withCaption && table.caption ? <caption>{table.caption}</caption> : null}
        <thead>
          <tr>
            {table.columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => (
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
  );
}

function sectionBody(section: HomeSection, strings: Strings): ReactNode {
  switch (section.id) {
    case "how-it-works":
      // The session loop as a diagram drawn in code: one numbered card per
      // step, so the section has something to land on between headings.
      return (
        <figure className="ss-steps">
          {(section.steps ?? []).map((step, index) => (
            <div className="ss-steps-step" key={`step-${index}`}>
              <span className="ss-steps-num" aria-hidden="true">
                {index + 1}
              </span>
              <strong className="ss-steps-title">{step.title}</strong>
              <p>{renderCopy(step.body)}</p>
            </div>
          ))}
        </figure>
      );
    case "sentence-feedback":
      // The proof for the section's claim: the points, then the engine's own
      // output for the quoted sentence, labeled as a sample with one quiet way
      // to try that exact sentence in the tool above.
      return (
        <>
          <Points
            items={(section.items ?? []).map((item, index) => ({
              key: `fb-${index}`,
              title: item.title,
              text: renderCopy(item.body),
            }))}
          />
          <SampleTry
            caption={section.table?.caption ?? strings.tool.sample.caption}
            tryLabel={strings.tool.sample.try}
            topic={SAMPLE_TOPIC}
            sentence={SAMPLE_SENTENCE}
            credit={strings.tool.sample.credit}
          >
            {section.table ? sectionTable(section.table, false) : null}
          </SampleTry>
        </>
      );
    case "scenes":
      // The scene tiles open the tool on that situation, so the section's own
      // action is a way back into the practice.
      return (
        <TopicTiles
          items={(section.items ?? []).map((item) => ({
            title: item.title,
            body: item.body,
          }))}
        />
      );
    case "private":
      // The visitor's real moment, named by the plan: a learner speaking
      // aloud at a laptop, with its photographer credited.
      return section.image ? (
        <figure className="ss-media">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={section.image.src} alt={section.image.alt} loading="lazy" decoding="async" />
          {section.image.credit ? (
            <figcaption>
              {section.image.sourceUrl ? (
                <a href={section.image.sourceUrl} rel="noopener noreferrer">
                  {section.image.credit}
                </a>
              ) : (
                section.image.credit
              )}
            </figcaption>
          ) : null}
        </figure>
      ) : null;
    case "free-tier":
      // The comparison table is the section's answer; the two points after it
      // carry the deliberate scope choices.
      return (
        <>
          {section.table ? sectionTable(section.table, true) : null}
          <Points
            items={(section.items ?? []).map((item, index) => ({
              key: `ft-${index}`,
              title: item.title,
              text: renderCopy(item.body),
            }))}
          />
        </>
      );
    case "closing":
      return (
        <p className="ss-back">
          <a className="ss-btn ss-btn--quiet" href="#tool">
            {strings.backToTool}
          </a>
        </p>
      );
    default:
      return section.items?.length ? (
        <Points
          items={section.items.map((item, index) => ({
            key: `it-${index}`,
            title: item.title,
            text: renderCopy(item.body),
          }))}
        />
      ) : null;
  }
}

export default function HomePage({ route, content, config }: NativeRouteProps) {
  const cfg = config as unknown as ConfigShape;
  const language = cfg.language || "en";
  const strings = uiStringsFor(language);
  const sections = ((content.sections ?? []) as unknown) as HomeSection[];
  const ctas = ((content.ctas ?? []) as unknown) as Cta[];
  const faq = ((content.faq ?? []) as unknown) as { question: string; answer: string }[];
  const brand = { brandName: cfg.brandName, brandLogo: cfg.brandLogo };
  // The strategy commits to a visible last-updated marker: the freshest
  // lastCheckedAt any section's table records in content/home.json.
  const lastUpdated = sections
    .map((section) => section.table?.lastCheckedAt)
    .filter((value): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value))
    .sort()
    .at(-1) ?? null;
  return (
    <>
      <SiteHeader config={config as unknown as SiteConfig} language={language} />
      <main id="main">
        {/* First screen: the evergreen field the comp draws — one compact
            headline line, the tool itself, then the intro line on the field. */}
        <div className="ss-hero" id="practice">
          <div className="ss-wrap">
            <h1 className="ss-display">{content.h1}</h1>
            <SpeakingPractice strings={strings} exampleTopic={SAMPLE_TOPIC} exampleSentence={SAMPLE_SENTENCE} />
            <div className="ss-hero-intro">
              <p>{renderCopy(content.heroText)}</p>
              {ctas.length ? (
                <div className="ss-cta-row">
                  {ctas.map((cta) => (
                    <a
                      key={cta.href}
                      className={cta.primary ? "ss-btn" : "ss-btn ss-btn--quiet"}
                      href={cta.href}
                    >
                      {cta.label}
                    </a>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {sections
          .filter((section) => section.id !== "closing")
          .map((section) => (
            <Section
              key={section.id}
              id={section.id}
              title={section.title}
              lead={renderCopy(section.body, section.id)}
            >
              {sectionBody(section, strings)}
            </Section>
          ))}

        {faq.length ? (
          <Section id="faq" title={strings.faqTitle}>
            <Faq
              items={faq.map((entry, index) => ({
                key: `faq-${index}`,
                question: entry.question,
                answer: renderCopy(entry.answer),
              }))}
            />
          </Section>
        ) : null}

        {/* The page ends on its own job: one line and the way back to the tool. */}
        {sections
          .filter((section) => section.id === "closing")
          .map((section) => (
            <Section
              key={section.id}
              id={section.id}
              title={section.title}
              lead={renderCopy(section.body, section.id)}
            >
              {sectionBody(section, strings)}
            </Section>
          ))}

        {lastUpdated ? (
          <div className="ss-wrap">
            <p className="ss-meta">
              {strings.lastUpdated}{" "}
              <time dateTime={lastUpdated.slice(0, 10)}>
                {new Date(`${lastUpdated.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                  timeZone: "UTC",
                })}
              </time>
            </p>
          </div>
        ) : null}
      </main>
      <SiteFooter config={config as unknown as SiteConfig} />
    </>
  );
}
