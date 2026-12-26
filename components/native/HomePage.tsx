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
import { ExampleSheet, TopicTiles } from "./home-parts";
import SpeakingPractice from "./SpeakingPractice";
import type { Turn } from "./turn-sheet";
import { analyzeTurn } from "@/lib/speaking-engine";

// The worked example is the engine's own output for the sentence the approved
// copy quotes ("The notes show I went... they asked... why I left"), rendered
// through the same TurnRow the live tool uses, so the page shows exactly what
// a visitor will get.
const SAMPLE_TOPIC = "job-interview";
const SAMPLE_SENTENCE =
  "Yesterday I go to the interview and they ask me why I leave my old job.";
const sampleResult = analyzeTurn(SAMPLE_TOPIC, SAMPLE_SENTENCE, 0);
const SAMPLE_TURNS: Turn[] = [
  { who: "you", text: SAMPLE_SENTENCE, sentences: sampleResult.sentences },
  { who: "partner", text: sampleResult.reply },
];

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
type HomeSection = {
  id: string;
  title: string;
  body: string;
  steps?: Step[];
  items?: Item[];
  table?: SectionTable;
};
type ConfigShape = {
  language?: string;
  brandName: string;
  brandLogo: string;
  nav: NavLink[];
  footerGroups: FooterGroup[];
  footerNote: string;
};

function PlansTable({ table }: { table: SectionTable }) {
  return (
    <>
      <div className="ss-scroll">
        <table className="ss-table">
          {table.caption ? <caption>{table.caption}</caption> : null}
          <thead>
            <tr>
              {table.columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, index) => (
              <tr key={row.cells[0] ?? index}>
                {row.cells.map((cell, cellIndex) =>
                  cellIndex === 0 ? (
                    <th key={cellIndex} scope="row">
                      {cell}
                    </th>
                  ) : (
                    <td key={cellIndex}>{cell}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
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
    case "practice-topics":
      return (
        <TopicTiles
          items={(section.items ?? []).map((item) => ({
            title: item.title,
            body: item.body,
          }))}
        />
      );
    case "feedback":
      return (
        <>
          <Points
            items={(section.items ?? []).map((item, index) => ({
              key: `fb-${index}`,
              title: item.title,
              text: renderCopy(item.body),
            }))}
          />
          <ExampleSheet
            turns={SAMPLE_TURNS}
            strings={strings}
            topic={SAMPLE_TOPIC}
            sentence={SAMPLE_SENTENCE}
          />
        </>
      );
    case "plans":
      return (
        <>
          <Points
            items={(section.items ?? []).map((item, index) => ({
              key: `plan-${index}`,
              title: item.title,
              text: renderCopy(item.body),
            }))}
          />
          {section.table ? <PlansTable table={section.table} /> : null}
        </>
      );
    case "who-this-is-for":
      // The planned page media: two overlapping turns drawn flat, with the
      // three waveform bars between them.
      return (
        <figure className="ss-media">
          <img
            src="/images/practice-turns.png"
            alt="Editorial drawing of two overlapping speech turns — the learner's line in front, the partner's reply behind — with three small waveform bars between them"
            width={1600}
            height={900}
            loading="lazy"
          />
          <figcaption>Your line, the partner&rsquo;s answer, and a note on how to say it better.</figcaption>
        </figure>
      );
    case "start-practicing":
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
        {/* First screen: one compact headline line, then the tool itself. */}
        <div className="ss-wrap ss-hero" id="practice">
          <h1 className="ss-display">
            AI English <span className="ss-hl">Speaking</span> Practice
          </h1>
          <p className="ss-hero-hint">{strings.heroHint}</p>
          <SpeakingPractice strings={strings} />
        </div>

        {/* The approved intro sits directly under the tool. */}
        <div className="ss-wrap ss-intro">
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

        {sections
          .filter((section) => section.id !== "start-practicing")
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
          .filter((section) => section.id === "start-practicing")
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
