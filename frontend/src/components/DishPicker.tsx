import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";
import type { Dish, Seat } from "../api/client";

const OTHER = "other";

// "Musk, Cedar and you": the one who is looking comes last.
function list(who: string[]): string {
  const others = who.filter((name) => name !== "you");
  if (others.length === who.length) return who.join(", ");
  return others.length ? `${others.join(", ")} and you` : "you";
}

// Who has each dish, from the dinner table. A dish for one household is taken by the first that picked it.
// A dish that only the host brings is taken by the host's household. A dish that several may bring, and "Other",
// stay open and list who has one so far.
export function whoHasWhat(dishes: Dish[], table: Seat[]): { taken: Record<string, string>; soFar: Record<string, string[]> } {
  const shared = new Set(dishes.filter((dish) => dish.shared).map((dish) => dish.key));
  const taken: Record<string, string> = {};
  const soFar: Record<string, string[]> = {};
  for (const seat of table) {
    const who = seat.yours ? "you" : seat.household;
    for (const dish of seat.dishes) {
      // "Other" shows what each household typed; one that typed nothing shows by its name alone.
      if (dish.key === OTHER) {
        soFar[OTHER] ??= [];
        soFar[OTHER].push(dish.label === "Other" ? who : `${dish.label} (${who})`);
      } else if (shared.has(dish.key)) {
        soFar[dish.key] ??= [];
        soFar[dish.key].push(who);
      } else if (!seat.host && !seat.yours) taken[dish.key] = seat.household;
    }
  }
  // The host's own dishes are in the list as every dish is, and are the host household's from the start.
  const hosts = table.find((seat) => seat.host)?.household ?? "the host";
  for (const dish of dishes) if (dish.host) taken[dish.key] = hosts;
  return { taken, soFar };
}

// The most columns of dishes that the words allow: a word of a tile must fit the tile, whole. Two for a word too wide
// for a third of the room, one for a word too wide for half of it; nothing when a third is room enough, and the page's
// width then decides. The words are measured, not the grid, so the count does not change with the columns it gives.
// A word may break after its hyphen, as the browser breaks it.
function mostColumns(room: HTMLElement): number | undefined {
  const tile = room.querySelector("#dishes > label");
  if (!tile) return undefined;
  const style = getComputedStyle(tile);
  const sides = ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"] as const;
  const inside = sides.reduce((sum, side) => sum + Number.parseFloat(style[side]), 0);
  const gap = Number.parseFloat(getComputedStyle(tile.parentElement as Element).columnGap) || 0;
  let widest = 0;
  const range = document.createRange();
  for (const words of room.querySelectorAll("#dishes .dish-name, #dishes .taken-by")) {
    const text = words.firstChild;
    if (!(text instanceof Text)) continue;
    for (const word of (text.textContent ?? "").matchAll(/[^\s-]+-?/g)) {
      range.setStart(text, word.index);
      range.setEnd(text, word.index + word[0].length);
      widest = Math.max(widest, range.getBoundingClientRect().width);
    }
  }
  const fits = (columns: number) => widest <= (room.clientWidth - (columns - 1) * gap) / columns - inside;
  if (fits(3)) return undefined;
  return fits(2) ? 2 : 1;
}

// The dish question: one button for each dish of the menu, in the host's order, with who has it. A dish that is
// taken, by another household or by the host, is crossed out and cannot be picked.
export function DishPicker({
  words,
  takenBy,
  dishes,
  table,
  picked,
  onPick,
  otherDetail,
  onOtherDetail,
}: {
  words: string;
  // A dish another household has, as a screen reader says it, in the words of whom the event is for.
  takenBy: (dish: string, household: string) => string;
  dishes: Dish[];
  table: Seat[];
  picked: string[];
  onPick: (picked: string[]) => void;
  otherDetail: string;
  onOtherDetail: (detail: string) => void;
}) {
  const { taken, soFar } = whoHasWhat(dishes, table);
  // The last button fills what is left of its row, so the grid ends as a full rectangle. The rows that hold a dish are
  // one height; a last button alone on its row is in none of them, and is as tall as its own words.
  const before = dishes.length - 1;
  const grid = {
    "--last-span-2": 2 - (before % 2),
    "--last-span-3": 3 - (before % 3),
    "--dish-rows-2": Math.ceil(before / 2),
    "--dish-rows-3": Math.ceil(before / 3),
  } as CSSProperties;
  const room = useRef<HTMLDivElement>(null);
  const [most, setMost] = useState<number | undefined>();
  // Measured before the grid is first shown, and again when the room or a tile's words change size: a new text size,
  // a font that arrives, a narrower screen.
  // biome-ignore lint/correctness/useExhaustiveDependencies: new dishes or new names are new words, in new boxes to watch
  useLayoutEffect(() => {
    const box = room.current;
    if (!box) return;
    const measure = () => setMost(mostColumns(box));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    for (const words of box.querySelectorAll(".dish-name, .taken-by")) watch.observe(words);
    return () => watch.disconnect();
  }, [dishes, table]);
  const toggle = (key: string) => onPick(picked.includes(key) ? picked.filter((one) => one !== key) : [...picked, key]);

  return (
    <>
      <span id="dish-label">{words}</span>
      <p className="help">Pick a dish. You can add more. A crossed-out dish is taken. A name under a dish shows who has it.</p>
      <div className="dish-room" ref={room}>
        <fieldset className="choices dishes" id="dishes" aria-labelledby="dish-label" style={grid} data-most={most}>
          {dishes.map((dish) => {
            const by = taken[dish.key];
            return (
              <label key={dish.key} className={by ? "taken" : undefined}>
                <input
                  type="checkbox"
                  name="dish"
                  value={dish.key}
                  disabled={Boolean(by)}
                  // A crossed-out dish says so to a screen reader too: its name, that it is taken, and by whom.
                  aria-label={by ? takenBy(dish.label, by) : undefined}
                  checked={!by && picked.includes(dish.key)}
                  onChange={() => toggle(dish.key)}
                />
                <span className="dish-name">{dish.label}</span>
                <span className="taken-by">{by || (soFar[dish.key] ? `so far: ${list(soFar[dish.key])}` : "")}</span>
              </label>
            );
          })}
        </fieldset>
      </div>
      {picked.includes(OTHER) && (
        <input
          id="dish_detail"
          type="text"
          className="other-detail"
          maxLength={100}
          placeholder="Your dish"
          aria-label="What are you bringing?"
          value={otherDetail}
          onChange={(e) => onOtherDetail(e.target.value)}
        />
      )}
    </>
  );
}
