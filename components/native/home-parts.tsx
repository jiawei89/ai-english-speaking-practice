"use client";

// The home page's interactive extras: the sample figure (the worked example —
// the engine's own output for the sentence the approved copy quotes, labeled
// as a sample, with one quiet way to try that exact sentence in the tool
// above) and the topic tiles (they preset the tool's topic and scroll back to
// it). Both speak to the tool through the ss-speaking-preset event, so the
// tool keeps one code path for everything a visitor can do.

import type { ReactNode } from "react";
import { renderCopy } from "@/lib/render-inline";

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

export function SampleTry({
  caption,
  tryLabel,
  topic,
  sentence,
  credit,
  children,
}: {
  caption: string;
  tryLabel: string;
  topic: string;
  sentence: string;
  credit?: string;
  children?: ReactNode;
}) {
  return (
    <figure className="ss-sample" data-shipsite-sample>
      <figcaption className="ss-sample-cap">
        <strong>{caption}</strong>
        <button
          type="button"
          className="ss-quiet-btn"
          data-demo-sample
          onClick={() => {
            goToTool();
            preset({ topic, text: sentence, focus: true });
          }}
        >
          {tryLabel}
        </button>
      </figcaption>
      {children}
      {credit ? (
        <small className="ss-sample-credit" data-shipsite-example-credit>
          {credit}
        </small>
      ) : null}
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
