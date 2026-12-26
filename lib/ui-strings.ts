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
  backToTool: "Start speaking",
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
  popularBadge: "Most popular",
  priceNoteFree: "free forever, on your device",
  comingSoon: "Coming soon — sign-in launches with the paid plans.",
  priceNoteMonthly: "billed monthly, cancel anytime",
  priceNoteYearly: "$5.83 per month, billed once a year",
  priceNotePack: "one-time purchase, credits never expire",
  cancelTitle: "Cancelling and refunds",
  cancelBody:
    "Cancel any time from your account: the next renewal stops and your access runs to the end of the period you paid for. The first payment on Pro carries a 14-day money-back promise, and an unused credit pack is refundable within 14 days. The rules in full are on the [refund policy](/refund/) page; to ask for a refund, write through the [contact form](/contact/).",
  tool: {
    region: "Practice speaking",
    micStart: "Start speaking",
    micStop: "Stop listening",
    micAgain: "Speak again",
    micHint: "Say one sentence — the partner answers",
    listeningHint: "Listening… say one sentence",
    topicLabel: "Practice topic",
    moreOptions: "More options",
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
    partnerTurnAria: "the partner's reply turn",
    examplePartnerTurnAria: "Worked example — the partner's sample reply",
    clear: "Clear conversation",
    download: "Download this conversation",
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
