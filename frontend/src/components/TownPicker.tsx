import { type InputHTMLAttributes, useEffect, useRef, useState } from "react";
import { searchTowns, type TownFound } from "../api/client";

// The fewest letters that are searched for, as the server has it.
const FEWEST = 3;
// How long the box waits after a key before it asks, so that a word typed fast is one request.
const PAUSE = 200;

// The Event panel's "Town or city" box: a host types the start of a town's name, and picks one of the US towns
// that the server lists, with their state. A town is picked, never typed: `onPick` gets the one tapped. The
// box's own attributes (a refusal's) come from the panel.
export function TownPicker({
  onPick,
  search = searchTowns,
  box = {},
}: {
  onPick: (town: TownFound) => void;
  search?: (typed: string) => Promise<TownFound[] | null>;
  box?: InputHTMLAttributes<HTMLInputElement>;
}) {
  const [typed, setTyped] = useState("");
  const [found, setFound] = useState<TownFound[]>([]);
  const [said, setSaid] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const words = typed.trim();
    if (words.length < FEWEST) {
      setFound([]);
      setSaid("");
      return;
    }
    // Only the answer to the last words counts: an older one that comes later is dropped.
    let current = true;
    const timer = setTimeout(async () => {
      const list = await search(words);
      if (!current) return;
      setFound(list ?? []);
      setSaid(
        list === null
          ? "The towns did not load. Check your connection, then type again."
          : list.length === 0
            ? "No US town starts with that."
            : `${list.length} ${list.length === 1 ? "town" : "towns"} found.`,
      );
    }, PAUSE);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [typed, search]);

  return (
    <>
      <label htmlFor="event-town">Town or city</label>
      <input
        id="event-town"
        type="text"
        ref={input}
        value={typed}
        autoComplete="off"
        {...box}
        aria-describedby={["event-town-help", box["aria-describedby"]].filter(Boolean).join(" ")}
        onChange={(event) => setTyped(event.target.value)}
      />
      <p className="help question-note" id="event-town-help">
        Guests' opening flight ends above this town. It shows the town, never a street or a house.
      </p>
      <p className="help question-note" role="status">
        {said}
      </p>
      {found.length > 0 && (
        <ul className="town-list" aria-label="Towns">
          {found.map((town) => (
            <li key={town.town}>
              <button
                type="button"
                className="town-pick"
                onClick={() => {
                  onPick(town);
                  setTyped("");
                  // The list goes away: the cursor goes back to the box, not to the top of the page.
                  input.current?.focus();
                }}
              >
                {town.says}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
