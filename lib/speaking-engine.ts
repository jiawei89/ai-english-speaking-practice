// The free on-device conversation partner. It reads the visitor's turn, marks the
// problem words, writes one note per sentence (the fix plus a short why), and
// composes the partner's next reply. Pure TypeScript on purpose: the page renders
// its real output for the worked example on the server, and the tool in the
// visitor's browser runs this same code — free practice never leaves the device.

export type TopicId =
  | "cafe"
  | "interview"
  | "doctor"
  | "introduce-yourself"
  | "weather"
  | "travel-and-holidays"
  | "exams-and-tests"
  | "presentations-and-meetings"
  | "shopping-and-money";

export type WordMark = { find: string; replace: string };

export type SentenceNote = {
  sentence: string;
  marks: WordMark[];
  note: string;
  kind: "grammar" | "vocabulary" | "fluency";
};

export type TurnResult = {
  reply: string;
  sentences: SentenceNote[];
};

export type Topic = {
  id: TopicId;
  label: string;
  greeting: string;
  chips: string[];
};

export const TOPICS: Topic[] = [
  {
    id: "cafe",
    label: "Ordering at a cafe",
    greeting: "Welcome in! I'll take your order today — what can I get started for you?",
    chips: ["A table for two, please.", "What do you recommend?", "Could I see the menu?"],
  },
  {
    id: "interview",
    label: "Job interview",
    greeting: "Thanks for coming in today. This interview starts simply: tell me a little about your background.",
    chips: [
      "I have three years of experience.",
      "Let me tell you about a project I led.",
      "I'm looking for a new challenge.",
    ],
  },
  {
    id: "doctor",
    label: "Visit to the doctor",
    greeting: "Good morning — come in and take a seat. What brings you in today?",
    chips: ["I've had a sore throat since Monday.", "I need to book a check-up.", "It hurts when I swallow."],
  },
  {
    id: "introduce-yourself",
    label: "Introduce yourself",
    greeting:
      "Hi! I'm your practice partner. Say one sentence about yourself and I'll reply with a note on each line.",
    chips: ["Nice to meet you too!", "I work as a designer.", "Where are you from?"],
  },
  {
    id: "weather",
    label: "Small talk about weather",
    greeting: "Cold this morning, isn't it? What's the weather like where you are?",
    chips: ["It's been raining all week.", "I love hot summer days.", "The forecast says snow tomorrow."],
  },
  {
    id: "travel-and-holidays",
    label: "Travel and holidays",
    greeting: "You've just landed in a new city — where are you off to first?",
    chips: ["I want to visit the old town.", "How much is a ticket to the museum?", "I booked my flights last night."],
  },
  {
    id: "exams-and-tests",
    label: "Exams and tests",
    greeting: "Welcome to your speaking exam. Part one: introduce yourself to the examiner.",
    chips: ["I have been studying English for five years.", "My favourite subject is history.", "I would like to work abroad after graduating."],
  },
  {
    id: "presentations-and-meetings",
    label: "Presentations and meetings",
    greeting: "Everyone is here — shall we start with your update?",
    chips: ["Let me share my screen.", "Sales went up by ten percent this quarter.", "Could we schedule a follow-up meeting?"],
  },
  {
    id: "shopping-and-money",
    label: "Shopping and money",
    greeting: "Hello! Are you looking for anything in particular today?",
    chips: ["Do you have this in a medium?", "How much does this cost?", "I would like to return this jumper, please."],
  },
];

export function topicById(id: string | undefined): Topic {
  return TOPICS.find((topic) => topic.id === id) ?? TOPICS[0];
}

const THIRD_SINGULAR: Record<string, string> = {
  go: "goes",
  do: "does",
  watch: "watches",
  study: "studies",
  say: "says",
};

const IRREGULAR_PAST: Record<string, string> = {
  go: "went",
  see: "saw",
  come: "came",
  take: "took",
  eat: "ate",
  buy: "bought",
  get: "got",
  meet: "met",
  leave: "left",
  have: "had",
  say: "said",
  think: "thought",
  find: "found",
  tell: "told",
  write: "wrote",
  make: "made",
};

