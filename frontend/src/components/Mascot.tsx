import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { useTheme } from "../themes";
import type { ThemeEntry } from "../themes/theme";

// The look's mascot greets the visitor, once a visit: its crosser crosses the opening flight on a first open, and its
// "Thank you" art pops up beside the welcome's words on a later one. Each reads only what the look's folder declares,
// so a new look gets both with no change here. Art that comes after its moment began stays out of it: the moment
// never waits for the art, and a crossing begun late would cross only part of the way.

// Where a crosser crosses the flight, by the way it moves: one that flies or glides in front of the globe, from the
// moment Earth shows; one that walks over the clouds, while the flight is in them. `from` is the flight's own class
// for that part (flight.ts), so the crossing keeps no clock of its own, and the flight's clock does not change.
const CROSSINGS = {
  air: { from: "show-earth" },
  clouds: { from: "in-clouds" },
} as const;
type Crosser = ThemeEntry["crosser"];
const wayOf = ({ flies, glides }: Crosser): keyof typeof CROSSINGS => (flies || glides ? "air" : "clouds");

// Inside the flight's element. The styles start the crossing at its part of the flight.
export function FlightMascot() {
  const { key, crosser } = useTheme();
  return crosser.art ? <Crossing key={key} crosser={crosser} /> : null;
}

function Crossing({ crosser }: { crosser: Crosser }) {
  const way = wayOf(crosser);
  const at = useRef<HTMLDivElement>(null);
  const [late, setLate] = useState(false);
  useLayoutEffect(() => {
    if (at.current?.closest(".voyage")?.classList.contains(CROSSINGS[way].from)) setLate(true);
  }, [way]);
  if (late) return null;
  return (
    <div
      ref={at}
      className={["flight-mascot", crosser.wide && "wide", crosser.glides && "glides", crosser.rolls && "rolls"].filter(Boolean).join(" ")}
      data-way={way}
      aria-hidden="true"
    >
      <span className="speech">{crosser.says[0]}</span>
      <svg className="mascot-art" viewBox={crosser.box} aria-hidden="true">
        {crosser.art}
      </svg>
    </div>
  );
}

// Beside the welcome's words (scene.ts, `arrival`). It shows while they do, and leaves with them.
export function WelcomeMascot() {
  const { key, thanks } = useTheme();
  const says = Array.isArray(thanks.says) ? thanks.says[0] : thanks.says;
  return thanks.art ? <Greeting key={key} art={thanks.art} says={says} /> : null;
}

function Greeting({ art, says }: { art: ReactNode; says: string }) {
  const [late] = useState(() => document.body.classList.contains("arriving"));
  if (late) return null;
  return (
    <div className="welcome-mascot" aria-hidden="true">
      <span className="speech">{says}</span>
      <svg className="mascot-art" viewBox="0 0 64 64" aria-hidden="true">
        {art}
      </svg>
    </div>
  );
}
