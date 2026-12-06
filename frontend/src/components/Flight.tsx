import { useEffect, useRef } from "react";
import type { Town } from "../api/client";
import { count } from "../counting";
import { fly } from "../flight";
import { FlightMascot } from "./Mascot";

// The opening of a first visit: the elements the flight draws on (flight.ts). It lies over the whole page until
// it is done; a tap or a key ends it. `onDone` runs once, when it has ended. `town` is the event's town, once the
// invitation has come: undefined until then, null for a page that has none.
export function Flight({ onDone, town }: { onDone: () => void; town?: Town | null }) {
  const voyage = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const known = useRef(town);
  known.current = town;
  useEffect(() => {
    const element = voyage.current;
    if (!element) return;
    try {
      return fly(
        element,
        () => done.current(),
        count,
        () => known.current,
      );
    } catch {
      // The flight could not start in this browser. It must never stay over the card: go straight to the card.
      element.classList.add("voyage-done");
      element.setAttribute("aria-hidden", "true");
      element.removeAttribute("tabindex");
      done.current();
    }
  }, []);
  // The three canvases are pictures with no words of their own: the element's name says what a tap does.
  return (
    // biome-ignore lint/a11y/useSemanticElements: it is the whole screen, with canvases in it; a button element cannot hold them
    <div className="voyage" ref={voyage} role="button" tabIndex={0} aria-label="Skip the opening">
      <canvas className="stars" />
      <canvas className="earthmap" />
      <canvas className="globe" />
      <p className="imagery-credit words-on-picture">
        We acknowledge the use of imagery provided by services from NASA's Global Imagery Browse Services (GIBS), part of NASA's Earth
        Science Data and Information System (ESDIS). Map services and data available from U.S. Geological Survey, National Geospatial
        Program.
      </p>
      <div className="voyage-house" aria-hidden="true" />
      <FlightMascot />
      <div className="clouds" aria-hidden="true">
        <div className="cloud cloud-left" />
        <div className="cloud cloud-right" />
      </div>
      <p className="voyage-label words-on-picture" />
      <p className="skip-hint words-on-picture">Tap to skip</p>
    </div>
  );
}
