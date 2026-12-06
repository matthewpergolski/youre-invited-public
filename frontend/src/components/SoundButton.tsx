import { useEffect, useState } from "react";
import { count } from "../counting";
import { chooseSound, followSound, hear, soundOn } from "../scene";

// The button beside the look button that switches the sound of the look: a speaker, crossed out when the sound
// is off. Like the look button, its name says what a tap will do, and it has no "pressed" state.
export function SoundButton({ count: counted = count }: { count?: typeof count }) {
  const [on, setOn] = useState(soundOn);
  useEffect(() => followSound(setOn), []);
  const next = on ? "Switch the sound off" : "Switch the sound on";
  return (
    <button
      type="button"
      className="sound-button"
      aria-label={next}
      title={next}
      onClick={() => {
        chooseSound(!on);
        setOn(!on);
        if (!on) hear();
        counted("sound-switched", { to: on ? "off" : "on" });
      }}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4z" fill="currentColor" />
        {on ? <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}
      </svg>
    </button>
  );
}