/** Simple past → past participle, for the “have/has/had + went” slip. */
const PERFECT_PARTICIPLE: Record<string, string> = {
  went: "gone",
  saw: "seen",
  came: "come",
  ate: "eaten",
  took: "taken",
  wrote: "written",
  spoke: "spoken",
  gave: "given",
  drove: "driven",
  broke: "broken",
  forgot: "forgotten",
  fell: "fallen",
  did: "done",
};

const STRONGER_WORD: Record<string, string> = {
  good: "enjoyable",
  nice: "pleasant",
  bad: "poor",
  big: "significant",
  small: "minor",
  interesting: "fascinating",
  things: "details",
  stuff: "materials",
};

const TIME_MARKER =
  /\b(yesterday|ago|last (?:week|month|year|night|monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/i;

type Fix = { find: string; replace: string; why: string; start: number };

/** "worked" → "work", "studied" → "study", "stopped" → "stop". */
function baseVerb(past: string): string {
  const lower = past.toLowerCase();
  const known: Record<string, string> = {
    used: "use",
    played: "play",
    worked: "work",
    asked: "ask",
    needed: "need",
    wanted: "want",
    lived: "live",
    moved: "move",
    decided: "decide",
    finished: "finish",
    talked: "talk",
    walked: "walk",
    helped: "help",
    called: "call",
    replied: "reply",
    liked: "like",
    looked: "look",
  };
  if (known[lower]) return known[lower];
  if (lower.endsWith("ied")) return `${lower.slice(0, -3)}y`;
  if (/([bdgmnprt])\1ed$/.test(lower)) return lower.slice(0, -4);
  if (lower.length > 4 && lower.endsWith("ed")) return lower.slice(0, -2);
  return lower.replace(/e?d$/, "");
}

/** "ask" → "asked", "study" → "studied", "move" → "moved". */
function edForm(verb: string): string {
  const lower = verb.toLowerCase();
  if (/[^aeiou]y$/.test(lower)) return `${lower.slice(0, -1)}ied`;
  if (/e$/.test(lower)) return `${lower}d`;
  return `${lower}ed`;
}

const PAST_SUBJECT = "(?:I|we|they|you|he|she)";
const PAST_VERBS_IRREG = Object.keys(IRREGULAR_PAST)
  .filter((verb) => verb !== "have" && verb !== "say")
  .join("|");
const PAST_VERBS_REG =
  "ask|work|play|watch|talk|walk|call|want|need|look|help|move|stay|arrive|finish|decide|reply|happen|open|answer|join|start";

/** When the sentence names a past time, base-form verbs with a subject are tense slips. */
function pastFixes(sentence: string): Fix[] {
  const timeMatch = TIME_MARKER.exec(sentence);
  if (!timeMatch) return [];
  const timeWord = timeMatch[0];
  const why = `“${timeWord}” puts the action in the past`;
  const fixes: Fix[] = [];
  const collect = (pattern: RegExp, toPast: (verb: string) => string) => {
    const re = new RegExp(pattern.source, pattern.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(sentence)) !== null) {
      const verb = m[2].toLowerCase();
      const replace = `${m[1]} ${toPast(verb)}`;
      if (replace.toLowerCase() === m[0].toLowerCase()) continue;
      fixes.push({ find: m[0], replace, why, start: m.index });
      if (fixes.length >= 3) return;
    }
  };
  collect(new RegExp(`\\b(${PAST_SUBJECT})\\s+(${PAST_VERBS_IRREG})\\b`, "gi"), (verb) => IRREGULAR_PAST[verb]);
  collect(new RegExp(`\\b(${PAST_SUBJECT}|people|students|managers)\\s+(${PAST_VERBS_REG})\\b`, "gi"), edForm);
  return fixes.sort((a, b) => a.start - b.start).slice(0, 3);
}

type RegexRule = {
  re: RegExp;
  kind: "grammar" | "vocabulary";
  fix: (m: RegExpExecArray) => { replace: string; why: string } | null;
};

const RULES: RegexRule[] = [
  {
    re: /\bI\s+from\b/gi,
    kind: "grammar",
    fix: () => ({ replace: "I'm from", why: "the verb “be” doesn't drop in English" }),
  },
  {
    re: /\bI\s+(?:is|are)\b/gi,
    kind: "grammar",
    fix: () => ({ replace: "I am", why: "“I” always takes “am”" }),
  },
  {
    re: /\bI\s+am\s+agree\b/gi,
    kind: "grammar",
    fix: () => ({ replace: "I agree", why: "“agree” is already a verb" }),
  },
  {
    re: /\b(he|she|it)\s+have\b/gi,
    kind: "grammar",
    fix: (m) => ({ replace: `${m[1]} has`, why: "he/she/it takes “has”" }),
  },
  {
    re: /\b(he|she|it)\s+(work|live|want|need|like|come|make|take|know|say|think|play|study|watch|speak|go|do)\b/gi,
    kind: "grammar",
    fix: (m) => {
      const verb = m[2].toLowerCase();
      return { replace: `${m[1]} ${THIRD_SINGULAR[verb] ?? `${verb}s`}`, why: "add “-s” to the verb for he/she/it" };
    },
  },
  {
    re: /\ba\s+([aeiou][a-z]*)/gi,
    kind: "grammar",
    fix: (m) => {
      const word = m[1].toLowerCase();
      // "a useful / a university / a one-time" are correct — the letter is not the sound.
      if (/^u/.test(word) || /^one/.test(word)) return null;
      return { replace: `an ${m[1]}`, why: "use “an” before a vowel sound" };
    },
  },
  {
    re: /\bdid\s+(?:n't|not)?\s*(\w+ed)\b/gi,
    kind: "grammar",
    fix: (m) => ({ replace: `did ${baseVerb(m[1])}`, why: "after “did”, use the base form of the verb" }),
  },
  {
    // "I have went" / "she has saw": after have/has/had English needs the
    // past participle, not another simple past.
    re: /\b(have|has|had)\s+(went|saw|came|ate|took|wrote|spoke|gave|drove|broke|forgot|fell|did)\b/gi,
    kind: "grammar",
    fix: (m) => {
      const participle = PERFECT_PARTICIPLE[m[2].toLowerCase()];
      if (!participle) return null;
      return {
        replace: `${m[1]} ${participle}`,
        why: `after “${m[1].toLowerCase()}”, use the past participle (“${participle}”), not the simple past`,
      };
    },
  },
  {
    re: /\bmore\s+(better|worse|bigger|easier|harder|faster|slower)\b/gi,
    kind: "grammar",
    fix: (m) => ({ replace: m[1], why: "short adjectives compare on their own" }),
  },
  {
    re: /\bdiscuss\s+about\b/gi,
    kind: "grammar",
    fix: () => ({ replace: "discuss", why: "“discuss” already covers “about”" }),
  },
  {
    re: /\bexplain\s+me\b/gi,
    kind: "grammar",
    fix: () => ({ replace: "explain to me", why: "“explain” takes “to”: “explain to me”" }),
  },
  {
    re: /\b(am|is|are)\s+(teacher|engineer|designer|doctor|student|nurse|manager|developer|waiter|driver)\b/gi,
    kind: "grammar",
    fix: (m) => ({ replace: `${m[1]} a ${m[2]}`, why: "a job title takes an article: “a teacher”" }),
  },
  {
    re: /\bas\s+(designer|teacher|engineer|doctor|nurse|manager|developer|waiter|driver)\b/gi,
    kind: "grammar",
    fix: (m) => ({ replace: `as a ${m[1]}`, why: "a job title takes an article" }),
  },
  {
    re: /\bvery\s+(good|bad|big|small|nice|interesting|important)\b/gi,
    kind: "vocabulary",
    fix: (m) => ({
      replace: STRONGER_WORD[m[2].toLowerCase()] ?? m[2],
      why: `a stronger adjective lands better than “very ${m[2]}”`,
    }),
  },
];

/** Up to two words of tail after the find, so the note quotes a readable phrase. */
function tailWords(sentence: string, start: number, findText: string): string {
  const after = sentence.slice(start + findText.length);
  const m = /^\s+([A-Za-z']+(?:\s+[A-Za-z']+)?)/.exec(after);
  return m ? ` ${m[1]}` : "";
}

function fillerNote(sentence: string): { note: string; kind: "vocabulary" } | null {
  const m = /\b(good|nice|bad|things|stuff)\b/i.exec(sentence);
  if (!m) return null;
  const word = m[1].toLowerCase();
  const stronger = STRONGER_WORD[word];
  if (!stronger) return null;
  return {
    note: `“${word}” is safe but plain — here, “${stronger}” usually sounds more natural.`,
    kind: "vocabulary",
  };
}

function cleanNote(sentence: string, words: number): { note: string; kind: "fluency" } {
  if (/\bwould like\b/i.test(sentence)) {
    return {
      note: "Grammatically correct and polite; “I'd like” is the natural spoken contraction.",
      kind: "fluency",
    };
  }
  if (/\w+ed\b/.test(sentence)) {
    return { note: "Clear past tense — keep the “-ed” ending audible when you say it aloud.", kind: "fluency" };
  }
  if (words >= 8) {
    return { note: "Clean and easy to follow — a full sentence with a clear end.", kind: "fluency" };
  }
  return { note: "Short and clear — add one detail (when, where, or why) to keep the exchange going.", kind: "fluency" };
}

/** Recognizers hand back a bracketed placeholder when a word didn't come
 *  through. That gap is a pronunciation problem to practise, not a grammar
 *  slip, so the note flags it instead of guessing at a fix. */
const UNCLEAR = /\[\s*(?:unclear|inaudible|crosstalk|unintelligible)[^\]]*\]/i;

