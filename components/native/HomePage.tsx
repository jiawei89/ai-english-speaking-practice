// The home page: the tool first on a quiet ground, then the approved sections
// in content order — steps, feedback cards, scenario tiles, who it is for
// (with the learner photo beside it), the dated comparison table, why it runs
// in the browser, the free/cloud boundary, the closing action back to the
// tool, and the FAQ. The worked example under the feedback cards is the
// engine's own output for the sentence the page quotes, labeled as a sample.

import { Section, Points, Faq } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { NativeRouteProps } from "./registry";
import { renderCopy } from "@/lib/render-inline";
import { uiStringsFor } from "@/lib/ui-strings";
import { analyzeTurn } from "@/lib/speaking-engine";
import SpeakingPractice from "@/components/native/SpeakingPractice";
import { SampleTry, TopicTiles } from "@/components/native/home-parts";
import { MarkedSentence } from "@/components/native/turn-sheet";

type StepT = { title: string; body: string };
type ItemT = { title?: string; body?: string; text?: string };
type CellT = string | { text: string; href?: string };
type RowT = { cells: CellT[]; observedAt?: string; sourceUrl?: string };
type TableT = { columns: string[]; caption?: string; rows: RowT[] };
type SectionT = {
  id: string;
  title: string;
  body?: string;
  steps?: StepT[];
  items?: ItemT[];
  table?: TableT;
};
type FaqT = { question: string; answer: string };
type HomeContent = {
  title: string;
  h1: string;
  toolHint?: string;
  heroText: string;
  ctas: { label: string; href: string; primary?: boolean }[];
  sections: SectionT[];
  faq: FaqT[];
};

const SAMPLE_SENTENCE = "Yesterday I go to the interview and they ask me why I leave my old job.";
const SAMPLE_TOPIC = "interview";
// The coffee worked example: the cafe scenario's own preset turn, quoted with
// one real beginner slip so the engine's correction has something to mark.
const COFFEE_SENTENCE = "Can I have a espresso and a slice of cake, please.";
const COFFEE_TOPIC = "cafe";

type AssetEntry = {
  path: string;
  alt: string;
  caption?: string;
  attribution?: string;
  sourcePage?: string;
  sectionId?: string;
};

const SAMPLE_RESULT = analyzeTurn(SAMPLE_TOPIC as Parameters<typeof analyzeTurn>[0], SAMPLE_SENTENCE, 0);
const COFFEE_RESULT = analyzeTurn(COFFEE_TOPIC as Parameters<typeof analyzeTurn>[0], COFFEE_SENTENCE, 0);

const cellText = (cell: CellT): { text: string; href?: string } =>
  typeof cell === "string" ? { text: cell } : cell;

