import { readFileSync } from "node:fs";

// The server's list of themes, read as text: a theme folder holds a sound file, which Playwright's loader cannot
// import. The generator writes the Python table as JSON, with the page's own look first.
const list = readFileSync("../backend/events/theme_list.py", "utf8");
const themes: Record<string, { occasion: string; tab: string }> = JSON.parse(list.slice(list.indexOf("{")));

export const KEYS = Object.keys(themes);
export const [OWN_LOOK] = KEYS;
export const occasionOf = (key: string) => themes[key].occasion;
export const tabOf = (key: string) => themes[key].tab;
// Each look's facts, from the registry the generator writes, one look to a line: its name, as the look picker shows
// it, and what its folder says of it.
const registry = readFileSync("src/themes/registry.generated.ts", "utf8");
const facts: Record<string, { name: string; group: string; crosser: { rolls: boolean }; corner: { pass: string }; drawnWords: boolean; byTimeOfDay: boolean }> = Object.fromEntries(
  [...registry.matchAll(/^ {2}(\{.*\}),$/gm)].map(([, line]) => {
    const { key, ...rest } = JSON.parse(line);
    return [key, rest];
  }),
);
export const nameOf = (key: string) => facts[key]?.name;
// Its group in the look picker (`LOOK_GROUPS`, src/themes/theme.ts).
export const groupOf = (key: string) => facts[key]?.group;
// Its crosser rolls: on wheels, on a snail's foot, or on legs that keep a paw on the ground. It does not rock.
export const rolls = (key: string) => facts[key].crosser.rolls;
// What a pass does with its corner (`CornerPass` in `src/themes/theme.ts`).
export const cornerPassOf = (key: string) => facts[key].corner.pass;
// Its drawings show words at a moment the drawn-words test reads.
export const hasDrawnWords = (key: string) => facts[key].drawnWords;
export const ONE_KEY_PER_OCCASION = Object.values(Object.fromEntries(KEYS.toReversed().map((key) => [occasionOf(key), key]))).toReversed();

// The test event's start, moved for a time of day: 1 pm and 8 pm in Chicago on its day, which the server gives as day and
// evening in Decatur (sunset 6:29 pm). The event's own 6 pm is evening by one minute, so no test leans on it for a
// corner.
export const STARTS_AT = { day: "2031-10-03 18:00:00+00", evening: "2031-10-04 01:00:00+00" } as const;
export type TimeOfDay = keyof typeof STARTS_AT;
// Each of these looks at each of its times: a look whose facts say it draws its corner by the time of day, at 1 pm and
// at 8 pm; any other, at the test event as it is. `named`: what a test's name says of the time.
export const atEachTime = (keys: string[]) =>
  keys.flatMap((key) =>
    facts[key].byTimeOfDay
      ? (["day", "evening"] as const).map((time) => ({ key, time, named: ` at ${time === "day" ? "1 pm, by day" : "8 pm, in the evening"}` }))
      : [{ key, time: null, named: "" }],
  );
// The test event in a look, at a time of day (none: as it is).
export const dressedIn = (key: string, time: TimeOfDay | null) =>
  `update events_event set theme = '${key}'${time ? `, starts_at = '${STARTS_AT[time]}'` : ""}`;