function unclearNote(sentence: string): string | null {
  const m = UNCLEAR.exec(sentence);
  if (!m) return null;
  return `“${m[0]}” — that word didn't come through. Say it once more, a little slower, and listen back: that is the pronunciation to work on.`;
}

function analyzeSentence(sentence: string): SentenceNote {
  const trimmed = sentence.trim();
  const fixes: Fix[] = pastFixes(trimmed);
  for (const rule of RULES) {
    const re = new RegExp(rule.re.source, rule.re.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(trimmed)) !== null) {
      const out = rule.fix(m);
      if (!out) break;
      const at = m.index;
      if (out.replace.toLowerCase() !== m[0].toLowerCase() && !fixes.some((f) => f.start === at)) {
        fixes.push({ find: m[0], replace: out.replace, why: out.why, start: at });
      }
      if (fixes.length >= 3) break;
    }
    if (fixes.length >= 3) break;
  }
  fixes.sort((a, b) => a.start - b.start);

  const words = trimmed.split(/\s+/).filter(Boolean).length;
  const unclear = unclearNote(trimmed);
  let note: string;
  let kind: SentenceNote["kind"];
  if (unclear) {
    // The transcript itself lost a word, so grammar marks on it would be noise.
    note = unclear;
    kind = "fluency";
  } else if (fixes.length) {
    const primary = fixes[0];
    const tail = tailWords(trimmed, primary.start, primary.find);
    const others = fixes
      .slice(1)
      .map((f) => `“${f.find}${tailWords(trimmed, f.start, f.find)}” → “${f.replace}${tailWords(trimmed, f.start, f.find)}”`);
    note = `“${primary.find}${tail}” → “${primary.replace}${tail}” — ${primary.why}`;
    if (others.length) note += `; also ${others.join(" and ")}`;
    kind = "grammar";
  } else if (!/[.!?]['”)]?$/.test(trimmed)) {
    note = "Add a full stop or question mark so the listener hears where the sentence ends.";
    kind = "fluency";
  } else if (fillerNote(trimmed)) {
    const filler = fillerNote(trimmed)!;
    note = filler.note;
    kind = filler.kind;
  } else {
    const clean = cleanNote(trimmed, words);
    note = clean.note;
    kind = clean.kind;
  }

  return {
    sentence: trimmed,
    marks: unclear ? [] : fixes.map((f) => ({ find: f.find, replace: f.replace })),
    note,
    kind,
  };
}

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

