// Every word the site's own code writes for a visitor — chrome labels, tool
// labels, states, errors — comes from this module by key. Pages pass
// uiStringsFor(language) into client components as props; the components
// never hardcode copy and never import lib/site-config.

const en = {
  skip: "Skip to content",
  menu: "Menu",
  menuClose: "Close menu",
  contact: "Contact",
  rights: "All rights reserved.",
  heroHint: "Free, no sign-up — press the microphone and talk.",
  faqTitle: "Frequently asked questions",
  backToTool: "Start speaking now",
  lastUpdated: "Last updated",
  tocAria: "On this page",
  contactTitle: "Message the owner",
  contactEmail: "Your email (for the reply)",
  contactMessage: "Your message",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactStored: "Message stored. The owner reads every message.",
  contactError: "The message could not be stored just now. Please try again.",
  readyLine: "Ready to say a sentence? Open the practice tool — free, no sign-up, nothing to install.",
  startFree: "Start free practice",
  billingAria: "Billing period",
  billingMonthly: "Monthly",
  billingYearly: "Yearly",
  popularBadge: "Recommended",
  packSoonNote:
    "Packs go on sale with the paid plans — the questions below cover what a pack's 130 generations include and how refunds work.",
  priceNoteFree: "free forever, in your browser",
  proActionLabel: "Start Pro",
  packActionLabel: "Buy the credit pack",
  packPriceNote: "one-time purchase",
  tableChecked: "Prices and allowances checked",
  comingSoon: "Coming soon — sign-in launches with the paid plans.",
  priceNoteMonthly: "billed monthly, cancel anytime",
  priceNoteYearly: "$5.83 per month, billed $70 yearly",
  billingSaveNote: "Yearly billing saves $14 a year.",
  cancelTitle: "Cancelling and refunds",
  cancelBody:
    "Cancel any time from your account: the next renewal stops and your access runs to the end of the period you paid for. The first payment on Pro carries a 14-day money-back promise, and an unused credit pack is refundable within 14 days. The rules in full are on the [refund policy](/refund/) page; to ask for a refund, write through the [contact form](/contact/).",
  tool: {
    region: "Practice speaking",
    micStart: "Speak your turn",
    micStop: "Stop listening",
    micAgain: "Speak your turn",
    micHint: "Your sentence and its correction appear here, turn by turn.",
    listeningHint: "Listening — press to stop.",
    topicLabel: "Choose a scene",
    moreOptions: "More options",
    repliesLabel: "Replies",
    repliesOn: "On",
    repliesOff: "Off",
    turnLabel: "Your turn — speak or type one sentence",
    turnPlaceholder: "Say it out loud, or type it here…",
    typeInstead: "or type instead",
    send: "Send this turn",
    sendIdle: "Say or type one sentence first",
    sendBusy: "Sending…",
    turnHint: "You'll hear the reply read aloud.",
    instruction: "Pick a scene, then speak or type your first sentence. Your partner answers out loud, and the correction for what you said appears right here.",
    turnsAria: "Conversation with feedback",
    suggestAria: "Sentences you could say",
    you: "You said",
    partner: "Partner",
    partnerTurnAria: "the partner's reply turn",
    examplePartnerTurnAria: "Worked example — the partner's sample reply",
    retry: "Retry this turn",
    restart: "Restart the scene",
    report: "Finish session and get report",
    reportTitle: "Feedback report",
    reportScene: "Scene",
    reportGrammar: "Grammar fixes",
    reportVocab: "Vocabulary upgrades",
    reportPron: "Pronunciation notes",
    reportClose: "Back to the conversation",
    sessionAria: "Session controls",
    clear: "Clear conversation",
    download: "Download this conversation",
    onDevice: "Your browser transcribes your voice — this site never receives your audio.",
    working: "The partner is replying…",
    errors: {
      unavailable: "Speech recognition isn't available in this browser — type instead and the partner answers the same way.",
      denied: "The microphone is blocked for this page. Allow it in the address bar, or type instead.",
      noCatch: "I didn't catch that — say or type one sentence and send it again.",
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
