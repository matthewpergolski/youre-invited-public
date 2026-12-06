import type { ReactNode } from "react";

// A theme is the look only. The event's words, its picture, and its menu are the host's in every theme.
//
// To add one: copy a folder here, change what is in it, and run `cd frontend && bun run themes`. The generator copies
// each theme's facts into the registry. The page loads a folder's own file only when it shows that theme. Then
// `node tests/browser/preview.mjs <key>` makes its link picture and its email's moving picture. A shape that two looks
// share (a glint, a heart, an eye) is in `src/drawing.tsx`: import it from there, and put a new shared one there.
//
// Art is drawn on a 64 by 64 grid, unless a crosser gives its own box. A crosser goes left to right, so it faces right.

export const LOOK_NAMES = [
  "card",
  "ink",
  "accentText",
  "softText",
  "amber",
  "quietText",
  "bar",
  "speech",
  "tileTop",
  "tileBottom",
  "field",
  "panel",
  "titleText",
] as const;

export type Hex = `#${string}`;
export type Look = Record<(typeof LOOK_NAMES)[number], Hex>;
export type ShowerShape = "leaf" | "round";

export type Colours = {
  light: Look;
  dark: Look & { good?: Hex };
  button: { ground: Hex; hover: Hex; words: Hex };
  tileOdd: [top: Hex, bottom: Hex];
  ruleStart: Hex;
  shower: { colours: [Hex, Hex, Hex, Hex, Hex]; shape: ShowerShape };
};

export type Falling = [art: ReactNode, size: number, leftPercent: number, says?: string];
// Several sayings take turns.
export type Mascot = { art: ReactNode; says: string | string[] };

// The email's moving picture is the link's picture, with these moves for `seconds` (5 at most), then still. It is data
// only: the page never plays it, and `tests/browser/preview.mjs` films it the same way for every theme.
export type Motion = { seconds: number; moves: [Move, ...Move[]] };

// A pose: what the maker moves, and the easing to the next pose. At rest, a transform is "none" and an opacity is 1.
export type Pose = { transform?: string; opacity?: number; easing?: string };

// The link picture's drawing (`picture`) moves through its poses, at even steps between `start` and `end`, the shares
// of the motion's seconds. Before and after, it is at rest, so the first and the last frames are the link's picture.
// The move turns the whole drawing, or each element of it with the class `part`, about `origin`: in the drawing's
// units for a part ("46px 10px"), in the picture's for the whole ("50% 100%").
export type DrawingMove = { of: "drawing"; part?: string; origin?: string; start: number; end: number; poses: Pose[] };
// The look's crosser starts just off the picture's left edge, `top` pixels down and `height` tall in its 1200 by 630,
// and these keyframes carry it. It ends off the picture, so it is at rest there too.
export type CrosserMove = { of: "crosser"; top: number; height: number; keyframes: Keyframe[] };
export type Move = DrawingMove | CrosserMove;

// The kinds of look, in the order the look picker shows them, each with its heading there.
export const LOOK_GROUPS = {
  holiday: "Holidays",
  party: "Parties and life events",
  "game-day": "Game day",
} as const;
export type LookGroup = keyof typeof LOOK_GROUPS;

// What a pass of the crosser does with the corner (scene.ts):
// - "bumped": the crosser lobs it off the page, and a new one falls back into its place.
// - "flown-over": the crosser flies, and keeps clear above it. Each crosser that flies, and only one that flies.
// - "makes-room": the corner moves up out of the crosser's way as it comes near, and settles back once it has gone by.
// - "behind": the crosser passes behind it, as scenery it walks behind.
// Where the card is over the corner, the corner is out of the card's way already, and a pass does nothing with it.
export const CORNER_PASSES = ["bumped", "flown-over", "makes-room", "behind"] as const;
export type CornerPass = (typeof CORNER_PASSES)[number];

export type ThemeEntry = {
  key: string;
  name: string;
  group: LookGroup;
  // Whether its drawings show words (a sign, a card, a calendar page) before or after a reply, or on the welcome back.
  // The browser test of drawn words fails a look that draws words and says false, or says true and draws none.
  drawnWords: boolean;
  tab: string;
  small: (nth: number) => ReactNode;
  falling: Falling[];
  // The small drawings on the table's seats that have no dish, one a household, on the 64 by 64 grid (`marksOf`). With
  // none, the distinct drawings of `falling`, in their order. Give a list when a falling drawing reads badly that small.
  marks?: ReactNode[];
  // One that flies floats over the ground; one that glides rises and falls a little; one that rolls keeps its wheels
  // (or its foot, or a paw of legs that run in its drawing) on the ground and does not rock. The others walk and rock.
  crosser: {
    art: ReactNode;
    box: string;
    wide: boolean;
    flies: boolean;
    glides?: boolean;
    rolls: boolean;
    says: [string, ...string[]];
  };
  // The drawing in the bottom corner, and what a pass does with it (`CornerPass`).
  corner: { art: ReactNode; pass: CornerPass };
  // A look that draws its corner by the event's time of day (`TimeOfDay`): `corner` is its day, and this its evening.
  // A look without it draws the same at any time. A pass does the same with either.
  evening?: { corner: Pick<ThemeEntry["corner"], "art"> };
  // What its crosser says to an event for one person (Who's invited: Just one person, `gathering.ts`), in place of
  // `crosser.says`, when that reads as a group invite. A look without it says the same to any gathering.
  forOne?: { crosser: Pick<ThemeEntry["crosser"], "says"> };
  // Beside "Thank you", and the two by the maker's line. `answered`: what stands beside "Thank you" for each reply, in
  // place of `art`, with a sign to read, so it is drawn larger.
  thanks: Mascot & { answered?: { coming: ReactNode; notComing: ReactNode } };
  // The link's picture and the email's moving one: its drawing, on the 64 by 64 grid, and the words in its speech
  // bubble. With none, `thanks.art` and the first of `thanks.says`.
  picture?: { art: ReactNode; says?: string };
  motion: Motion;
  maker: [Mascot, Mascot];
  // The sound of a pass, from `scene.ts`: `goble`, `chime`, `recording(url)`, or `silent` for none.
  call: () => void;
};

// `colours: null` is the page's own look in `styles.css`. One folder has it: that theme is also what a key the
// page does not know wears.
export type ThemeModule = {
  colours: Colours | null;
  themes: [ThemeEntry, ...ThemeEntry[]];
};

// What the page knows of every theme without loading its folder: enough for the picker, the list, and the tab. The
// shared look tests read `crosser.rolls`, `corner.pass`, and `drawnWords` here (`e2e/themes.ts`), as they cannot load a
// folder. `byTimeOfDay`: whether the look has an `evening` part.
export type ThemeFacts = Pick<ThemeEntry, "key" | "name" | "group" | "tab" | "drawnWords"> & {
  occasion: string;
  crosser: Pick<ThemeEntry["crosser"], "rolls">;
  corner: Pick<ThemeEntry["corner"], "pass">;
  byTimeOfDay: boolean;
};

// A look's mascot for the look picker, drawn once by `bun run themes` (the link picture's drawing, `cardOf()`): the
// drawing on the 64 by 64 grid as markup, the two colours of its ground, and its first words. The picker loads them only
// when it shows them: they are not in the guest's page.
export type MascotCard = { art: string; ground: [inner: string, outer: string]; says: string };

export type Theme = ThemeEntry & { occasion: string };