const OPENERS: Record<string, string[]> = {
  "introduce-yourself": [
    "Nice to meet you!",
    "Great to hear that.",
    "Thanks for telling me.",
    "Good to know.",
  ],
  cafe: ["Certainly.", "Good choice.", "Of course — one moment.", "Coming right up."],
  doctor: ["Let me make a note of that.", "I see — thanks for telling me.", "Right, let's have a look.", "That sounds uncomfortable."],
  interview: [
    "In an interview, that's a strong answer.",
    "Thank you — interviewers look for exactly that kind of detail.",
    "Good: that's the kind of answer interviewers remember.",
    "That lands well in an interview.",
  ],
  weather: [
    "I know exactly what you mean.",
    "Same on my side of town.",
    "That sounds typical for the season.",
    "I heard about that on the news.",
  ],
};

const FOLLOWUPS: Record<string, string[]> = {
  "introduce-yourself": [
    "What do you enjoy doing in your free time?",
    "How long have you done that?",
    "What brought you here today?",
    "Could you tell me a little more about it?",
  ],
  cafe: [
    "Will you have anything to eat with that?",
    "Is that for here or to go?",
    "Can I get you anything else?",
    "Would you like to hear today's specials?",
  ],
  doctor: [
    "How long has this been going on?",
    "Are you taking any medication at the moment?",
    "Any other symptoms I should know about?",
    "Shall I book a follow-up appointment?",
  ],
  interview: [
    "Can you describe a challenge you solved at work?",
    "What would your colleagues say about you?",
    "Where do you see yourself in two years?",
    "Could you give me a concrete example?",
  ],
  weather: [
    "Do you prefer warm or cold seasons?",
    "What's the forecast for tomorrow, as far as you know?",
    "Does the weather change how you plan your day?",
    "Is it usually like this at this time of year?",
  ],
};