const formatDate = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default function HomePage({ content, config }: NativeRouteProps) {
  const language = config.language || "en";
  const strings = uiStringsFor(language);
  const c = content as HomeContent;

  const sections = c.sections ?? [];
  const photo = ((config as { assetPlan?: AssetEntry[] }).assetPlan ?? []).find(
    (asset) => asset.sectionId === "who-it-is-for",
  );
  const compare = sections.find((section) => section.id === "compare-free-tools");
  const checkedAt = (compare?.table?.rows ?? [])
    .map((row) => row.observedAt ?? "")
    .filter(Boolean)
    .sort()
    .pop();

  const media = photo ? (
    <figure className="ss-media">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.path} alt={photo.alt} width={1200} height={800} loading="lazy" />
      <figcaption>
        {photo.caption}
        {photo.attribution ? (
          <small>
            {" "}
            {photo.attribution}
            {photo.sourcePage ? (
              <>
                {" · "}
                <a href={photo.sourcePage} rel="noopener noreferrer">
                  Pexels
                </a>
              </>
            ) : null}
          </small>
        ) : null}
      </figcaption>
    </figure>
  ) : undefined;

  const sampleFigure = (
    <SampleTry
      caption={strings.tool.sample.caption}
      tryLabel={strings.tool.sample.try}
      topic={SAMPLE_TOPIC}
      sentence={SAMPLE_SENTENCE}
      credit={strings.tool.sample.credit}
    >
      <div className="ss-sample-io">
        <p className="ss-sample-line">
          <strong>{strings.tool.you}:</strong>{" "}
          {SAMPLE_RESULT.sentences.map((sentence, index) => (
            <MarkedSentence key={`sentence-${index}`} sentence={sentence.sentence} marks={sentence.marks} />
          ))}
        </p>
        {SAMPLE_RESULT.sentences.map((note, index) => (
          <p key={`note-${index}`} className="ss-sample-note annotation-note">
            {note.note}
          </p>
        ))}
        <p className="ss-sample-line">
          <strong>{strings.tool.partner}:</strong> {SAMPLE_RESULT.reply}
        </p>
      </div>
    </SampleTry>
  );

  function tableFor(table: TableT) {
    return (
      <figure className="ss-tableblock">
        <div className="ss-scroll">
          <table className="ss-table">
            {table.caption ? <caption>{table.caption}</caption> : null}
            <thead>
              <tr>
                {table.columns.map((column, index) => (
                  <th key={`col-${index}`} scope="col">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, rowIndex) => {
                const first = cellText(row.cells[0] ?? "");
                const name = first.href ? (
                  <a href={first.href}>{first.text}</a>
                ) : row.sourceUrl ? (
                  <a href={row.sourceUrl} rel="noopener noreferrer">
                    {first.text}
                  </a>
                ) : (
                  first.text
                );
                return (
                  <tr key={`row-${rowIndex}`}>
                    <th scope="row">{name}</th>
                    {row.cells.slice(1).map((cell, cellIndex) => {
                      const value = cellText(cell);
                      return (
                        <td key={`cell-${rowIndex}-${cellIndex}`}>
                          {value.href ? <a href={value.href}>{value.text}</a> : value.text}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {checkedAt ? (
          <p className="ss-meta">
            {strings.lastUpdated}: <time dateTime={checkedAt}>{formatDate(checkedAt)}</time>
          </p>
        ) : null}
      </figure>
    );
  }

  function sectionBody(section: SectionT) {
    switch (section.id) {
      case "how-it-works":
        return (
          <ol className="ss-steps">
            {(section.steps ?? []).map((step, index) => (
              <li key={`step-${index}`}>
                <span className="ss-step-n" aria-hidden="true">
                  {index + 1}
                </span>
                <h3>{step.title}</h3>
                <p>{renderCopy(step.body)}</p>
              </li>
            ))}
          </ol>
        );
      case "what-feedback-covers":
        return (
          <>
            <Points items={section.items ?? []} />
            {sampleFigure}
          </>
        );
      case "scenarios":
        return (
          <TopicTiles
            items={(section.items ?? []).map((item) => {
              const title = item.title ?? "";
              const topic = /interview/i.test(title)
                ? "interview"
                : /everyday|small talk|exchange/i.test(title)
                  ? "weather"
                  : /role[- ]?play/i.test(title)
                    ? "cafe"
                    : undefined;
              return { title, body: item.body ?? item.text ?? "", topic };
            })}
          />
        );
      case "who-it-is-for":
        return <Points items={section.items ?? []} />;
      case "compare-free-tools":
        return (
          <>
            {section.table ? tableFor(section.table) : null}
            <Points items={section.items ?? []} />
          </>
        );
      case "start-practising":
        return (
          <div className="ss-closing-action">
            <a className="ss-primary" href="#tool">
              {strings.backToTool}
            </a>
          </div>
        );
      case "worked-example-coffee":
        return (
          <SampleTry
            caption={strings.tool.sample.caption}
            tryLabel={strings.tool.sample.try}
            topic={COFFEE_TOPIC}
            sentence={COFFEE_SENTENCE}
            credit={strings.tool.sample.credit}
          >
            <div className="ss-sample-io">
              <p className="ss-sample-line">
                <strong>{strings.tool.you}:</strong>{" "}
                {COFFEE_RESULT.sentences.map((sentence, index) => (
                  <MarkedSentence key={`coffee-sentence-${index}`} sentence={sentence.sentence} marks={sentence.marks} />
                ))}
              </p>
              {COFFEE_RESULT.sentences.map((note, index) => (
                <p key={`coffee-note-${index}`} className="ss-sample-note annotation-note">
                  {note.note}
                </p>
              ))}
              <p className="ss-sample-line">
                <strong>{strings.tool.partner}:</strong> {COFFEE_RESULT.reply}
              </p>
            </div>
          </SampleTry>
        );
      case "faq":
        return <Faq items={(c.faq ?? []).map((entry) => ({ question: entry.question, answer: renderCopy(entry.answer) }))} />;
      default:
        return section.items?.length ? <Points items={section.items} /> : null;
    }
  }

  return (
    <>
      <SiteHeader config={config} language={language} />
      <div className="ss-hero">
        <div className="ss-wrap">
          <h1 className="ss-display">{c.h1}</h1>
          {c.toolHint ? (
            <p className="ss-tool-hint ss-hint">{c.toolHint}</p>
          ) : null}
          <div className="ss-tool-host">
            <SpeakingPractice strings={strings} exampleTopic={SAMPLE_TOPIC} exampleSentence={SAMPLE_SENTENCE} />
          </div>
          <div className="ss-hero-intro">{renderCopy(c.heroText)}</div>
          <div className="ss-cta-row">
            {(c.ctas ?? []).map((cta) => (
              <a key={cta.href} className={cta.primary ? "ss-btn ss-btn--strong" : "ss-btn ss-btn--quiet"} href={cta.href}>
                {cta.label}
              </a>
            ))}
          </div>
        </div>
      </div>
      <main id="main">
        {sections.map((section) => (
          <Section
            key={section.id}
            id={section.id}
            title={section.title}
            lead={section.body ? renderCopy(section.body) : undefined}
            aside={section.id === "who-it-is-for" ? media : undefined}
            band={section.id === "start-practising"}
          >
            {sectionBody(section)}
          </Section>
        ))}
      </main>
      <SiteFooter config={config} language={language} />
    </>
  );
}
