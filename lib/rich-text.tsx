// The minimal formatting members can use (decided 2026-11-25): **bold**,
// *italics*, links and line breaks. Nothing else. The text is turned into
// React elements, never into HTML, so nothing a member types can inject
// markup or scripts.

import { Fragment, type ReactNode } from "react";

const URL_PATTERN = /https?:\/\/[^\s<>"]+/g;
// Trailing punctuation is usually the sentence's, not the link's.
const TRAILING = /[.,;:!?)\]»”'"]+$/;

function inline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const start = match.index ?? 0;
    let url = match[0];
    const trail = url.match(TRAILING)?.[0] ?? "";
    url = url.slice(0, url.length - trail.length);
    nodes.push(...emphasis(text.slice(last, start), `${keyPrefix}-t${i}`));
    nodes.push(
      <a
        key={`${keyPrefix}-a${i}`}
        href={url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="break-words text-primary underline underline-offset-2"
      >
        {url}
      </a>,
    );
    last = start + url.length;
    i++;
  }
  nodes.push(...emphasis(text.slice(last), `${keyPrefix}-t${i}`));
  return nodes;
}

// **bold** first, then *italics* inside what's left.
function emphasis(text: string, keyPrefix: string): ReactNode[] {
  return text.split(/(\*\*[^*\n]+\*\*)/g).flatMap((part, i) => {
    if (/^\*\*[^*\n]+\*\*$/.test(part)) {
      return [<strong key={`${keyPrefix}-b${i}`}>{part.slice(2, -2)}</strong>];
    }
    return part.split(/(\*[^*\n]+\*)/g).map((piece, j) =>
      /^\*[^*\n]+\*$/.test(piece) ? (
        <em key={`${keyPrefix}-i${i}-${j}`}>{piece.slice(1, -1)}</em>
      ) : (
        <Fragment key={`${keyPrefix}-s${i}-${j}`}>{piece}</Fragment>
      ),
    );
  });
}

// Blank lines separate paragraphs; single line breaks are kept.
export function RichText({ text, className = "" }: { text: string; className?: string }) {
  const paragraphs = text.trim().split(/\n\s*\n/);
  return (
    <div className={`flex flex-col gap-2 break-words ${className}`}>
      {paragraphs.map((paragraph, p) => (
        <p key={p}>
          {paragraph.split("\n").map((line, l) => (
            <Fragment key={l}>
              {l > 0 && <br />}
              {inline(line, `${p}-${l}`)}
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  );
}
