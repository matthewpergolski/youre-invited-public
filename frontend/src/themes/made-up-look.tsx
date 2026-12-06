// A made-up look that draws its corner by the time of day, for the tests: no look's folder has an evening part yet. It
// joins the registry as a folder's look does, and `leave` takes it out again. Its corner says which one it is.
import { loadTheme, THEMES } from "./index";
import { THEME_ART } from "./registry.generated";
import type { ThemeEntry } from "./theme";

export const BY_TIME_OF_DAY = "made-up-by-time-of-day";
export const cornerShown = () => document.querySelector(".pumpkin [data-corner]")?.getAttribute("data-corner") ?? null;

// Made once: the page keeps a look's art once it has loaded it, so a second test gets the same look.
let made: Promise<ThemeEntry> | null = null;
const madeUp = async (): Promise<ThemeEntry> => {
  const { occasion: _, ...thanksgiving } = await loadTheme("thanksgiving");
  return {
    ...thanksgiving,
    key: BY_TIME_OF_DAY,
    name: "Made-up by time of day",
    corner: { art: <g data-corner="day" />, pass: "behind" },
    evening: { corner: { art: <g data-corner="evening" /> } },
  };
};

export async function aLookByTimeOfDay(): Promise<{ entry: ThemeEntry; leave: () => void }> {
  made ??= madeUp();
  const entry = await made;
  const { key, name, group, tab, drawnWords, crosser } = entry;
  THEMES.push({
    key,
    name,
    group,
    tab,
    drawnWords,
    occasion: BY_TIME_OF_DAY,
    crosser: { rolls: crosser.rolls },
    corner: { pass: entry.corner.pass },
    byTimeOfDay: true,
  });
  THEME_ART[BY_TIME_OF_DAY] = async () => ({ default: { colours: null, themes: [entry] } });
  await loadTheme(BY_TIME_OF_DAY);
  return {
    entry,
    leave: () => {
      THEMES.splice(
        THEMES.findIndex((facts) => facts.key === BY_TIME_OF_DAY),
        1,
      );
      delete THEME_ART[BY_TIME_OF_DAY];
    },
  };
}
