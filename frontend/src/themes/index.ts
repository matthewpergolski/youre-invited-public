import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import type { Event } from "../api/client";
import { count } from "../counting";
import type { Gathering } from "../gathering";
import { silent } from "../scene";
import { THEME_ART, THEME_FACTS } from "./registry.generated";
import type { MascotCard, Theme, ThemeEntry, ThemeFacts } from "./theme";

export const THEMES: ThemeFacts[] = THEME_FACTS;

// The looks a host picks most, in the order the look picker's short list shows them: the major holidays, then a
// birthday (the author's choice, 2026-11-12), then friends who get together for no special reason (the author's yes, 2026-11-23).
// Every other look is one step further, in the picker's grid.
export const COMMON_LOOKS = [
  "thanksgiving",
  "christmas-santa",
  "christmas-angel",
  "new-years-eve",
  "easter-spring",
  "independence-day",
  "halloween",
  "birthday",
  "get-together",
] as const;

// The look picker's mascots, a file of their own: only the picker asks for them, and a guest's page never does. Never
// fails: with none (a lost network, an old tab after a deploy), the picker shows each look's emoji, and asks again the
// next time it opens. The admin's and the host's pages count nothing, so a failure is not counted.
let mascots: Promise<Record<string, MascotCard>> | null = null;
export function loadMascots(): Promise<Record<string, MascotCard>> {
  mascots ??= import("./mascots.generated")
    .then(({ MASCOTS }) => MASCOTS)
    .catch(() => {
      mascots = null;
      return {};
    });
  return mascots;
}

// The generator puts the page's own look first. A key that is no theme (an older page, a value the server would
// refuse) wears it.
const [fallback] = THEMES;
export const themeOf = (key: string | undefined): ThemeFacts => THEMES.find((theme) => theme.key === key) ?? fallback;

const NO_ART: Omit<ThemeEntry, "key" | "name" | "group" | "drawnWords" | "tab"> = {
  small: () => null,
  falling: [],
  crosser: { art: null, box: "0 0 64 64", wide: false, flies: false, rolls: false, says: [""] },
  corner: { art: null, pass: "behind" },
  thanks: { art: null, says: "" },
  motion: { seconds: 0, moves: [{ of: "drawing", start: 0, end: 1, poses: [] }] },
  maker: [
    { art: null, says: "" },
    { art: null, says: "" },
  ],
  call: silent,
};
const bare = new Map(THEMES.map((facts) => [facts.key, { ...facts, ...NO_ART }]));
const arrived = new Map<string, Theme>();
const coming = new Map<string, Promise<void>>();

// The marks of a look: its own, or else its falling drawings, each once. A household's mark is the one of its seat's
// number (`Seat.number`), round the list again past its end. A look whose art is not here yet has none.
export function marksOf(theme: ThemeEntry): ReactNode[] {
  return theme.marks ?? [...new Set(theme.falling.map(([art]) => art))];
}
export const markOf = (theme: ThemeEntry, number: number): ReactNode => {
  const marks = marksOf(theme);
  return marks.length ? marks[number % marks.length] : null;
};

// The theme's colours and tab, and nothing drawn: a page with no scene, or art that could not be fetched.
export const themeWithoutArt = (key: string | undefined) => bare.get(themeOf(key).key) as Theme;
export const themeNow = (key: string | undefined) => arrived.get(themeOf(key).key) ?? themeWithoutArt(key);

function fetchArt(occasion: string): Promise<void> {
  let asked = coming.get(occasion);
  if (!asked) {
    asked = THEME_ART[occasion]()
      .then(({ default: { themes } }) => {
        for (const entry of themes) arrived.set(entry.key, { ...entry, occasion });
      })
      // A lost network, or an old tab whose file went away with a new deploy. The card goes on without the art.
      .catch(() => count("theme-art-failed", { occasion }))
      .finally(() => coming.delete(occasion));
    coming.set(occasion, asked);
  }
  return asked;
}

