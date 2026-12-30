"use client";

// The speaking-practice tool, as the approved first-screen comp draws it:
// scenario, mic and utterance in the left column; the script — your sentences
// with their notes and the partner's replies — in the right panel, with the
// session actions under it. Free practice runs entirely in this component:
// Web Speech recognition when the browser offers it, the typed fallback when
// it doesn't, the rule-based partner from lib/speaking-engine, and the reply
// read aloud through speechSynthesis, with a soft chime when the browser has
// no voices. Nothing is ever uploaded.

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

// The scenario select carries the tool spec's own option values and labels;
// each maps onto the engine topic that plays that conversation.
const SCENARIOS: { value: string; label: string }[] = [
  { value: "coffee", label: "Ordering coffee" },
  { value: "smalltalk", label: "Small talk" },
  { value: "interview", label: "Job interview warm-up" },
  { value: "directions", label: "Directions" },
  { value: "doctor", label: "At the doctor" },
];
const SPEC_BY_TOPIC: Record<string, string> = {
  cafe: "coffee",
  interview: "interview",
  doctor: "doctor",
  weather: "smalltalk",
  "travel-and-holidays": "directions",
};
const TOPIC_BY_SPEC: Record<string, TopicId> = {
  coffee: "cafe",
  smalltalk: "weather",
  interview: "interview",
  directions: "travel-and-holidays",
  doctor: "doctor",
};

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

