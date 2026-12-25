// Every word the site's own code writes for a visitor — chrome labels, tool
// labels, states, errors — comes from this module by key. Pages pass
// uiStringsFor(language) into client components as props; the components
// never hardcode copy and never import lib/site-config.

const en = {
  skip: "Skip to content",
  menu: "Menu",
  menuClose: "Close menu",
  tool: {
    region: "Practice speaking",
    micStart: "Start speaking",
    micStop: "Stop listening",
    micAgain: "Speak again",
    micHint: "Say one sentence — the partner answers",
    listeningHint: "Listening… say one sentence",
    topicLabel: "Practice topic",
    repliesLabel: "Replies",
    repliesOn: "On",
    repliesOff: "Off",
    turnLabel: "Type what you would say",
    turnPlaceholder: "Type what you would say...",
    typeInstead: "Type instead",
    send: "Send",
    turnHint: "You'll hear the reply read aloud.",
    instruction: "Press Start speaking, or type your first sentence — the partner replies and notes every line.",
    turnsAria: "Conversation with feedback",
    suggestAria: "Sentences you could say",
    you: "You",
    partner: "Partner",
    clear: "Clear conversation",
    onDevice: "Everything runs on your device — nothing is uploaded.",
    working: "The partner is replying…",
    errors: {
      unavailable: "Speech recognition isn't available in this browser — type instead and the partner answers the same way.",
      denied: "The microphone is blocked for this page. Allow it in the address bar, or type instead.",
    },
    sample: {
      caption: "A corrected turn, produced by the tool on this page",
      try: "Try this example",
    },
  },
} as const;

export type Strings = typeof en;

const catalogs: Record<string, Strings | undefined> = { en };

export function uiStringsFor(language: string): Strings {
  return catalogs[language] ?? en;
}
