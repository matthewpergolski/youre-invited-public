import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cardOf } from "./preview-cards";
import {
  CORNER_PASSES,
  type Colours,
  type Hex,
  LOOK_GROUPS,
  LOOK_NAMES,
  type Look,
  type MascotCard,
  type ShowerShape,
  type ThemeModule,
} from "./theme";

// `bun run themes` makes the five generated files from the theme folders, and from `styles.css` for the page's own look. They are committed, because the deploy
// runs no generator.

export type Occasion = { folder: string; module: ThemeModule };

const HERE = import.meta.dir;
const PLACES = {
  "registry.generated.ts": HERE,
  "mascots.generated.ts": HERE,
  "colours.generated.css": HERE,
  "theme_list.py": join(HERE, "../../../backend/events"),
  "mail_colours.py": join(HERE, "../../../backend/events"),
};
const STYLES = join(HERE, "../styles.css");
type FileName = keyof typeof PLACES;

// A key fits a column of 30 characters. A `</script>` in one would end the script in the page's head.
const KEY = /^[a-z][a-z0-9-]{0,29}$/;
const FOLDER = /^[a-z]+(-[a-z]+)*$/;
const HEX = /^#[0-9a-f]{6}$/i;
// The email's moving picture lasts this long at most, and its drawing is still for the first of these seconds. The
// backend's picture tests read both from `theme_list.py`.
const MOTION_SECONDS = 5;
const MOTION_HOLD_SECONDS = 0.2;

const COLOUR_PARTS = ["light", "dark", "button", "tileOdd", "ruleStart", "shower"] as const satisfies (keyof Colours)[];
const SHOWER_SHAPES: Record<ShowerShape, { width: string; height: string; radius: string }> = {
  leaf: { width: "13px", height: "19px", radius: "80% 0 80% 0" },
  round: { width: "11px", height: "11px", radius: "50%" },
};

function allHexes(colours: Colours): Hex[] {
  const looks = [colours.light, colours.dark].flatMap((look) => LOOK_NAMES.map((name) => look[name]));
  return [
    ...looks,
    ...(colours.dark.good ? [colours.dark.good] : []),
    colours.button.ground,
    colours.button.hover,
    colours.button.words,
    ...colours.tileOdd,
    colours.ruleStart,
    ...colours.shower.colours,
  ];
}

// The type check cannot see a colour's form, a key's length, a repeated key, or how many folders have no colours.
function problemsOf(occasions: Occasion[]): string[] {
  const problems: string[] = [];
  const bases = occasions.filter(({ module }) => module?.colours === null).map(({ folder }) => folder);
  if (bases.length !== 1)
    problems.push(`one folder must have "colours: null", the page's own look. These do: ${bases.join(", ") || "none"}`);
  const seen = new Map<string, string>();
  for (const { folder, module } of occasions) {
    if (!FOLDER.test(folder)) problems.push(`the folder name "${folder}" must be small letters, with one hyphen between words`);
    if (!module) {
      problems.push(`${folder}: it has no default export`);
      continue;
    }
    if (!module.themes?.length) {
      problems.push(`${folder}: its default export has no themes`);
      continue;
    }
    for (const { key, tab, group, drawnWords, crosser, corner, motion } of module.themes) {
      if (!KEY.test(key)) problems.push(`${folder}: the key "${key}" must be small letters, digits, and hyphens, 30 at most`);
      if (seen.has(key)) problems.push(`${folder}: the key "${key}" is also in ${seen.get(key)}`);
      seen.set(key, folder);
      if (!tab) problems.push(`${folder}: the key "${key}" has no tab emoji`);
      if (!Object.hasOwn(LOOK_GROUPS, group))
        problems.push(`${folder}: the key "${key}" has the group "${group}"; one of ${Object.keys(LOOK_GROUPS).join(", ")}`);
      // The shared look tests read these two from the registry: each look says each one, true or false.
      if (typeof drawnWords !== "boolean")
        problems.push(`${folder}: the key "${key}" does not say whether its drawings show words ("drawnWords")`);
      if (typeof crosser?.rolls !== "boolean")
        problems.push(`${folder}: the key "${key}" does not say whether its crosser rolls ("crosser.rolls")`);
      if (!CORNER_PASSES.includes(corner?.pass))
        problems.push(
          `${folder}: the key "${key}" does not say what a pass does with its corner ("corner.pass": ${CORNER_PASSES.join(", ")})`,
        );
      // A crosser that flies is drawn above the corner (styles.css, `.strutter.flies`), and one that walks or rolls is not.
      else if (Boolean(crosser?.flies) !== (corner.pass === "flown-over"))
        problems.push(
          `${folder}: the key "${key}" has a crosser that ${crosser?.flies ? "flies" : "does not fly"}, and a corner it passes "${corner.pass}"; "flown-over" is for a crosser that flies, and only for one`,
        );
      // No motion goes on that a reader cannot stop.
      if (!(motion?.seconds > 0 && motion.seconds <= MOTION_SECONDS))
        problems.push(`${folder}: the key "${key}" moves in its email picture for ${motion?.seconds} s; ${MOTION_SECONDS} at most`);
      for (const move of motion?.moves ?? []) {
        const starts = move.of === "drawing" ? move.start * motion.seconds : MOTION_HOLD_SECONDS;
        if (starts < MOTION_HOLD_SECONDS - 1e-9)
          problems.push(
            `${folder}: the key "${key}" starts a move of its email picture at ${+starts.toFixed(3)} s; not before ${MOTION_HOLD_SECONDS} s`,
          );
      }
    }
    if (module.colours === undefined) problems.push(`${folder}: its default export has no "colours"`);
    if (!module.colours) continue;
    const absent = COLOUR_PARTS.filter((part) => !module.colours?.[part]);
    for (const part of absent) problems.push(`${folder}: its colours have no ${part}`);
    if (absent.length) continue;
    for (const [look, colours] of Object.entries({ light: module.colours.light, dark: module.colours.dark })) {
      for (const name of LOOK_NAMES) if (!colours[name]) problems.push(`${folder}: ${look} has no ${name}`);
    }
    for (const hex of allHexes(module.colours).filter((one) => one && !HEX.test(one))) {
      problems.push(`${folder}: "${hex}" is not a colour of the form #rrggbb`);
    }
  }
  return problems;
}

