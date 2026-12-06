import { Fragment } from "react";
import type { Host } from "../api/client";
import { type Step, standingSays } from "../standing";

// The counts line, "4 replied · 3 coming · 11 people", a whole part at a time: a narrow box or a large text size moves a
// whole part to the next line, and breaks inside one only when the part alone is wider than the box. The strip shows it,
// and so does the admin's tile.
export function CountsLine({ parts, className }: { parts: string[]; className: string }) {
  return (
    <span className={className}>
      {parts.map((part, at) => (
        <Fragment key={part}>
          {at > 0 && " "}
          <span className="counts-part">{at < parts.length - 1 ? `${part} ·` : part}</span>
        </Fragment>
      ))}
    </span>
  );
}

// The host's Standing, under the bar and over the card: where the invitation stands, in one line, the counts under it,
// and one next step as the one filled button (`standing.ts` holds the words). The words are a status: a screen reader
// says them again when they change.
export function Standing({ host, onStep }: { host: Host; onStep: (step: Step) => void }) {
  const { line, counts, step } = standingSays(host);
  return (
    <section className="standing" aria-label="Where you stand">
      <p role="status">
        <span className="standing-line">{line}</span>
        {counts && <CountsLine parts={counts} className="standing-counts" />}
      </p>
      {step && (
        <button type="button" className="next" onClick={() => onStep(step)}>
          {step.label}
        </button>
      )}
    </section>
  );
}