/** The partner's next line: an opener that picks up what was said, then a follow-up question. */
export function partnerReply(topic: TopicId, turn: string, turnIndex: number): string {
  const clean = turn.trim().toLowerCase();
  const openers = OPENERS[topic] ?? OPENERS.weather;
  let opener = openers[hash(clean) % openers.length];
  if (topic === "cafe") {
    const item = /\b(coffee|tea|juice|water|latte|sandwich|salad|cake)\b/i.exec(turn);
    if (item) opener = `One ${item[1].toLowerCase()} coming right up.`;
    else if (/\btable\b/i.test(turn)) opener = "A table for two — of course, right this way.";
    else if (/\bmenu|recommend\b/i.test(turn)) opener = "Today's special is the grilled fish — very popular.";
  }
  if (topic === "introduce-yourself" && /\bnice to meet you\b/i.test(clean)) opener = "Nice to meet you too!";
  const followups = FOLLOWUPS[topic] ?? FOLLOWUPS.weather;
  const followup = followups[turnIndex % followups.length];
  return `${opener} ${followup}`;
}

export function splitSentences(turn: string): string[] {
  const parts = turn
    .trim()
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts;
}

/** One turn → the partner's reply plus one note per sentence, computed on the device. */
export function analyzeTurn(topicId: string, turn: string, turnIndex: number): TurnResult {
  const sentences = splitSentences(turn);
  return {
    reply: partnerReply(topicById(topicId).id, turn, turnIndex),
    sentences: (sentences.length ? sentences : [turn.trim()]).filter(Boolean).map(analyzeSentence),
  };
}