function registry(occasions: Occasion[]): string {
  const facts = occasions.flatMap(({ folder, module }) =>
    module.themes.map(
      ({ key, name, group, tab, drawnWords, crosser, corner, evening }) =>
        `  ${JSON.stringify({ key, name, group, tab, occasion: folder, crosser: { rolls: crosser.rolls }, corner: { pass: corner.pass }, drawnWords, byTimeOfDay: evening !== undefined })},`,
    ),
  );
  const art = occasions.map(({ folder }) => `  ${JSON.stringify(folder)}: () => import("./${folder}/index.tsx"),`);
  return [
    "// Made by `bun run themes` from the folders here. Do not edit.",
    'import type { ThemeFacts, ThemeModule } from "./theme";',
    "",
    "export const THEME_FACTS: ThemeFacts[] = [",
    ...facts,
    "];",
    "",
    "export const THEME_ART: Record<string, () => Promise<{ default: ThemeModule }>> = {",
    ...art,
    "};",
    "",
  ].join("\n");
}

// The look picker's drawings: the link picture's mascot of each look, on that picture's ground. Its own file, which
// only the picker imports, with import(): the guest's page never loads it (`art-stays-out.ts`).
function mascots(occasions: Occasion[]): string {
  const cards = occasions.flatMap(({ module }) =>
    module.themes.map((entry) => {
      const { art, stops, says } = cardOf(entry, module.colours);
      // A drawing's own style rules only make it move. A card holds still, and leaves the page's rules as they are.
      const card: MascotCard = { art: art.replace(/<style>[\s\S]*?<\/style>/g, ""), ground: [stops[1], stops[0]], says };
      return `  ${JSON.stringify(entry.key)}: ${JSON.stringify(card)},`;
    }),
  );
  return [
    "// Made by `bun run themes` from the folders here. Do not edit.",
    'import type { MascotCard } from "./theme";',
    "",
    "export const MASCOTS: Record<string, MascotCard> = {",
    ...cards,
    "};",
    "",
  ].join("\n");
}

