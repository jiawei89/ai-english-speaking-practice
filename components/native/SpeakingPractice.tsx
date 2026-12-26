"use client";

// The speaking-practice tool: mic in, partner out, one note per sentence.
// Free practice runs entirely in this component — Web Speech recognition
// when the browser offers it, a typed fallback when it doesn't, the
// rule-based partner from lib/speaking-engine, and the reply read aloud
// through speechSynthesis, with a soft chime when the browser has no
// voices. Nothing is ever uploaded.

import { useCallback, useEffect, useRef, useState } from "react";
import { TOPICS, analyzeTurn, topicById, type TopicId } from "../../lib/speaking-engine";
import type { Strings } from "../../lib/ui-strings";
import { TurnRow, type Turn } from "./turn-sheet";

type RecognitionResult = ArrayLike<{ transcript: string }> & { isFinal: boolean };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
type RecognitionLike = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type RecognitionCtor = new () => RecognitionLike;
type AudioContextCtor = new (options?: AudioContextOptions) => AudioContext;

type MicNotice = "unavailable" | "denied";
type Phase = "arrival" | "ready" | "listening" | "thinking" | "answered";

const THINKING_MS = 380;

// The plain-text transcript a visitor can download: one line per turn, the
// note under each corrected sentence. Clicking the download link is reported
// to the site's own Worker as an export event by SiteEvents.
function conversationText(turns: Turn[], youLabel: string, partnerLabel: string): string {
  const lines: string[] = [];
  for (const turn of turns) {
    if (turn.who === "partner") {
      lines.push(`${partnerLabel}: ${turn.text}`);
    } else {
      for (const sentence of turn.sentences) {
        lines.push(`${youLabel}: ${sentence.sentence}`);
        if (sentence.note) lines.push(`  ${sentence.note}`);
      }
    }
  }
  return lines.join("\n");
}