// Never fails: without its art, the theme comes back with none.
export async function loadTheme(key: string | undefined): Promise<Theme> {
  const facts = themeOf(key);
  if (!arrived.has(facts.key)) await fetchArt(facts.occasion);
  return themeNow(facts.key);
}

// Day or evening at the event's town, as the server says it (backend `sun.time_of_day`). The page never computes it.
export type TimeOfDay = Event["time_of_day"];

// A look at a time of day: with its evening corner in the evening, when it has one. Made once for each look, so that
// each render gets the same object.
const evenings = new WeakMap<Theme, Theme>();
function atTimeOfDay(theme: Theme, time: TimeOfDay): Theme {
  if (time === "day" || !theme.evening) return theme;
  let evening = evenings.get(theme);
  if (!evening) {
    evening = { ...theme, corner: { ...theme.corner, art: theme.evening.corner.art } };
    evenings.set(theme, evening);
  }
  return evening;
}

// A look for whom the event is: with its crosser's words for one person, when the event is for one person and the
// look has them. Made once for each look, as `atTimeOfDay`.
const toOne = new WeakMap<Theme, Theme>();
function forGathering(theme: Theme, gathering: Gathering): Theme {
  if (gathering !== "one" || !theme.forOne) return theme;
  let one = toOne.get(theme);
  if (!one) {
    one = { ...theme, crosser: { ...theme.crosser, says: theme.forOne.crosser.says } };
    toOne.set(theme, one);
  }
  return one;
}

// The theme to draw for this key, at the event's time of day, for whom the event is. While a new theme's art is on its
// way, the page keeps the look it has: art and colours change together. No key: no theme, and no art is asked for.
export function useWornTheme(key: string, time: TimeOfDay, gathering: Gathering): Theme;
export function useWornTheme(key: string | null, time: TimeOfDay, gathering: Gathering): Theme | null;
export function useWornTheme(key: string | null, time: TimeOfDay, gathering: Gathering): Theme | null {
  const wanted = key === null ? null : themeOf(key).key;
  const [worn, setWorn] = useState(() => (wanted === null ? null : themeNow(wanted)));
  useEffect(() => {
    if (wanted === null) return;
    let current = true;
    void loadTheme(wanted).then((theme) => {
      if (current) setWorn(theme);
    });
    return () => {
      current = false;
    };
  }, [wanted]);
  if (wanted === null) return null;
  return forGathering(atTimeOfDay(arrived.get(wanted) ?? worn ?? themeWithoutArt(wanted), time), gathering);
}

// The theme this page shows until it knows more: the server's, or on a host's page the kept draft's. The page's head
// leaves it in the root, before the first paint (backend/events/shell.py). A page with no invitation behind it has none.
export const drawnTheme = () => document.documentElement.dataset.eventTheme ?? null;
// The event's time of day until the page knows the invitation, from the root beside the theme, so that the corner
// never changes after the first paint. A root with none (a page from before it had one) gives "day": a look's own corner.
export const drawnTimeOfDay = (): TimeOfDay => (document.documentElement.dataset.timeOfDay === "evening" ? "evening" : "day");

// The tab of a page with no theme (`NO_THEME_TAB`, backend/events/shell.py).
const NO_THEME_TAB = "\u2709\ufe0f";

// The tab's favicon: an SVG that draws the theme's emoji, same form as the page's head
// (`backend/events/shell.py`). The page sets it when the theme it shows changes (host draft too).
export function wearTabIcon(theme: Pick<ThemeFacts, "tab"> | null) {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) return;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>${theme?.tab ?? NO_THEME_TAB}</text></svg>`;
  link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

// The theme the page shows: the saved one for a guest; for the host, the one in the draft.
export const ThemeContext = createContext<Theme>(themeWithoutArt(undefined));
export const useTheme = () => useContext(ThemeContext);