const seeThrough = (hex: Hex, alpha: number) => {
  const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

function lookTokens(look: Look, soft: { accentLine: number; chip: number }): Record<string, string> {
  return {
    "--card": look.card,
    "--ink": look.ink,
    "--accent-text": look.accentText,
    "--soft-text": look.softText,
    "--amber": look.amber,
    "--quiet-text": look.quietText,
    "--line-soft": seeThrough(look.ink, 0.16),
    "--bar": look.bar,
    "--speech": look.speech,
    "--speech-text": look.ink,
    "--tile-top": look.tileTop,
    "--tile-bottom": look.tileBottom,
    "--field": look.field,
    "--panel": look.panel,
    "--title-text": look.titleText,
    "--accent-line": seeThrough(look.accentText, soft.accentLine),
    "--chip": seeThrough(look.amber, soft.chip),
  };
}

const rule = (selector: string, tokens: Record<string, string>) =>
  [`${selector} {`, ...Object.entries(tokens).map(([name, value]) => `  ${name}: ${value};`), "}"].join("\n");

// Each token goes in both look rules, which outrank the dark rule of `styles.css` by specificity, so the order of the
// two files does not matter. A rule of `:root[data-occasion]` alone would tie with that dark rule, and the later file
// would win.
function occasionCss(folder: string, colours: Colours): string {
  const root = `:root[data-occasion="${folder}"]`;
  const { light, dark, button, tileOdd, ruleStart, shower } = colours;
  const shape = SHOWER_SHAPES[shower.shape];
  const shared = {
    "--button": button.ground,
    "--button-hover": button.hover,
    "--button-words": button.words,
    "--tile-odd-top": tileOdd[0],
    "--tile-odd-bottom": tileOdd[1],
    "--rule": `linear-gradient(90deg, ${ruleStart}, var(--amber), transparent)`,
    ...Object.fromEntries(shower.colours.map((colour, nth) => [`--shower-${nth}`, colour])),
    "--shower-width": shape.width,
    "--shower-height": shape.height,
    "--shower-radius": shape.radius,
  };
  return [
    rule(`${root}:not([data-theme="dark"])`, {
      ...lookTokens(light, { accentLine: 0.4, chip: 0.32 }),
      "--badge": light.bar,
      "--badge-text": light.card,
      "--note": light.bar,
      "--note-text": light.card,
      ...shared,
    }),
    rule(`${root}[data-theme="dark"]`, {
      ...lookTokens(dark, { accentLine: 0.5, chip: 0.24 }),
      "--badge": dark.ink,
      "--badge-text": dark.card,
      "--note": dark.bar,
      "--note-text": "var(--cream)",
      ...(dark.good ? { "--good": dark.good } : {}),
      ...shared,
    }),
  ].join("\n\n");
}

function coloursCss(occasions: Occasion[]): string {
  const blocks = occasions.flatMap(({ folder, module }) => (module.colours ? [occasionCss(folder, module.colours)] : []));
  return ["/* Made by `bun run themes` from each folder's colours. Do not edit. */", ...blocks, ""].join("\n\n");
}

function themeList(occasions: Occasion[]): string {
  const table = Object.fromEntries(
    occasions.flatMap(({ folder, module }) => module.themes.map(({ key, tab }) => [key, { occasion: folder, tab }])),
  );
  return [
    '"""Made by `bun run themes` in frontend/, from the folders in frontend/src/themes/. Do not edit."""',
    "",
    "# The email's moving picture lasts this long at most, and its drawing is still for the first of these seconds.",
    `MOTION_SECONDS = ${MOTION_SECONDS}`,
    `MOTION_HOLD_SECONDS = ${MOTION_HOLD_SECONDS}`,
    "",
    `THEMES = ${JSON.stringify(table, null, 4)}`,
    "",
  ].join("\n");
}

// What a reply email takes of an occasion's colours (`backend/events/mail.py`).
type MailLook = Pick<Look, "card" | "ink" | "accentText" | "softText" | "tileTop">;
type MailSource = { light: MailLook; dark: MailLook; button: Pick<Colours["button"], "ground" | "words"> };
const PAGE_TOKENS = { card: "--card", ink: "--ink", accentText: "--accent-text", softText: "--soft-text", tileTop: "--tile-top" } as const;

// The custom properties of each top-level rule of exactly this selector, later ones over earlier ones. A rule inside
// `@media` or another rule is indented, so it is not read: the page's own look is what holds always.
function rootTokens(css: string, selector: string): Record<string, string> {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const bodies = [...plain.matchAll(/^([^\s{};][^{};]*?)\s*\{([^{}]*)\}/gm)]
    .filter(([, found]) => found === selector)
    .map(([, , body]) => body);
  return Object.fromEntries(
    bodies.flatMap((body) => [...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()])),
  );
}

