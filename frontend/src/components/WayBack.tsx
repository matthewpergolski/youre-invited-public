import { type MouseEvent, useState } from "react";
import type { Way } from "../your-invitations";

const WORDS = (
  <>
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
    <span>Your invitations</span>
  </>
);

// A click that opens the list in another tab or window leaves this page where it is.
const elsewhere = (click: MouseEvent) => click.metaKey || click.ctrlKey || click.shiftKey || click.altKey;

// The way to Your invitations: the card's first line, quiet, so that the invitation still opens on its own words. A
// link where the list has an address; a button where the admin's choice must end first, which says under itself why
// the list did not open, until the next tap.
export function WayBack({ way }: { way: Way }) {
  const [why, setWhy] = useState("");
  return (
    <div className="way-back">
      {"to" in way ? (
        <a
          href={way.to}
          onClick={(click) => {
            if (!elsewhere(click)) way.onFollow?.();
          }}
        >
          {WORDS}
        </a>
      ) : (
        <button
          type="button"
          onClick={async () => {
            setWhy("");
            setWhy((await way.go()) ?? "");
          }}
        >
          {WORDS}
        </button>
      )}
      {why && (
        <p className="error" role="alert">
          {why}
        </p>
      )}
    </div>
  );
}
