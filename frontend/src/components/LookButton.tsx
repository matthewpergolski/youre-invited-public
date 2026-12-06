import { useEffect, useState } from "react";
import { chooseLook, currentLook, followDevice, type Look } from "../look";

// The button in the card's top corner that changes the look: a moon in the cream look, a sun in the dark one.
// Its name says what a tap will do. It has no "pressed" state: with a name that is an action, "pressed" would
// say two things at once to a screen reader.
export function LookButton() {
  const [look, setLook] = useState<Look>(currentLook);
  useEffect(() => followDevice(setLook), []);
  const dark = look === "dark";
  const next = dark ? "Switch to the light look" : "Switch to the dark look";
  return (
    <button
      type="button"
      className="look-button"
      aria-label={next}
      title={next}
      onClick={() => {
        const other: Look = dark ? "light" : "dark";
        chooseLook(other);
        setLook(other);
      }}
    >
      {dark ? (
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="4.2" fill="currentColor" stroke="none" />
          <path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M18.7 5.3L17 7M7 17l-1.7 1.7" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path fill="currentColor" d="M20.4 14.6A8.6 8.6 0 0 1 9.4 3.6a8.6 8.6 0 1 0 11 11z" />
        </svg>
      )}
    </button>
  );
}