// `colours: null` is the page's own look, whose colours are in `styles/base.css`: its plain `:root` rules, and its dark rule
// over them. A `var(--other)` is followed, in the look it is in.
function pageMailSource(css: string): MailSource {
  const light = rootTokens(css, ":root");
  const dark = { ...light, ...rootTokens(css, ':root[data-theme="dark"]') };
  const value = (tokens: Record<string, string>, name: string): Hex => {
    const followed = /^var\((--[\w-]+)\)$/.exec(tokens[name] ?? "");
    const found = followed ? value(tokens, followed[1]) : tokens[name];
    if (!found || !HEX.test(found)) throw new Error(`styles.css: the page's own look has no ${name} of the form #rrggbb`);
    return found as Hex;
  };
  const look = (tokens: Record<string, string>) =>
    Object.fromEntries(Object.entries(PAGE_TOKENS).map(([part, name]) => [part, value(tokens, name)])) as MailLook;
  return { light: look(light), dark: look(dark), button: { ground: value(light, "--button"), words: value(light, "--button-words") } };
}

// A rule between two rows: the ink over the card at 16%, as `--line-soft` is on the page. As one colour, because an
// email app may not mix one that is see-through.
const mixed = (over: Hex, under: Hex, alpha: number) => {
  const part = (hex: Hex, at: number) => Number.parseInt(hex.slice(at, at + 2), 16);
  return `#${[1, 3, 5]
    .map((at) =>
      Math.round(part(over, at) * alpha + part(under, at) * (1 - alpha))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
};

// The ground is the middle colour of the link picture's own ground (`preview-cards.tsx`), and its words are the picture's.
function mailColoursOf({ light, dark, button }: MailSource) {
  const card = (look: MailLook) => ({
    card: look.card,
    ink: look.ink,
    accentText: look.accentText,
    softText: look.softText,
    line: mixed(look.ink, look.card, 0.16),
  });
  return {
    ground: dark.tileTop,
    groundText: dark.ink,
    light: card(light),
    dark: card(dark),
    button: { ground: button.ground, words: button.words },
  };
}

function mailColours(occasions: Occasion[], pageCss: string): string {
  const table = Object.fromEntries(
    occasions.map(({ folder, module }) => [folder, mailColoursOf(module.colours ?? pageMailSource(pageCss))]),
  );
  return [
    '"""Made by `bun run themes` in frontend/, from the folders in frontend/src/themes/ and from styles.css. Do not edit."""',
    "",
    "# The colours of a reply email, for each occasion: its card in the light and the dark look, its button, and the",
    "# ground of its link picture.",
    `COLOURS = ${JSON.stringify(table, null, 4)}`,
    "",
  ].join("\n");
}

// The page's styles whole: styles.css with each part it imports from styles/ in the place of its `@import`.
export const pageStyles = () =>
  readFileSync(STYLES, "utf8").replace(/^@import "\.\/(styles\/[\w-]+\.css)";$/gm, (_, part) =>
    readFileSync(join(HERE, "..", part), "utf8"),
  );

export function generated(occasions: Occasion[], pageCss = pageStyles()): Record<FileName, string> {
  const problems = problemsOf(occasions);
  if (problems.length) throw new Error(`The theme folders have problems:\n- ${problems.join("\n- ")}`);
  const order = (occasion: Occasion) => (occasion.module.colours === null ? "" : occasion.folder);
  const ordered = occasions.toSorted((one, two) => order(one).localeCompare(order(two)));
  return {
    "registry.generated.ts": registry(ordered),
    "mascots.generated.ts": mascots(ordered),
    "colours.generated.css": coloursCss(ordered),
    "theme_list.py": themeList(ordered),
    "mail_colours.py": mailColours(ordered, pageCss),
  };
}

export async function readFolders(): Promise<Occasion[]> {
  const folders = readdirSync(HERE, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  return Promise.all(folders.map(async (folder) => ({ folder, module: (await import(`./${folder}/index.tsx`)).default as ThemeModule })));
}

if (import.meta.main) {
  const outAt = process.argv.indexOf("--out");
  const out = outAt > 0 ? process.argv[outAt + 1] : null;
  const files = Object.entries(generated(await readFolders())) as [FileName, string][];
  for (const [name, text] of files) writeFileSync(join(out ?? PLACES[name], name), text);
}
