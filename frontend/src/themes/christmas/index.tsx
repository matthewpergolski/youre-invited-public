import { chime, recording } from "../../scene";
import type { Falling, Pose, ThemeModule } from "../theme";
import * as angel from "./angel";
import * as art from "./art";
import * as first from "./first-christmas";
import sleighBells from "./sleigh-bells.m4a";

const falling: Falling[] = [
  [art.ornamentRed, 34, 7],
  [art.candyCane, 40, 86],
  [art.elf, 46, 18],
  [art.mistletoe, 40, 78],
  [art.gift, 34, 12],
  [art.ornamentGold, 26, 91],
  [art.holly, 38, 70],
  [art.sleighBell, 28, 28],
  [art.stocking, 34, 4],
  [art.star, 30, 58],
  [art.elf, 34, 42],
  [art.ornamentGreen, 30, 94],
  [art.candyCane, 30, 64],
];

// The angel's look has a sky of its own, of the first Christmas: stars, feathers, doves, and her notes.
const heraldsSky: Falling[] = [
  [first.sparkle, 24, 8],
  [first.dove, 44, 84],
  [first.notes, 30, 20],
  [first.feather, 32, 72],
  [first.star, 28, 46],
  [first.sparkle, 18, 92],
  [first.dove, 40, 30],
  [first.feather, 26, 58],
  [first.notes, 26, 4],
  [first.star, 22, 66],
  [first.sparkle, 20, 38],
];

// The angel's wings flap three times, a little less each time.
const FLAPS: Pose[] = [
  { transform: "rotate(-9deg)", easing: "ease-in-out" },
  { transform: "rotate(9deg)", easing: "ease-in-out" },
  { transform: "rotate(-6.75deg)", easing: "ease-in-out" },
  { transform: "rotate(6.75deg)", easing: "ease-in-out" },
  { transform: "rotate(-4.5deg)", easing: "ease-in-out" },
  { transform: "rotate(4.5deg)", easing: "ease-in-out" },
];

export default {
  colours: {
    light: {
      card: "#f8f5ef",
      ink: "#1d2620",
      accentText: "#9e1b24",
      softText: "#3c4a42",
      amber: "#e6c15c",
      quietText: "#5a6a60",
      bar: "#1d3b2a",
      speech: "#fffdf8",
      tileTop: "#2b5038",
      tileBottom: "#1b3626",
      field: "#fffdf9",
      panel: "#f4f7f2",
      titleText: "#2f5a3f",
    },
    dark: {
      card: "#121c17",
      ink: "#eef1ea",
      accentText: "#e6c15c",
      softText: "#c7d2ca",
      amber: "#e6c15c",
      quietText: "#9fb1a5",
      bar: "#224030",
      speech: "#22402f",
      tileTop: "#2a4a37",
      tileBottom: "#1b3326",
      field: "#1a2820",
      panel: "#16231c",
      titleText: "#c9b57e",
      good: "#45a56f",
    },
    button: { ground: "#b81f29", hover: "#d12f39", words: "#ffffff" },
    tileOdd: ["#b3232c", "#85161d"],
    ruleStart: "#b81f29",
    shower: { colours: ["#ffffff", "#b81f29", "#e8f0f8", "#2f6b3a", "#d9a53a"], shape: "round" },
  },
  themes: [
    {
      key: "christmas-santa",
      name: "Christmas: Santa's sleigh",
      group: "holiday",
      drawnWords: true,
      tab: "🎅",
      small: () => art.snowflake,
      falling,
      crosser: { art: art.santasSleigh, box: art.SLEIGH_BOX, wide: true, flies: false, rolls: false, glides: true, says: ["Ho! Ho! Ho!"] },
      corner: { art: art.treeWithGifts, pass: "bumped" },
      thanks: { art: art.santa, says: "Ho! Ho! Ho!", answered: { coming: art.onTheNiceList, notComing: art.stillNice } },
      // In the email: the sleigh crosses the sky, and Santa laughs, "Ho! Ho! Ho!", as it goes by.
      motion: {
        seconds: 4.2,
        moves: [
          {
            of: "crosser",
            top: 26,
            height: 104,
            keyframes: [
              { offset: 0, transform: "none" },
              { offset: 0.06, transform: "none" },
              { offset: 0.3, transform: "translate(560px, -12px)" },
              { offset: 0.52, transform: "translate(1060px, 8px)" },
              { offset: 0.74, transform: "translate(1600px, -6px)" },
              { offset: 1, transform: "translate(1600px, -6px)" },
            ],
          },
          {
            of: "drawing",
            origin: "50% 100%",
            start: 0.46,
            end: 0.82,
            poses: [
              { transform: "scale(1.06, 0.95)" },
              { transform: "scale(0.98, 1.01)" },
              { transform: "scale(1.06, 0.95)" },
              { transform: "scale(0.98, 1.01)" },
              { transform: "scale(1.06, 0.95)" },
            ],
          },
        ],
      },
      maker: [
        { art: art.elf, says: "Merry Christmas!" },
        { art: art.snowman, says: "Let it snow!" },
      ],
      call: recording(sleighBells),
    },
    {
      key: "christmas-angel",
      name: "Christmas: the angel",
      group: "holiday",
      drawnWords: true,
      tab: "👼",
      small: () => art.snowflake,
      falling: heraldsSky,
      crosser: { art: angel.heraldAngel, box: "0 0 64 64", wide: false, flies: true, rolls: false, says: ["Hark! The herald angels sing"] },
      // The shepherd she flies over stays where he is: a pass does not bump him. The stable comes after a reply, beside
      // "Thank you", so that the page never shows two.
      corner: { art: first.shepherd, pass: "flown-over" },
      thanks: { art: angel.angel, says: "Glory!", answered: { coming: first.goodNews, notComing: first.joyToYou } },
      // In the email: the angel hovers on her beating wings, and her halo tips. She stays under the speech bubble.
      motion: {
        seconds: 3.6,
        moves: [
          {
            of: "drawing",
            start: 0.08,
            end: 0.74,
            poses: [
              { transform: "translateY(6px)", easing: "ease-in-out" },
              { transform: "translateY(2px)", easing: "ease-in-out" },
            ],
          },
          { of: "drawing", part: "angel-near-wing", origin: "24px 31px", start: 0.08, end: 0.72, poses: FLAPS },
          { of: "drawing", part: "angel-far-wing", origin: "26px 30px", start: 0.1, end: 0.74, poses: FLAPS },
          {
            of: "drawing",
            part: "angel-halo",
            origin: "28px 6px",
            start: 0.46,
            end: 0.7,
            poses: [{ transform: "rotate(-6deg)" }, { transform: "rotate(7deg)" }],
          },
        ],
      },
      maker: [
        { art: angel.angel, says: "Glory!" },
        { art: art.star, says: "Peace on earth" },
      ],
      call: chime,
    },
  ],
} satisfies ThemeModule;