export default function SpeakingPractice({
  strings,
  exampleTopic,
  exampleSentence,
}: {
  strings: Strings;
  exampleTopic: string;
  exampleSentence: string;
}) {
  const [topic, setTopic] = useState<TopicId>("cafe");
  const [voice, setVoice] = useState<"on" | "off">("on");
  const [utter, setUtter] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [phase, setPhase] = useState<Phase>("arrival");
  const [interim, setInterim] = useState("");
  const [notice, setNotice] = useState<MicNotice | null>(null);
  const [micMissed, setMicMissed] = useState(false);
  const [micDenied, setMicDenied] = useState(false);
  const caughtRef = useRef(false);
  const errorRef = useRef(false);
  const [audioStarted, setAudioStarted] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [errorFlash, setErrorFlash] = useState(false);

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
  const submitRef = useRef<(text: string, immediate?: boolean) => void>(() => {});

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
    (raw: string, immediate = false) => {
      const text = raw.trim();
      if (!text) return;
      setInterim("");
      setNotice(null);
      setErrorFlash(false);
      setMicMissed(false);
      setMicDenied(false);
      setReportOpen(false);
      const index = userTurnsRef.current;
      userTurnsRef.current += 1;
      const result = analyzeTurn(topicRef.current, text, index);
      const apply = () => {
        setTurns((prev) => [
          ...prev,
          { who: "you", text, sentences: result.sentences },
          { who: "partner", text: result.reply },
        ]);
        setPhase("answered");
        speak(result.reply);
      };
      audioContext();
      // A typed turn answers in the same tick it is sent: the engine runs on
      // this device, so no staged wait belongs between the click and the
      // result. Only a spoken turn keeps the short thinking beat.
      if (immediate) {
        apply();
        return;
      }
      setPhase("thinking");
      later(apply, THINKING_MS);
    },
    [audioContext, later, speak],
  );

  submitRef.current = submitTurn;

  // When the mic catches nothing, the retry panel names the two checks the
  // visitor can make; a denied permission is named exactly.
  const checkMic = useCallback(() => {
    const perms = (
      navigator as Navigator & {
        permissions?: { query: (d: { name: "microphone" }) => Promise<{ state: string }> };
      }
    ).permissions;
    if (!perms?.query) return;
    perms
      .query({ name: "microphone" })
      .then((status) => {
        if (status.state === "denied") setMicDenied(true);
      })
      .catch(() => {
        /* permission queries unsupported in this browser */
      });
  }, []);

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
      if (interimText) {
        caughtRef.current = true;
        setInterim(interimText);
        setMicMissed(false);
      }
      if (finalText.trim()) {
        caughtRef.current = true;
        // The final words land in the utterance field, not auto-sent: the
        // visitor checks what the mic heard, edits if needed, then sends.
        setInterim("");
        setUtter((prev) => (prev.trim() ? `${prev.trim()} ${finalText.trim()}` : finalText.trim()));
      }
    };
    rec.onerror = (event) => {
      errorRef.current = true;
      setNotice(event.error === "not-allowed" || event.error === "service-not-allowed" ? "denied" : "unavailable");
      setPhase("ready");
      document.getElementById("utter")?.focus();
    };
    rec.onend = () => {
      if (phaseRef.current !== "listening") return;
      setPhase("ready");
      if (caughtRef.current || errorRef.current) return;
      // The mic session ended without hearing anything: answer with the
      // prominent retry panel and put the typed input in focus as the
      // fallback, so the visitor never faces a dead button.
      checkMic();
      setMicMissed(true);
      document.getElementById("utter")?.focus();
    };
    return rec;
  }, [checkMic]);

  const stopListening = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      /* already stopped */
    }
    setPhase("ready");
  }, []);

  const startSpeaking = useCallback(() => {
    setErrorFlash(false);
    setNotice(null);
    setMicMissed(false);
    setMicDenied(false);
    caughtRef.current = false;
    errorRef.current = false;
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
      // No speech recognition in this browser: the mic session still starts
      // and Stop ends it, the page says plainly that transcription is
      // unavailable, and the typed pane stands ready.
      setNotice("unavailable");
      setPhase("listening");
      return;
    }
    recRef.current = rec;
    try {
      rec.start();
      setPhase("listening");
    } catch {
      setNotice("unavailable");
      setPhase("ready");
    }
  }, [audioContext, makeRecognition, speak, stopListening, turns.length]);

  const resetSession = useCallback(() => {
    runIdRef.current += 1;
    userTurnsRef.current = 0;
    setTurns([]);
    setPhase("arrival");
    setInterim("");
    setUtter("");
    setNotice(null);
    setMicMissed(false);
    setMicDenied(false);
    setReportOpen(false);
    setAudioStarted(false);
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* no synthesis here */
    }
  }, []);

  const focusTurn = useCallback(() => {
    document.getElementById("utter")?.focus();
  }, []);

  // An empty turn still answers a press: the send points at the empty
  // input and names what is missing, it never silently does nothing.
  // While the partner is thinking the send is marked not ready
  // (aria-disabled="true", greyed by the recipe's rule for that state).
  const handleSend = useCallback(() => {
    if (phase === "thinking") return;
    // A turn is the utterance — typed, or the words the mic heard.
    const text = utter.trim();
    if (!text) {
      // A press still answers: while the mic is live it ends the listening,
      // and either way it points at the input and names what is missing.
      if (phase === "listening") stopListening();
      setErrorFlash(true);
      document.getElementById("utter")?.focus();
      return;
    }
    if (phase === "listening") stopListening();
    submitTurn(text, true);
    setUtter("");
  }, [utter, submitTurn, phase, stopListening]);

  // Take back the last turn: the visitor's sentence and the partner's reply
  // leave the script, the turn counter rewinds, and the mic is ready again.
  const retryLastTurn = useCallback(() => {
    runIdRef.current += 1;
    setTurns((prev) => {
      let lastYou = -1;
      for (let i = prev.length - 1; i >= 0; i -= 1) {
        if (prev[i].who === "you") {
          lastYou = i;
          break;
        }
      }
      if (lastYou === -1) return prev;
      return prev.slice(0, lastYou);
    });
    userTurnsRef.current = Math.max(0, userTurnsRef.current - 1);
    setPhase("ready");
    setReportOpen(false);
    later(() => document.getElementById("mic")?.focus(), 80);
  }, [later]);

  // The worked example, reachable where it is used: it loads its own
  // sentence into the typed pane (topic included) and leaves the send to
  // the visitor, so the pane holds exactly what the example proves.
  const loadExample = useCallback(() => {
    setErrorFlash(false);
    if (TOPICS.some((entry) => entry.id === exampleTopic)) setTopic(exampleTopic as TopicId);
    setUtter(exampleSentence);
    later(() => document.getElementById("utter")?.focus(), 80);
  }, [exampleTopic, exampleSentence, later]);

  // Topic tiles and the worked example preset the tool through this event:
  // a tile fills the typed pane and focuses it; the example sends its exact
  // sentence through the real engine.
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ topic?: TopicId; text?: string; send?: boolean; focus?: boolean }>).detail;
      if (!detail) return;
      if (detail.topic && TOPICS.some((entry) => entry.id === detail.topic)) setTopic(detail.topic);
      if (typeof detail.text === "string") setUtter(detail.text);
      if (detail.send && detail.text?.trim()) {
        submitRef.current(detail.text, true);
        setUtter("");
      }
      if (detail.focus) later(() => document.getElementById("utter")?.focus(), 80);
    };
    window.addEventListener("ss-speaking-preset", handler);
    return () => window.removeEventListener("ss-speaking-preset", handler);
  }, [later]);

  const listening = phase === "listening";
  const busy = listening || phase === "thinking";
  const toolState = errorFlash ? "error" : busy ? "working" : turns.length > 0 ? "success" : "idle";
  const session = phase === "thinking" ? "answered" : phase;
  const hasUserTurn = turns.some((turn) => turn.who === "you");
  const micLabel = listening ? strings.tool.micStop : hasUserTurn ? strings.tool.micAgain : strings.tool.micStart;
  const hasText = Boolean(utter.trim());
  const canSend = hasText && phase !== "thinking";
  const sendLabel =
    phase === "thinking"
      ? strings.tool.sendBusy
      : listening && !hasText
        ? strings.tool.sendListening
        : hasText
          ? strings.tool.send
          : strings.tool.sendIdle;
  const counts = turns.reduce(
    (acc, turn) => {
      if (turn.who === "you") {
        for (const sentence of turn.sentences) acc[sentence.kind] += 1;
      }
      return acc;
    },
    { grammar: 0, vocabulary: 0, fluency: 0 } as { grammar: number; vocabulary: number; fluency: number },
  );

  return (
    <section
      id="tool"
      className="ss-tool speaking"
      data-capability="speaking-practice"
      data-operation="tool-spec"
      data-state={toolState}
      data-session={session}
      data-task-reason={errorFlash ? "empty-turn" : undefined}
      aria-busy={busy || undefined}
      aria-label={strings.tool.region}
    >
      <div className="ss-tool-body">
        <div className="ss-tool-main">
          <div className="ss-pair ss-pair--stack">
            <label className="ss-field-label" htmlFor="scene">
              {strings.tool.topicLabel}
            </label>
            <span className="ss-field-select">
              <select
                id="scene"
                data-tool-input="scenario"
                value={SPEC_BY_TOPIC[topic]}
                onChange={(event) => setTopic(TOPIC_BY_SPEC[event.target.value] ?? "cafe")}
              >
                {SCENARIOS.map((scenario) => (
                  <option key={scenario.value} value={scenario.value}>
                    {scenario.label}
                  </option>
                ))}
              </select>
            </span>
          </div>
          <div className="utter-row">
          <button
            type="button"
            id="mic"
            className="ss-mic"
            data-recording={listening ? "true" : "false"}
            aria-pressed={listening}
            aria-label={micLabel}
            onClick={startSpeaking}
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
          <textarea
            id="utter"
            data-tool-input="utterance"
            aria-label={strings.tool.turnLabel}
            placeholder={strings.tool.turnPlaceholder}
            rows={3}
            value={utter}
            onChange={(event) => {
              setUtter(event.target.value);
              setErrorFlash(false);
            }}
          />
          </div>
          {listening ? (
            <p className="interim" role="status" aria-live="polite">
              {interim || strings.tool.listeningHint}
            </p>
          ) : null}
          {notice ? (
            <p className="tool-error" role="status">
              {strings.tool.errors[notice]}{" "}
              <button type="button" className="quiet-link" onClick={focusTurn}>
                {strings.tool.typeInstead}
              </button>
            </p>
          ) : null}
          <div className="send-row">
            <button
              type="button"
              className="ss-primary send"
              data-jtbd-action="send-turn"
              aria-disabled={canSend ? undefined : "true"}
              onClick={handleSend}
            >
              {sendLabel}
            </button>
            <button type="button" className="quiet-link" data-shipsite-example onClick={loadExample}>
              {strings.tool.exampleTry}
            </button>
          </div>
        </div>
        <div className="ss-script">
          <p className="ss-hint mic-hint">{strings.tool.micHint}</p>
          {phase === "thinking" ? (
            <p className="working-line" role="status">
              {strings.tool.working}
            </p>
          ) : null}
          <div className="turns" role="log" aria-live="polite" data-tool-output aria-label={strings.tool.turnsAria}>
            {errorFlash || micMissed ? (
              <div className="retry-panel" role="status">
                <p className="tool-error">{strings.tool.errors.noCatch}</p>
                {micMissed ? (
                  <p className="ss-hint">
                    {micDenied ? strings.tool.errors.denied : strings.tool.micCheck}
                  </p>
                ) : null}
                <button type="button" className="retry-mic" onClick={startSpeaking}>
                  {strings.tool.micRetry}
                </button>
              </div>
            ) : turns.length === 0 && !reportOpen ? (
              <p className="instruction">{strings.tool.instruction}</p>
            ) : null}
            {turns.length > 0 ? (
              <p className="script-scene ss-hint">
                {strings.tool.reportScene}: {topicById(topic).label}
              </p>
            ) : null}
            {turns.map((turn, index) => (
              <TurnRow
                key={index}
                turn={turn}
                youLabel={strings.tool.you}
                partnerLabel={strings.tool.partner}
                partnerTurnLabel={strings.tool.partnerTurnAria}
              />
            ))}
            {reportOpen ? (
              <div className="report-panel" data-report>
                <h3>{strings.tool.reportTitle}</h3>
                <p className="report-scene">
                  {strings.tool.reportScene}: {topicById(topic).label}
                </p>
                <ul className="report-counts">
                  <li>
                    {strings.tool.reportGrammar}: {counts.grammar}
                  </li>
                  <li>
                    {strings.tool.reportVocab}: {counts.vocabulary}
                  </li>
                  <li>
                    {strings.tool.reportPron}: {counts.fluency}
                  </li>
                </ul>
                <button type="button" className="quiet-link" onClick={() => setReportOpen(false)}>
                  {strings.tool.reportClose}
                </button>
              </div>
            ) : null}
          </div>
          {turns.length > 0 ? (
            <div className="ss-session" role="group" aria-label={strings.tool.sessionAria}>
              <button type="button" className="quiet-link" onClick={resetSession}>
                {strings.tool.restart}
              </button>
              <button type="button" className="ss-secondary report" data-jtbd-action="session-report" onClick={() => setReportOpen(true)}>
                {strings.tool.report}
              </button>
              <a
                className="quiet-link"
                download="speaking-practice-conversation.txt"
                href={`data:text/plain;charset=utf-8,${encodeURIComponent(conversationText(turns, strings.tool.you, strings.tool.partner))}`}
                data-shipsite-export="txt"
              >
                {strings.tool.download}
              </a>
            </div>
          ) : null}
          <p className="on-device ss-hint">{strings.tool.onDevice}</p>
        </div>
      </div>
      <details className="ss-more">
        <summary>{strings.tool.moreOptions}</summary>
        <div className="ss-more-body">
          <div className="ss-pair">
            <button
              type="button"
              className="quiet-link"
              onClick={retryLastTurn}
              disabled={turns.length === 0}
            >
              {strings.tool.retry}
            </button>
          </div>
          <div className="ss-pair">
            <label className="ss-field-label" htmlFor="voice-replies">
              {strings.tool.repliesLabel}
            </label>
            <span className="ss-field-select">
              <select
                id="voice-replies"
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
              <button key={chip} type="button" className="quiet-link" onClick={() => submitTurn(chip, true)}>
                {chip}
              </button>
            ))}
          </div>
        </div>
      </details>
    </section>
  );
}
