"use client";

// The home page's interactive extras: the worked example sheet (the tool's own
// engine output, labeled as a sample, with a way to try that exact sentence in
// the tool) and the topic tiles (they preset the tool's topic and scroll back
// to it). Both speak to the tool through the ss-speaking-preset event, so the
// tool keeps one code path for everything a visitor can do.

import { TurnRow, type Turn } from "./turn-sheet";
import { renderCopy } from "@/lib/render-inline";
import type { Strings } from "@/lib/ui-strings";

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function goToTool(): void {
  const tool = document.getElementById("tool");
  if (tool) tool.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
}

function preset(detail: { topic?: string; text?: string; focus?: boolean }): void {
  window.dispatchEvent(new CustomEvent("ss-speaking-preset", { detail }));
}

export function ExampleSheet({
  turns,
  strings,
  topic,
  sentence,
  idPrefix,
}: {
  turns: Turn[];
  strings: Strings;
  topic: string;
  sentence: string;
  idPrefix?: string;
}) {
  const key = idPrefix ?? "sample";
  return (
    <figure className="ss-sample" data-shipsite-sample>
      <figcaption className="ss-sample-cap">
        <strong>{strings.tool.sample.caption}</strong>
        <button
          type="button"
          className="ss-quiet-btn"
          data-demo-sample
          onClick={() => {
            goToTool();
            preset({ topic, text: sentence, focus: true });
          }}
        >
          {strings.tool.sample.try}
        </button>
      </figcaption>
      <div className="turns" role="log" aria-label={strings.tool.turnsAria}>
        {turns.map((turn, index) => (
          <TurnRow key={`${key}-turn-${index}`} turn={turn} youLabel={strings.tool.you} partnerLabel={strings.tool.partner} partnerTurnLabel={strings.tool.examplePartnerTurnAria} />
        ))}
      </div>
    </figure>
  );
}

export type TileItem = { title: string; body: string; topic?: string };

export function TopicTiles({ items }: { items: TileItem[] }) {
  return (
    <ul className="ss-tiles">
      {items.map((item, index) => (
        <li key={`tile-${index}`}>
          <button
            type="button"
            className="ss-tile"
            onClick={() => {
              goToTool();
              preset(item.topic ? { topic: item.topic, focus: true } : { focus: true });
            }}
          >
            <h3>{item.title}</h3>
            <p>{renderCopy(item.body)}</p>
          </button>
        </li>
      ))}
    </ul>
  );
}
