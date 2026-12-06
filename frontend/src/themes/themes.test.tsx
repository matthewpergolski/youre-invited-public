import { afterEach, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { render, renderHook } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { themeModulesInMain } from "../../art-stays-out.ts";
import { Scene } from "../components/Scene";
import type { Gathering } from "../gathering";
import { sceneAtRest } from "../scene";
import { generated, type Occasion, pageStyles, readFolders } from "./generate";
import { loadTheme, marksOf, THEMES, ThemeContext, useWornTheme, wearTabIcon } from "./index";
import { aLookByTimeOfDay, BY_TIME_OF_DAY } from "./made-up-look";
import { MASCOTS } from "./mascots.generated";
import { cardOf, frameTimes, previewCards } from "./preview-cards";
import { type Colours, type Hex, LOOK_GROUPS, LOOK_NAMES, type Look, type ThemeEntry, type ThemeModule } from "./theme";

afterEach(() => {
  sceneAtRest();
  document.head.replaceChildren();
  document.body.replaceChildren();
});

const folders = await readFolders();
// Each corner a look draws: its own, and its evening corner when it has one, which it wears in place of its own at an
// evening event.
const cornersOf = (entry: ThemeEntry) => [entry.corner.art, ...(entry.evening ? [entry.evening.corner.art] : [])];
const coloured = folders.flatMap(({ folder, module }) => (module.colours ? [{ folder, colours: module.colours }] : []));

// Copied from `styles.css`, for a fast first net. The browser's contrast test measures the real page.
const CREAM: Hex = "#f6efe2";
const ON_AMBER: Hex = "#2a160c";
const GOOD = { light: "#2f7d4f", dark: "#3f9a66" } as const;

const brightness = (hex: Hex) => {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const part = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (one: Hex, two: Hex) => {
  const [high, low] = [brightness(one), brightness(two)].sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
};

function pairs(look: Look, colours: Colours, good: Hex): [string, Hex, Hex][] {
  return [
    ["ink on the card", look.ink, look.card],
    ["accent words on the card", look.accentText, look.card],
    ["soft words on the card", look.softText, look.card],
    ["quiet words on the card", look.quietText, look.card],
    ["ink in a box", look.ink, look.field],
    ["ink on a panel", look.ink, look.panel],
    ["a panel's title", look.titleText, look.panel],
    ["what a mascot says", look.ink, look.speech],
    ["words on the host bar", CREAM, look.bar],
    ["a tile's number, top", CREAM, look.tileTop],
    ["a tile's number, bottom", CREAM, look.tileBottom],
    ["an odd tile's number, top", CREAM, colours.tileOdd[0]],
    ["an odd tile's number, bottom", CREAM, colours.tileOdd[1]],
    ["a button's words", colours.button.words, colours.button.ground],
    ["a button's words under the pointer", colours.button.words, colours.button.hover],
    ["words on a small amber mark", ON_AMBER, look.amber],
    ["words on a chosen dish", look.field, good],
  ];
}

for (const { folder, colours } of coloured) {
  test(`${folder}: its colours read at 4.5 to 1 or more, in both looks`, () => {
    const low = [
      ...pairs(colours.light, colours, GOOD.light).map(([what, one, two]) => [`light: ${what}`, ratio(one, two)] as const),
      ...pairs(colours.dark, colours, colours.dark.good ?? GOOD.dark).map(
        ([what, one, two]) => [`dark: ${what}`, ratio(one, two)] as const,
      ),
    ].filter(([, measured]) => measured < 4.5);
    expect(low).toEqual([]);
  });
}

for (const theme of await Promise.all(THEMES.map(({ key }) => loadTheme(key)))) {
  test(`${theme.key}: it draws everything the scene asks of it, with each of its corners, and its tab`, () => {
    for (const art of cornersOf(theme).slice(1)) {
      const { container } = render(
        <ThemeContext.Provider value={{ ...theme, corner: { ...theme.corner, art } }}>
          <Scene />
        </ThemeContext.Provider>,
      );
      expect(container.querySelector("svg.pumpkin")?.childElementCount).toBeGreaterThan(0);
      expect(container.querySelector("svg.pumpkin")?.innerHTML).toBe(renderToStaticMarkup(art as ReactElement));
      document.body.replaceChildren();
    }
    const { container } = render(
      <ThemeContext.Provider value={theme}>
        <Scene />
      </ThemeContext.Provider>,
    );
    expect(container.querySelector(".strutter svg")?.childElementCount).toBeGreaterThan(0);
    expect(container.querySelector("svg.pumpkin")?.childElementCount).toBeGreaterThan(0);
    const falling = [...container.querySelectorAll(".leaves .sprite")];
    expect(falling.length).toBe(8 + theme.falling.length);
    expect(falling.filter((sprite) => sprite.childElementCount === 0)).toEqual([]);
    expect(container.querySelector(".strutter .speech")?.textContent).toBe(theme.crosser.says[0]);
    for (const { art, says } of [theme.thanks, ...theme.maker]) {
      expect(art).toBeTruthy();
      expect(says.length).toBeGreaterThan(0);
    }

    const link = document.head.appendChild(Object.assign(document.createElement("link"), { rel: "icon" }));
    wearTabIcon(theme);
    expect(decodeURIComponent(link.href)).toContain(`>${theme.tab}</text>`);
  });
}

const drawn = (art: ReactNode) => renderToStaticMarkup(<svg aria-hidden="true">{art}</svg>);

for (const theme of await Promise.all(THEMES.map(({ key }) => loadTheme(key)))) {
  test(`${theme.key}: it has 4 marks or more for the table's seats, each draws, and no two draw the same`, () => {
    const marks = marksOf(theme).map(drawn);
    expect(marks.length).toBeGreaterThanOrEqual(4);
    expect(marks.filter((mark) => mark === drawn(null))).toEqual([]);
    expect(new Set(marks).size).toBe(marks.length);
  });
}

// A look's own motion is in the styles of its drawings. The text inside the braces that open at `open`:
const inside = (css: string, open: number) => {
  let depth = 0;
  for (let at = open; at < css.length; at++) {
    if (css[at] === "{") depth += 1;
    if (css[at] === "}" && --depth === 0) return css.slice(open + 1, at);
  }
  return css.slice(open + 1);
};
const GUARD = "@media (prefers-reduced-motion: no-preference) {";
const ANIMATION = /animation(?:-name)?:\s*([\w-]+)/g;
const INVISIBLE = /(?:^|;)\s*opacity:\s*0\s*(?:;|$)/;
// A word of an `animation` shorthand that says how a loop runs, not which loop it is.
const HOW =
  /^(?:-?[\d.].*|infinite|alternate(?:-reverse)?|normal|reverse|forwards|backwards|both|running|paused|linear|ease(?:-in|-out|-in-out)?|step-start|step-end|steps|cubic-bezier)$/;
// Each rule that runs a loop: the loop's name and the rule. Of a shorthand and an `animation-name`, the later wins.
const runsIn = (block: string) =>
  [...block.matchAll(/\{([^{}]*)\}/g)].flatMap(([, rule]) => {
    let name: string | undefined;
    for (const [, longhand, value] of rule.matchAll(/animation(-name)?:\s*([^;]*)/g))
      name = longhand
        ? value.trim()
        : value
            .replace(/\([^)]*\)/g, "")
            .trim()
            .split(/\s+/)
            .find((word) => !HOW.test(word));
    return name && name !== "none" ? [{ name, rule }] : [];
  });
// Known jumps, left as they are for now: the clock's hands go back to 11:59 each turn (the New Year's Eve review).
const KNOWN_JUMPS: Record<string, string[]> = { "new-years-eve": ["nye-minute", "nye-hour"] };
// The drawings of these looks do not move.
const STILL_DRAWINGS = ["easter-spring", "easter-sunrise", "halloween", "vacation"];
// These email pictures move the whole drawing, and no part of it.
const NO_PART_MOVES = ["christmas-santa", "easter-spring", "halloween", "independence-day", "st-patricks"];

function stylesOf(entry: ThemeEntry) {
  const drawings = [
    entry.small(0),
    ...entry.falling.map(([art]) => art),
    entry.crosser.art,
    ...cornersOf(entry),
    entry.thanks.art,
    entry.thanks.answered?.coming,
    entry.thanks.answered?.notComing,
    entry.picture?.art,
    ...entry.maker.map(({ art }) => art),
  ];
  const styles = new Set(drawings.flatMap((art) => [...drawn(art).matchAll(/<style>([\s\S]*?)<\/style>/g)].map(([, css]) => css)));
  return [...styles].join("\n");
}

function motionOf(css: string) {
  const guarded: string[] = [];
  let outside = css;
  for (let at = css.indexOf(GUARD); at >= 0; at = css.indexOf(GUARD, at + 1)) {
    const block = inside(css, at + GUARD.length - 1);
    guarded.push(block);
    outside = outside.replace(`${GUARD}${block}}`, "");
  }
  // A loop goes back and forth only when each rule that runs it says so.
  const runs = guarded.flatMap(runsIn);
  // A stop the keyframes leave out is the part's own still state, so a loop that names neither end ends as it starts.
  const loops = [...css.matchAll(/@keyframes ([\w-]+) \{/g)].map((found) => {
    const stops = new Map<number, string>();
    for (const [, at, rule] of inside(css, (found.index ?? 0) + found[0].length - 1).matchAll(/([^{}]+)\{([^}]*)\}/g))
      for (const one of at.split(",").map((stop) => stop.trim()))
        stops.set(one === "from" ? 0 : one === "to" ? 100 : Number.parseFloat(one), rule.trim().replace(/;$/, ""));
    const uses = runs.filter(({ name }) => name === found[1]);
    const alternates = uses.length > 0 && uses.every(({ rule }) => /\balternate\b/.test(rule));
    return { name: found[1], first: stops.get(0), last: stops.get(100), alternates };
  });
  const used = runs.map(({ name }) => name);
  return { outside, loops, used };
}

test("a rule whose shorthand names no loop runs the loop its animation-name names, and goes back and forth as the shorthand says", () => {
  const css = `@keyframes one-sway { from { transform: none } 50% { transform: rotate(4deg) } to { transform: rotate(8deg) } }
${GUARD} .one { animation: 10s ease-in-out infinite alternate; animation-name: one-sway } }`;
  const { loops, used } = motionOf(css);
  expect(used).toEqual(["one-sway"]);
  expect(loops).toEqual([{ name: "one-sway", first: "transform: none", last: "transform: rotate(8deg)", alternates: true }]);
});

const classesOf = (art: ReactNode) => new Set([...drawn(art).matchAll(/class="([^"]*)"/g)].flatMap(([, names]) => names.split(" ")));

for (const entry of folders.flatMap(({ module }) => module.themes)) {
  const { outside, loops, used } = motionOf(stylesOf(entry));

  test(`${entry.key}: its drawings move only for a guest who did not ask for less motion`, () => {
    expect([...outside.matchAll(ANIMATION)].filter(([, name]) => name !== "none").map(([rule]) => rule)).toEqual([]);
    expect(used.length === 0).toBe(STILL_DRAWINGS.includes(entry.key));
  });

  test(`${entry.key}: each loop of its drawings ends as it starts, so nothing jumps when it begins again`, () => {
    expect(loops.map(({ name }) => name).sort()).toEqual([...new Set(used)].sort());
    // A loop that goes back and forth, or that is unseen at both ends, has no jump to show.
    const jumps = loops.filter(
      ({ first, last, alternates }) => first !== last && !alternates && !(INVISIBLE.test(first ?? "") && INVISIBLE.test(last ?? "")),
    );
    expect(jumps.map(({ name }) => name)).toEqual(KNOWN_JUMPS[entry.key] ?? []);
  });

  test(`${entry.key}: each move of its email picture finds the part of the drawing it moves`, () => {
    const classes = classesOf(entry.picture?.art ?? entry.thanks.art);
    const parts = entry.motion.moves.flatMap((move) => (move.of === "drawing" && move.part ? [move.part] : []));
    expect(parts.length === 0).toBe(NO_PART_MOVES.includes(entry.key));
    expect(parts.filter((part) => !classes.has(part))).toEqual([]);
  });
}

const christmas = folders.find(({ folder }) => folder === "christmas") as Occasion;
const base = folders.find(({ module }) => module.colours === null) as Occasion;
const colours = christmas.module.colours as Colours;
const entry = christmas.module.themes[0];
const withColours = (changed: Partial<Colours>): ThemeModule => ({ colours: { ...colours, ...changed }, themes: [entry] });
const anOccasion = (folder: string, module: ThemeModule): Occasion => ({ folder, module });
const withEntry = (changed: Partial<ThemeEntry>): ThemeModule => ({ colours, themes: [{ ...entry, ...changed }] });
const without = <T extends object>(whole: T, name: keyof T): T => {
  const copy = { ...whole };
  delete copy[name];
  return copy;
};

const REFUSED: [string, Occasion[], string][] = [
  [
    "a look with a colour left out",
    [base, anOccasion("one", withColours({ dark: without(colours.dark, "card") }))],
    "one: dark has no card",
  ],
  [
    "a part of the colours left out",
    [base, anOccasion("one", { colours: without(colours, "button"), themes: [entry] })],
    "one: its colours have no button",
  ],
  [
    "a folder that says nothing of colours",
    [base, anOccasion("one", without(withColours({}), "colours"))],
    `one: its default export has no "colours"`,
  ],
  ["a colour that is no #rrggbb", [base, anOccasion("one", withColours({ ruleStart: "#red" }))], `one: "#red" is not a colour`],
  ["no folder with the page's own look", [christmas], "one folder must have"],
  ["two folders with the page's own look", [base, anOccasion("other", base.module)], "These do: thanksgiving, other"],
  ["one key in two folders", [base, christmas, anOccasion("one", withEntry({}))], `one: the key "christmas-santa" is also in christmas`],
  ["a key longer than the column", [base, anOccasion("one", withEntry({ key: "a".repeat(31) }))], "30 at most"],
  ["a key that would end the head's script", [base, anOccasion("one", withEntry({ key: "</script>" }))], "small letters"],
  ["a theme with no tab emoji", [base, anOccasion("one", withEntry({ tab: "" }))], "has no tab emoji"],
  [
    "a theme with no group",
    [base, anOccasion("one", withEntry({ key: "one", group: undefined as unknown as ThemeEntry["group"] }))],
    `one: the key "one" has the group "undefined"; one of holiday, party, game-day`,
  ],
  [
    "a theme that does not say whether its drawings show words",
    [base, anOccasion("one", { colours, themes: [without({ ...entry, key: "one" }, "drawnWords")] })],
    `one: the key "one" does not say whether its drawings show words`,
  ],
  [
    "a theme that does not say whether its crosser rolls",
    [base, anOccasion("one", withEntry({ key: "one", crosser: without(entry.crosser, "rolls") }))],
    `one: the key "one" does not say whether its crosser rolls`,
  ],
  [
    "a theme that does not say what a pass does with its corner",
    [base, anOccasion("one", withEntry({ key: "one", corner: without(entry.corner, "pass") }))],
    `one: the key "one" does not say what a pass does with its corner ("corner.pass": bumped, flown-over, makes-room, behind)`,
  ],
  [
    "a corner that a crosser that walks flies over",
    [base, anOccasion("one", withEntry({ key: "one", corner: { ...entry.corner, pass: "flown-over" } }))],
    `one: the key "one" has a crosser that does not fly, and a corner it passes "flown-over"`,
  ],
  [
    "a crosser that flies, with a corner that makes room",
    [
      base,
      anOccasion(
        "one",
        withEntry({ key: "one", crosser: { ...entry.crosser, flies: true }, corner: { ...entry.corner, pass: "makes-room" } }),
      ),
    ],
    `one: the key "one" has a crosser that flies, and a corner it passes "makes-room"`,
  ],
  [
    "an email picture that moves for more than 5 seconds",
    [base, anOccasion("one", withEntry({ key: "one", motion: { ...entry.motion, seconds: 5.5 } }))],
    `one: the key "one" moves in its email picture for 5.5 s; 5 at most`,
  ],
  [
    "an email picture whose drawing moves before the hold ends",
    [
      base,
      anOccasion(
        "one",
        withEntry({
          key: "one",
          motion: { seconds: 4, moves: [{ of: "drawing", start: 0.04, end: 0.5, poses: [{ transform: "rotate(5deg)" }] }] },
        }),
      ),
    ],
    `one: the key "one" starts a move of its email picture at 0.16 s; not before 0.2 s`,
  ],
  [
    "an email picture that does not move",
    [base, anOccasion("one", withEntry({ key: "one", motion: { ...entry.motion, seconds: 0 } }))],
    `one: the key "one" moves in its email picture for 0 s`,
  ],
  ["a folder name that is no occasion", [base, anOccasion("Big One", withEntry({ key: "one" }))], `"Big One"`],
  ["a folder name that ends in a hyphen", [base, anOccasion("one-", withEntry({ key: "one" }))], `"one-"`],
  ["a folder name with two hyphens together", [base, anOccasion("one--two", withEntry({ key: "one" }))], `"one--two"`],
  ["a folder with no default export", [base, anOccasion("one", undefined as unknown as ThemeModule)], "one: it has no default export"],
  [
    "a folder with no themes",
    [base, anOccasion("one", { colours, themes: [] as unknown as ThemeModule["themes"] })],
    "one: its default export has no themes",
  ],
];
for (const [what, occasions, says] of REFUSED) {
  test(`the generator refuses ${what}, and says which`, () => {
    expect(() => generated(occasions)).toThrow(says);
  });
}

test("the page's own look comes first in the registry and the server's list, whatever its folder is called", () => {
  const made = generated([christmas, anOccasion("zoo", base.module)]);
  expect(made["registry.generated.ts"].indexOf('"zoo": () => import')).toBeLessThan(
    made["registry.generated.ts"].indexOf('"christmas": () => import'),
  );
  expect(JSON.parse(made["theme_list.py"].slice(made["theme_list.py"].indexOf("{")))).toEqual({
    thanksgiving: { occasion: "zoo", tab: "🦃" },
    "christmas-santa": { occasion: "christmas", tab: "🎅" },
    "christmas-angel": { occasion: "christmas", tab: "👼" },
  });
});

test("a folder with a hyphen is a name in the registry and an occasion on the page", () => {
  const made = generated([base, anOccasion("independence-day", withEntry({ key: "independence-day" }))]);
  expect(made["registry.generated.ts"]).toContain('"independence-day": () => import("./independence-day/index.tsx"),');
  expect(made["registry.generated.ts"]).toContain('"occasion":"independence-day"');
  expect(made["colours.generated.css"]).toContain(':root[data-occasion="independence-day"]');
});

test("the registry only names a folder for later: the page's main bundle takes none of a theme's art", () => {
  const registry = generated([base, christmas])["registry.generated.ts"];
  expect(registry.match(/^import (?!type).*$/gm)).toBeNull();
  expect(registry).toContain('"christmas": () => import("./christmas/index.tsx"),');
  expect(registry).toContain(
    '{"key":"christmas-angel","name":"Christmas: the angel","group":"holiday","tab":"👼","occasion":"christmas","crosser":{"rolls":false},"corner":{"pass":"flown-over"},"drawnWords":true,"byTimeOfDay":false},',
  );
});

test("the registry says which looks draw their corner by the time of day: those with an evening part", () => {
  const evening = { corner: { art: <circle r="9" /> } };
  const facts = (made: string) =>
    Object.fromEntries(
      [...made.matchAll(/^ {2}(\{.*\}),$/gm)].map(([, line]) => JSON.parse(line)).map(({ key, byTimeOfDay }) => [key, byTimeOfDay]),
    );
  const registry = generated([
    base,
    anOccasion("one", {
      colours,
      themes: [
        { ...entry, key: "one", evening },
        { ...entry, key: "two" },
      ],
    }),
  ])["registry.generated.ts"];
  expect(facts(registry)).toEqual({ thanksgiving: false, one: true, two: false });
});

test("a build fails when the main bundle, or a file it needs, holds a theme's folder", () => {
  const made = (imports: string[], moduleIds: string[]) => ({ type: "chunk", imports, moduleIds });
  const main = {
    ...made(["shared.js"], ["/x/frontend/src/main.tsx", "/x/frontend/src/themes/index.ts"]),
    facadeModuleId: "/x/frontend/src/main.tsx",
  };
  const asleep = made([], ["/x/frontend/src/themes/easter/spring.tsx"]);
  expect(themeModulesInMain({ "main.js": main, "shared.js": made([], []), "easter.js": asleep }, "src/main.tsx")).toEqual([]);
  expect(themeModulesInMain({ "main.js": main, "shared.js": asleep }, "src/main.tsx")).toEqual([
    "/x/frontend/src/themes/easter/spring.tsx",
  ]);
  // Storybook's own build has another entry, and stays out of it.
  expect(themeModulesInMain({ "shared.js": asleep }, "src/main.tsx")).toEqual([]);
  // The look picker's mascots come only when it shows them.
  const mascots = made([], ["/x/frontend/src/themes/mascots.generated.ts"]);
  expect(themeModulesInMain({ "main.js": main, "shared.js": made([], []), "mascots.js": mascots }, "src/main.tsx")).toEqual([]);
  expect(themeModulesInMain({ "main.js": main, "shared.js": mascots }, "src/main.tsx")).toEqual([
    "/x/frontend/src/themes/mascots.generated.ts",
  ]);
});

test("each look names its group, and the picker's facts carry it", () => {
  const groups = Object.keys(LOOK_GROUPS);
  for (const entry of folders.flatMap(({ module }) => module.themes)) expect(groups, entry.key).toContain(entry.group);
  const named = Object.fromEntries(folders.flatMap(({ module }) => module.themes.map(({ key, group }) => [key, group])));
  expect(Object.fromEntries(THEMES.map(({ key, group }) => [key, group]))).toEqual(named);
});

test("the facts say of each look what its folder says: whether its crosser rolls, what a pass does with its corner, whether its drawings show words, and whether it draws its corner by the time of day", () => {
  const facts = THEMES.map(({ key, crosser, corner, drawnWords, byTimeOfDay }) => [
    key,
    { rolls: crosser.rolls, pass: corner.pass, drawnWords, byTimeOfDay },
  ]);
  const folder = folders
    .flatMap(({ module }) => module.themes)
    .map(({ key, crosser, corner, drawnWords, evening }) => [
      key,
      { rolls: crosser.rolls, pass: corner.pass, drawnWords, byTimeOfDay: evening !== undefined },
    ]);
  expect(Object.fromEntries(facts)).toEqual(Object.fromEntries(folder));
});

// What a pass does with each look's corner. The three bumped looks and the looks whose crosser flies are as they were
// before the corner could make room; each look whose crosser walks or rolls has its corner make room, but for the ones
// named "behind" here, whose corner is scenery the crosser walks behind.
const PASSES: Record<string, string[]> = {
  bumped: ["thanksgiving", "christmas-santa", "easter-spring"],
  "flown-over": [
    "baby-shower",
    "birthday",
    "bridal-shower",
    "christmas-angel",
    "easter-sunrise",
    "graduation",
    "halloween",
    "independence-day",
    "new-years-eve",
    "st-patricks",
    "vacation",
    "valentines",
    "wedding",
  ],
  "makes-room": [
    "anniversary",
    "date",
    "engagement",
    "fathers-day",
    "game-day-baseball",
    "game-day-basketball",
    "game-day-football",
    "get-together",
    "housewarming",
    "mothers-day",
    "new-job",
    "retirement",
  ],
  behind: [],
};
test("each look's corner does what this list says in a pass: the bumped and the flown-over looks are as they were, and the others make room", () => {
  const byPass = Object.fromEntries(Object.keys(PASSES).map((pass) => [pass, [] as string[]]));
  for (const { key, corner } of folders.flatMap(({ module }) => module.themes)) byPass[corner.pass]?.push(key);
  expect(Object.fromEntries(Object.entries(byPass).map(([pass, keys]) => [pass, keys.toSorted()]))).toEqual(
    Object.fromEntries(Object.entries(PASSES).map(([pass, keys]) => [pass, keys.toSorted()])),
  );
});

test("a look with an evening part wears its evening corner in the evening, the same object at each render, and its own by day", async () => {
  const { entry, leave } = await aLookByTimeOfDay();
  try {
    const worn = renderHook(({ time }) => useWornTheme(BY_TIME_OF_DAY, time, "families"), {
      initialProps: { time: "evening" as "day" | "evening" },
    });
    const evening = worn.result.current;
    expect(evening.corner).toEqual({ art: entry.evening?.corner.art, pass: entry.corner.pass });
    expect(evening.corner.art).toBe(entry.evening?.corner.art);
    expect(evening.falling).toBe(entry.falling);
    worn.rerender({ time: "evening" });
    expect(worn.result.current).toBe(evening);
    worn.rerender({ time: "day" });
    expect(worn.result.current.corner).toBe(entry.corner);
  } finally {
    leave();
  }
});

test("a look with no evening part is the same look at either time of day", () => {
  const worn = renderHook(({ time }) => useWornTheme("christmas-santa", time, "families"), {
    initialProps: { time: "day" as "day" | "evening" },
  });
  const day = worn.result.current;
  worn.rerender({ time: "evening" });
  expect(worn.result.current).toBe(day);
});

// The friends' get-together's walker, as each gathering hears it.
const TO_A_GROUP: [string, ...string[]] = ["Room for one more!", "Scoot over!", "The more the merrier!"];
const TO_ONE: [string, ...string[]] = ["Saved you a seat!", "Can't wait!", "See you soon!"];

test("the friends' get-together's walker says its words for one person to an event for one person, and a group's to families and friends", async () => {
  await loadTheme("get-together");
  const worn = renderHook(({ gathering }) => useWornTheme("get-together", "day", gathering), {
    initialProps: { gathering: "one" as Gathering },
  });
  const one = worn.result.current;
  expect(one.crosser.says).toEqual(TO_ONE);
  worn.rerender({ gathering: "one" });
  expect(worn.result.current).toBe(one);
  for (const gathering of ["families", "friends"] as const) {
    worn.rerender({ gathering });
    expect(worn.result.current.crosser.says).toEqual(TO_A_GROUP);
  }
  const { container } = render(
    <ThemeContext.Provider value={one}>
      <Scene />
    </ThemeContext.Provider>,
  );
  expect(container.querySelector(".strutter .speech")?.textContent).toBe("Saved you a seat!");
});

test("a look with no words for one person is the same look for every gathering", async () => {
  await loadTheme("christmas-santa");
  const worn = renderHook(({ gathering }) => useWornTheme("christmas-santa", "day", gathering), {
    initialProps: { gathering: "families" as Gathering },
  });
  const families = worn.result.current;
  worn.rerender({ gathering: "one" });
  expect(worn.result.current).toBe(families);
});

test("the look picker has a mascot for each look: its drawing, still, on its link picture's ground", () => {
  expect(Object.keys(MASCOTS).sort()).toEqual(THEMES.map(({ key }) => key).sort());
  for (const card of cards) {
    const mascot = MASCOTS[card.key];
    expect(mascot.ground, card.key).toEqual([card.stops[1], card.stops[0]]);
    expect(mascot.says, card.key).toBe(card.says);
    expect(mascot.art, card.key).toContain("<");
    expect(mascot.art, card.key).not.toContain("<style");
  }
});

const ROOT = ':root[data-occasion="christmas"]';
const [LIGHT, DARK] = [`${ROOT}:not([data-theme="dark"])`, `${ROOT}[data-theme="dark"]`];
const tokens = (css: string, selector: string) => {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...block.matchAll(/(--[\w-]+): (.+);/g)].map(([, name, value]) => [name, value]));
};

