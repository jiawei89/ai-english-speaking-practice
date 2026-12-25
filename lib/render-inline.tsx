import type { ReactNode } from "react";

// The site's one copy renderer. The approved copy bodies carry
// [label](href) markdown links and **bold** spans; every frozen prose field a
// page prints goes through renderCopy, which turns each into a real anchor or
// a <strong> and leaves every other character untouched.

export function renderInline(text: string, keyPrefix = "md"): ReactNode[] {
  const parts: ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let index = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push(
      <a key={`${keyPrefix}-${index++}`} href={match[2]}>
        {match[1]}
      </a>,
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

// renderCopy: links and **bold**, in one pass over a simple token grammar.
export function renderCopy(text: string, keyPrefix = "copy"): ReactNode[] {
  const parts: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let index = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    if (match[1] !== undefined) {
      parts.push(<strong key={`${keyPrefix}-b-${index++}`}>{match[1]}</strong>);
    } else {
      parts.push(
        <a key={`${keyPrefix}-a-${index++}`} href={match[3]}>
          {match[2]}
        </a>,
      );
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