function MicIcon() {
  return (
    <svg className="mic-icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
      <path d="M5 11a7 7 0 0 0 14 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <line x1="12" y1="18.5" x2="12" y2="21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export default function SpeakingPractice({ strings }: { strings: Strings }) {
  const [topic, setTopic] = useState<TopicId>("ordering-food");
  const [voice, setVoice] = useState<"on" | "off">("on");
  const [typed, setTyped] = useState("");
  const [typedOpen, setTypedOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [phase, setPhase] = useState<Phase>("arrival");
  const [interim, setInterim] = useState("");
  const [notice, setNotice] = useState<MicNotice | null>(null);
  const [audioStarted, setAudioStarted] = useState(false);

  const userTurnsRef = useRef(0);
  const runIdRef = useRef(0);
  const recRef = useRef<RecognitionLike | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const timersRef = useRef<number[]>([]);

  const topicRef = useRef(topic);
  topicRef.current = topic;
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const submitRef = useRef<(text: string) => void>(() => {});

  useEffect(
    () => () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      try {
        recRef.current?.abort();
      } catch {
        /* already gone */
      }
    },
    [],
  );

  // Timed steps that a session reset invalidates.
  const later = useCallback((fn: () => void, ms: number) => {
    const runId = runIdRef.current;
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((item) => item !== id);
      if (runId === runIdRef.current) fn();
    }, ms);
    timersRef.current.push(id);
  }, []);

  const audioContext = useCallback((): AudioContext | null => {
    try {
      if (!ctxRef.current) {
        const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
        const Ctor = w.AudioContext ?? w.webkitAudioContext;
        if (!Ctor) return null;
        ctxRef.current = new Ctor();
      }
      if (ctxRef.current.state === "suspended") void ctxRef.current.resume();
      return ctxRef.current;
    } catch {
      return null;
    }
  }, []);

  const playChime = useCallback(() => {
    const ctx = audioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.07, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
      gain.connect(ctx.destination);
      [523.25, 659.25].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = freq;
        osc.connect(gain);
        osc.start(now + i * 0.14);
        osc.stop(now + 0.7);
      });
    } catch {
      /* the reply is on screen regardless */
    }
  }, [audioContext]);

  const speak = useCallback(
    (text: string) => {
      if (voiceRef.current !== "on") return;
      setAudioStarted(true);
      let synthesis: SpeechSynthesis | null = null;
      try {
        if ("speechSynthesis" in window) synthesis = window.speechSynthesis;
      } catch {
        synthesis = null;
      }
      if (synthesis) {
        try {
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.lang = "en-US";
          synthesis.cancel();
          synthesis.speak(utterance);
        } catch {
          synthesis = null;
        }
      }
      later(() => {
        try {
          if (!synthesis || (!synthesis.speaking && !synthesis.pending)) playChime();
        } catch {
          playChime();
        }
      }, 900);
    },
    [later, playChime],
  );

  const submitTurn = useCallback(
    (raw: string) => {
      const text = raw.trim();
      if (!text) return;
      setInterim("");
      setNotice(null);
      const index = userTurnsRef.current;
      userTurnsRef.current += 1;
      const result = analyzeTurn(topicRef.current, text, index);
      setPhase("thinking");
      audioContext();
      later(() => {
        setTurns((prev) => [
          ...prev,
          { who: "you", text, sentences: result.sentences },
          { who: "partner", text: result.reply },
        ]);
        setPhase("answered");
        setTypedOpen(false);
        speak(result.reply);
      }, THINKING_MS);
    },
    [audioContext, later, speak],
  );

  submitRef.current = submitTurn;

  const makeRecognition = useCallback((): RecognitionLike | null => {
    const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return null;
    const rec = new Ctor();
    rec.lang = "en-US";
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.continuous = false;
    rec.onresult = (event) => {
      let finalText = "";
      let interimText = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const transcript = result[0]?.transcript ?? "";
        if (result.isFinal) finalText += transcript;
        else interimText += transcript;
      }
      if (interimText) setInterim(interimText);
      if (finalText.trim()) {
        setPhase("ready");
        submitRef.current(finalText);
      }
    };
    rec.onerror = (event) => {
      setNotice(event.error === "not-allowed" || event.error === "service-not-allowed" ? "denied" : "unavailable");
      setPhase("ready");
      setTypedOpen(true);
    };
    rec.onend = () => {
      if (phaseRef.current === "listening") setPhase("ready");
    };
    return rec;
  }, []);

  const stopListening = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      /* already stopped */
    }
    setPhase("ready");
  }, []);

  const startSpeaking = useCallback(() => {
    setNotice(null);
    audioContext();
    if (phaseRef.current === "listening") {
      stopListening();
      return;
    }
    if (turns.length === 0) {
      const greeting = topicById(topicRef.current).greeting;
      setTurns([{ who: "partner", text: greeting }]);
      speak(greeting);
    }
    const rec = makeRecognition();
    if (!rec) {
      setNotice("unavailable");
      setTypedOpen(true);
      setPhase("ready");
      return;
    }
    recRef.current = rec;
    try {
      rec.start();
      setPhase("listening");
    } catch {
      setNotice("unavailable");
      setTypedOpen(true);
      setPhase("ready");
    }
  }, [audioContext, makeRecognition, speak, stopListening, turns.length]);

  const resetSession = useCallback(() => {
    runIdRef.current += 1;
    userTurnsRef.current = 0;
    setTurns([]);
    setPhase("arrival");
    setInterim("");
    setNotice(null);
    setAudioStarted(false);
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* no synthesis here */
    }
  }, []);

  // Topic tiles and the worked example preset the tool through this event:
  // a tile fills the typed pane and focuses it; the example sends its exact
  // sentence through the real engine.
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ topic?: TopicId; text?: string; send?: boolean; focus?: boolean }>).detail;
      if (!detail) return;
      if (detail.topic && TOPICS.some((entry) => entry.id === detail.topic)) setTopic(detail.topic);
      if (typeof detail.text === "string") {
        setTyped(detail.text);
        setTypedOpen(true);
      }
      if (detail.send && detail.text?.trim()) submitRef.current(detail.text);
      if (detail.focus) later(() => document.getElementById("turn")?.focus(), 80);
    };
    window.addEventListener("ss-speaking-preset", handler);
    return () => window.removeEventListener("ss-speaking-preset", handler);
  }, [later]);

  const listening = phase === "listening";
  const busy = listening || phase === "thinking";
  const toolState = busy ? "working" : turns.length > 0 ? "success" : "idle";
  const session = typedOpen ? "typed" : phase === "thinking" ? "answered" : phase;
  const hasUserTurn = turns.some((turn) => turn.who === "you");
  const micLabel = listening ? strings.tool.micStop : hasUserTurn ? strings.tool.micAgain : strings.tool.micStart;

  const sendTyped = useCallback(() => {
    if (!typed.trim()) return;
    submitTurn(typed);
    setTyped("");
  }, [typed, submitTurn]);

  return (
    <section
      id="tool"
      className="ss-tool speaking"
      data-capability="speaking-practice"
      data-operation="tool-spec"
      data-state={toolState}
      data-session={session}
      data-audio-started={audioStarted ? "true" : undefined}
      aria-label={strings.tool.region}
    >
      <div className="ss-tool-body">
        <div className="mic-cluster">
          <div className="capability-actions">
            <button
              type="button"
              className="mic primary"
              data-recording={listening ? "true" : "false"}
              aria-label={micLabel}
              onClick={startSpeaking}
              data-jtbd-action="start-speaking"
            >
              <span className="bars" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
                <i />
              </span>
              <MicIcon />
              <span className="mic-label">{micLabel}</span>
            </button>
          </div>
          <p className="ss-hint mic-hint">{strings.tool.micHint}</p>
          {listening ? (
            <p className="interim" aria-live="polite">
              {interim || strings.tool.listeningHint}
            </p>
          ) : null}
          {notice ? (
            <p className="tool-error" role="status">
              {strings.tool.errors[notice]}{" "}
              <button type="button" className="quiet-link" onClick={() => setTypedOpen(true)}>
                {strings.tool.typeInstead}
              </button>
            </p>
          ) : null}
        </div>
        <div className="settings">
          <div className="settings-row">
            <div className="ss-pair"><label className="ss-field-label" htmlFor="topic">
              {strings.tool.topicLabel}
            </label>
            <span className="ss-field-select">
              <select id="topic" data-tool-input="topic" value={topic} onChange={(event) => setTopic(event.target.value as TopicId)}>
                {TOPICS.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </span></div>
          </div>
          <div className="typed-pane">
            <div className="typed-head">
              <label className="ss-field-label" htmlFor="turn">
                {strings.tool.turnLabel}
              </label>
              <button
                type="button"
                className="quiet-link type-instead"
                data-session-toggle="typed"
                onClick={() => {
                  setTypedOpen(true);
                  document.getElementById("turn")?.focus();
                }}
              >
                {strings.tool.typeInstead}
              </button>
            </div>
            <textarea
              id="turn"
              data-tool-input="turn"
              placeholder={strings.tool.turnPlaceholder}
              rows={2}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
            <div className="send-row">
              <button type="button" className="ss-primary send" onClick={sendTyped} disabled={!typed.trim()}>
                {strings.tool.send}
              </button>
            </div>
          </div>
          <details className="ss-more">
            <summary>{strings.tool.moreOptions}</summary>
            <div className="ss-more-body">
              <div className="ss-pair">
                <label className="ss-field-label" htmlFor="voice-replies">
                  {strings.tool.repliesLabel}
                </label>
                <span className="ss-field-select">
                  <select
                    id="voice-replies"
                    data-tool-input="voice-replies"
                    value={voice}
                    onChange={(event) => setVoice(event.target.value as "on" | "off")}
                  >
                    <option value="on">{strings.tool.repliesOn}</option>
                    <option value="off">{strings.tool.repliesOff}</option>
                  </select>
                </span>
              </div>
              <p className="ss-hint">{strings.tool.turnHint}</p>
              <div className="suggest" role="group" aria-label={strings.tool.suggestAria}>
                {topicById(topic).chips.map((chip) => (
                  <button key={chip} type="button" className="quiet-link" onClick={() => submitTurn(chip)}>
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          </details>
          <div className="turns" role="log" aria-live="polite" data-tool-output aria-label={strings.tool.turnsAria}>
            {turns.length === 0 ? <p className="instruction">{strings.tool.instruction}</p> : null}
            {turns.map((turn, index) => (
              <TurnRow key={index} turn={turn} youLabel={strings.tool.you} partnerLabel={strings.tool.partner} partnerTurnLabel={strings.tool.partnerTurnAria} />
            ))}
          </div>
          {turns.length > 0 ? (
            <div className="turns-foot">
              <a
                className="quiet-link"
                download="speaking-practice-conversation.txt"
                href={`data:text/plain;charset=utf-8,${encodeURIComponent(conversationText(turns, strings.tool.you, strings.tool.partner))}`}
                data-shipsite-export="txt"
              >
                {strings.tool.download}
              </a>
              <button type="button" className="quiet-link" onClick={resetSession}>
                {strings.tool.clear}
              </button>
              <span className="ss-hint">{strings.tool.onDevice}</span>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
