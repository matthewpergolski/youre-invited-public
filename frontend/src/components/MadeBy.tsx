import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import type { FeedbackNote } from "../api/client";
import { useTheme } from "../themes";
import { FeedbackForm } from "./FeedbackForm";
import type { Panel } from "./HostBar";

// A small mascot (the turkey, in Thanksgiving) with what it says over it: one saying, or several in turn, each for
// `every` milliseconds. It is for the eye only.
export function Turkey({
  art,
  says,
  every = 3000,
  className = "",
}: {
  art: ReactNode;
  says: string | string[];
  every?: number;
  className?: string;
}) {
  const sayings = typeof says === "string" ? [says] : says;
  const [nth, setNth] = useState(0);
  useEffect(() => {
    if (sayings.length < 2) return;
    const turn = setInterval(() => setNth((now) => now + 1), every);
    return () => clearInterval(turn);
  }, [sayings.length, every]);
  if (!art) return null;
  return (
    <span className={`mini-turkey ${className}`.trim()} aria-hidden="true">
      <span className="speech">{sayings[nth % sayings.length]}</span>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        {art}
      </svg>
    </span>
  );
}

// What "Watch the flight again" does: the page loads again, with the flight. The practice page plays it in place, so
// that its made-up invitation stays.
export const FlightAgain = createContext(() => window.location.assign("/?flight=1"));

function MakerLine() {
  return (
    <p className="made-by">
      Built by{" "}
      <a href="https://pergolski.vercel.app/" target="_blank" rel="noopener noreferrer">
        Matt Pergolski
      </a>
    </p>
  );
}

// The foot of a page with no theme: the feedback door and who made it, with no flight and no mascots.
export function PlainFoot() {
  return (
    <footer className="card-foot">
      <div className="feedback-foot">
        <FeedbackForm openLabel="Submit feedback" />
      </div>
      <div className="made-by-row">
        <MakerLine />
      </div>
    </footer>
  );
}

// The foot of the card: who made it, between the theme's two small mascots, which take turns to speak.
// Above the maker's line: one quiet feedback door for guest and host (same label). Host mode can pass the open
// panel and a send hook so Links stays current.
export function MadeBy({
  feedbackPanel = null,
  onFeedback,
  hostDoor = false,
}: {
  feedbackPanel?: Panel | null;
  onFeedback?: (note: FeedbackNote) => void;
  hostDoor?: boolean;
}) {
  const [left, right] = useTheme().maker;
  const flyAgain = useContext(FlightAgain);
  return (
    <footer className="card-foot">
      {/* The flight plays once for each invitation in a browser; this plays it once more. The page's styles hide it from a person
          who asked for less motion, who gets no flight. */}
      <p className="replay-line">
        <button type="button" className="replay" onClick={flyAgain}>
          Watch the flight again
        </button>
      </p>
      <div className="feedback-foot">
        <FeedbackForm openLabel="Submit feedback" panel={hostDoor ? feedbackPanel : null} guestDoor={!hostDoor} onSent={onFeedback} />
      </div>
      <div className="made-by-row">
        <Turkey art={left.art} says={left.says} />
        <MakerLine />
        <Turkey art={right.art} says={right.says} className="turkey-right" />
      </div>
    </footer>
  );
}
