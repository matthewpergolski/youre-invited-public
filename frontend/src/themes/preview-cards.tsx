import { renderToStaticMarkup } from "react-dom/server";
import { THEME_ART } from "./registry.generated";
import type { Colours, Motion, ThemeEntry } from "./theme";

// What `tests/browser/preview.mjs` puts into `tools/preview-card.html` for each theme: the theme's own colours and its
// picture's drawing and words (`picture`, or the mascot beside "Thank you" and its first words). No date and no
// event: one picture stands for every invitation in its theme.

export type PreviewCard = {
  key: string;
  occasion: string;
  stops: [string, string, string];
  words: string;
  eyebrow: string;
  speech: string;
  speechWords: string;
  says: string;
  art: string;
  // The email's moving picture: these moves, and the crosser when one of them moves it. `at`: the moment of each frame,
  // in thousandths of a second, each frame shown for `hundredths`.
  motion: Motion;
  crosser: { art: string; box: string } | null;
  film: { hundredths: number; at: number[] };
};

// GIF counts time in hundredths of a second. A frame each 6 is smooth enough, and few enough to keep a picture under 1 MB.
export const FRAME_HUNDREDTHS = 6;

// The moment of each frame of a motion of these seconds. The frames together last no longer than the motion, and the
// last one is its end, at rest.
export function frameTimes(seconds: number): number[] {
  const count = Math.max(2, Math.floor((seconds * 100) / FRAME_HUNDREDTHS + 1e-9));
  return Array.from({ length: count }, (_, nth) => (seconds * 1000 * nth) / (count - 1));
}

// `colours: null` is the page's own look, whose colours are in `styles.css`: these are its values, in a folder's roles.
const PAGE_LOOK = {
  stops: ["#1e1510", "#4b301b", "#3b2413"] as [string, string, string],
  words: "#f3e9d8",
  eyebrow: "#e8b15a",
  speech: "#fffaf3",
  speechWords: "#2a160c",
};

export function cardOf({ key, name, thanks, picture, motion, crosser }: ThemeEntry, colours: Colours | null): PreviewCard {
  const look = colours
    ? {
        stops: [colours.dark.card, colours.dark.tileTop, colours.light.tileTop] as [string, string, string],
        words: colours.dark.ink,
        eyebrow: colours.dark.amber,
        speech: colours.light.speech,
        speechWords: colours.light.ink,
      }
    : PAGE_LOOK;
  return {
    key,
    occasion: name.split(":")[0],
    ...look,
    says: picture?.says ?? [thanks.says].flat()[0],
    art: renderToStaticMarkup(picture?.art ?? thanks.art),
    motion,
    crosser: motion.moves.some(({ of }) => of === "crosser") ? { art: renderToStaticMarkup(crosser.art), box: crosser.box } : null,
    film: { hundredths: FRAME_HUNDREDTHS, at: frameTimes(motion.seconds) },
  };
}

export async function previewCards(): Promise<PreviewCard[]> {
  const folders = await Promise.all(Object.values(THEME_ART).map((load) => load()));
  return folders.flatMap(({ default: { colours, themes } }) => themes.map((entry) => cardOf(entry, colours)));
}

if (import.meta.main) console.log(JSON.stringify(await previewCards()));
