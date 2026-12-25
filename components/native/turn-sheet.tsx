// Shared renderer for one practice turn: the visitor's sentence with the
// problem words marked and its note underneath, or the partner's reply.
// The live tool renders its turns with it, and the page renders the worked
// example through the same component on the server, so both show the
// engine's real output in the same shape.

export type TurnSentence = {
  sentence: string;
  marks: { find: string; replace: string }[];
  note: string;
  kind: "grammar" | "vocabulary" | "fluency";
};

export type Turn =
  | { who: "you"; text: string; sentences: TurnSentence[] }
  | { who: "partner"; text: string };

export function MarkedSentence({ sentence, marks }: { sentence: string; marks: { find: string }[] }) {
  if (!marks.length) return <>{sentence}</>;
  let parts: Array<string | { mark: string }> = [sentence];
  for (const mark of marks) {
    const next: Array<string | { mark: string }> = [];
    for (const part of parts) {
      if (typeof part !== "string") {
        next.push(part);
        continue;
      }
      const index = part.toLowerCase().indexOf(mark.find.toLowerCase());
      if (index === -1) {
        next.push(part);
        continue;
      }
      next.push(
        part.slice(0, index),
        { mark: part.slice(index, index + mark.find.length) },
        part.slice(index + mark.find.length),
      );
    }
    parts = next;
  }
  return (
    <>
      {parts.map((part, index) =>
        typeof part === "string" ? (
          <span key={index}>{part}</span>
        ) : (
          <mark key={index}>{part.mark}</mark>
        ),
      )}
    </>
  );
}

export function TurnRow({
  turn,
  youLabel,
  partnerLabel,
  partnerTurnLabel,
}: {
  turn: Turn;
  youLabel: string;
  partnerLabel: string;
  partnerTurnLabel?: string;
}) {
  if (turn.who === "partner") {
    return (
      // tabIndex=-1 turns the partner's reply into a focus target so someone
      // following the conversation by keyboard or screen reader can jump to it.
      <div
        className="turn turn--ai"
        role="group"
        aria-label={partnerTurnLabel ?? "the partner's reply turn"}
        tabIndex={-1}
      >
        <strong className="who">{partnerLabel}</strong>
        <p className="turn-text">{turn.text}</p>
      </div>
    );
  }
  return (
    <div className="turn turn--me">
      <strong className="who">{youLabel}</strong>
      {turn.sentences.map((sentence, index) => (
        <div className="sentence" key={index}>
          <p className="turn-text">
            <MarkedSentence sentence={sentence.sentence} marks={sentence.marks} />
          </p>
          <p className="note">{sentence.note}</p>
        </div>
      ))}
    </div>
  );
}