test("each look's rule names the same colours, so that neither look can inherit the other's", () => {
  const css = generated([base, christmas])["colours.generated.css"];
  const names = (selector: string) =>
    Object.keys(tokens(css, selector))
      .filter((name) => name !== "--good")
      .sort();
  expect(names(LIGHT).length).toBeGreaterThanOrEqual(LOOK_NAMES.length);
  expect(names(DARK)).toEqual(names(LIGHT));
});

test("every generated rule names a look, so that none ties with the dark rule of styles.css", () => {
  const css = generated([base, christmas])["colours.generated.css"];
  expect([...css.matchAll(/^(\S.*) \{$/gm)].map(([, selector]) => selector)).toEqual([LIGHT, DARK]);
});

test("Christmas's colours reach their tokens, each look with its own", () => {
  const css = generated([base, christmas])["colours.generated.css"];
  const fromLook = (look: Look) => ({
    "--card": look.card,
    "--ink": look.ink,
    "--accent-text": look.accentText,
    "--soft-text": look.softText,
    "--amber": look.amber,
    "--quiet-text": look.quietText,
    "--bar": look.bar,
    "--speech": look.speech,
    "--tile-top": look.tileTop,
    "--tile-bottom": look.tileBottom,
    "--field": look.field,
    "--panel": look.panel,
    "--title-text": look.titleText,
  });
  const shared = {
    "--button": colours.button.ground,
    "--button-hover": colours.button.hover,
    "--button-words": colours.button.words,
    "--tile-odd-top": colours.tileOdd[0],
    "--tile-odd-bottom": colours.tileOdd[1],
    "--rule": `linear-gradient(90deg, ${colours.ruleStart}, var(--amber), transparent)`,
    "--shower-0": colours.shower.colours[0],
    "--shower-4": colours.shower.colours[4],
    "--shower-radius": "50%",
  };
  expect(tokens(css, LIGHT)).toMatchObject({
    ...fromLook(colours.light),
    ...shared,
    "--chip": "rgba(230, 193, 92, 0.32)",
    "--accent-line": "rgba(158, 27, 36, 0.4)",
    "--badge": colours.light.bar,
    "--note-text": colours.light.card,
  });
  expect(tokens(css, DARK)).toMatchObject({
    ...fromLook(colours.dark),
    ...shared,
    "--chip": "rgba(230, 193, 92, 0.24)",
    "--accent-line": "rgba(230, 193, 92, 0.5)",
    "--badge": colours.dark.ink,
    "--good": colours.dark.good as string,
  });
});

const SOUND = /\.(m4a|mp3|ogg|opus|wav|aac|flac)$/;
test("no two theme folders hold the same sound, and each sound has its note beside it", () => {
  const seen = new Map<string, string>();
  const problems: string[] = [];
  for (const { folder } of folders) {
    const place = join(import.meta.dir, folder);
    for (const name of readdirSync(place).filter((one) => SOUND.test(one))) {
      const bytes = readFileSync(join(place, name)).toString("base64");
      const other = seen.get(bytes);
      if (other) problems.push(`${folder}/${name} is the same recording as ${other}`);
      seen.set(bytes, `${folder}/${name}`);
      if (!existsSync(join(place, name.replace(SOUND, ".md")))) problems.push(`${folder}/${name} has no .md note beside it`);
    }
  }
  expect(problems).toEqual([]);
});

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const part = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (one: string, two: string) => {
  const [dark, light] = [luminance(one), luminance(two)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
};

const cards = await previewCards();

test("each theme has a link picture's card, its words can be read, and it has a drawing", () => {
  expect(cards.map(({ key }) => key)).toEqual(THEMES.map(({ key }) => key));
  for (const card of cards) {
    for (const stop of card.stops) {
      expect(contrast(card.words, stop)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(card.eyebrow, stop)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(card.speechWords, card.speech)).toBeGreaterThanOrEqual(4.5);
    expect(card.art).toContain("<");
    expect(card.occasion).not.toContain(":");
  }
});

test("a look's picture takes the place of its mascot and its words on its card, and a look with none shows its mascot", () => {
  const mascot = cardOf({ ...entry, picture: undefined }, colours);
  const drawn = cardOf({ ...entry, picture: { art: <circle className="the-picture" r="9" />, says: "He is Risen!" } }, colours);
  expect(drawn.art).toContain("the-picture");
  expect(drawn.art).not.toContain(mascot.art);
  expect(drawn.says).toBe("He is Risen!");
  // A picture that says nothing of its own keeps the mascot's first words.
  expect(cardOf({ ...entry, picture: { art: <circle r="9" /> } }, colours).says).toBe([entry.thanks.says].flat()[0]);
  expect(mascot.says).toBe([entry.thanks.says].flat()[0]);
});

test("an email picture's frames last no longer than its motion, and the last is its end, also at the most seconds", () => {
  for (const seconds of [0.5, 3.4, 3.6, 4.2, 4.95, 5]) {
    const card = cardOf({ ...entry, motion: { ...entry.motion, seconds } }, colours);
    const { at, hundredths } = card.film;
    expect(at.length * hundredths * 10).toBeLessThanOrEqual(seconds * 1000);
    expect(at[0]).toBe(0);
    expect(at.at(-1)).toBeCloseTo(seconds * 1000, 6);
  }
  expect(frameTimes(5).length).toBe(83);
});

const DATE_OR_HOUR = /\d|\b(am|pm)\b|january|february|march|april|may|june|july|august|september|october|november|december/i;

test("no link picture is made with a date or an hour, and the plain picture names no occasion", () => {
  for (const { key, occasion, says } of cards) expect(`${occasion} ${says}`, key).not.toMatch(DATE_OR_HOUR);
  const page = new DOMParser().parseFromString(
    readFileSync(join(import.meta.dirname, "../../../tools/preview-card.html"), "utf8"),
    "text/html",
  );
  const words = page.body.textContent ?? "";
  expect(words).toContain("You're invited");
  expect(words).not.toMatch(DATE_OR_HOUR);
  for (const { occasion, says } of cards) {
    expect(words).not.toContain(occasion);
    expect(words).not.toContain(says);
  }
});

const mailColours = (made: Record<string, string>) => {
  const text = made["mail_colours.py"];
  return JSON.parse(text.slice(text.indexOf("{")));
};

test("a reply email wears its occasion's colours: the card's in each look, the button's, and the link picture's ground", () => {
  const { christmas: mail } = mailColours(generated([base, christmas]));
  const part = (look: Look) => ({ card: look.card, ink: look.ink, accentText: look.accentText, softText: look.softText });
  expect(mail).toMatchObject({
    ground: colours.dark.tileTop,
    groundText: colours.dark.ink,
    light: part(colours.light),
    dark: part(colours.dark),
    button: { ground: colours.button.ground, words: colours.button.words },
  });
  expect(mail.light.line).toMatch(/^#[0-9a-f]{6}$/);
});

test("the page's own look reaches a reply email from styles.css, with its dark rule over its plain one", () => {
  const { thanksgiving: mail } = mailColours(generated([base, christmas]));
  // Copied from `styles.css`, as CREAM is: the generator reads that file itself.
  expect(mail).toMatchObject({
    ground: "#4b301b",
    groundText: "#f3e9d8",
    light: { card: CREAM, ink: ON_AMBER, accentText: "#8a4e12", softText: "#5c4030" },
    dark: { card: "#1e1510", ink: "#f3e9d8", accentText: "#e8b15a", softText: "#cdbfa9" },
    button: { ground: "#e8b15a", words: ON_AMBER },
  });
});

test("the generator refuses a styles.css that does not give the page's own look a colour the email needs", () => {
  expect(() => generated([base, christmas], ":root {\n  --card: #f6efe2;\n}\n")).toThrow("styles.css: the page's own look has no --ink");
  const styles = pageStyles();
  expect(() => generated([base, christmas], `${styles}\n:root[data-theme="dark"] {\n  --card: red;\n}\n`)).toThrow(
    "styles.css: the page's own look has no --card",
  );
  // A rule inside another, or inside `@media`, is not the page's own look.
  expect(mailColours(generated([base, christmas], `${styles}\n@media print {\n  :root {\n    --card: #ffffff;\n  }\n}\n`))).toEqual(
    mailColours(generated([base, christmas])),
  );
});
