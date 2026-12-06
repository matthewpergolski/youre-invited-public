import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import batPing from "./bat-ping.m4a";

// The dust flies up round the slide, and settles.
const PUFF: Pose[] = [{ transform: "scale(1.25)", opacity: 0.55, easing: "ease-out" }, { transform: "none" }];

// The raccoon leans in toward the base on its tucked foot as it lands in the slide, and sits back.
const ROCK: Pose[] = [
  { transform: "rotate(6deg)", easing: "ease-out" },
  { transform: "rotate(6deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// The arm that is up waves twice.
const WAVE: Pose[] = [
  { transform: "rotate(-26deg)", easing: "ease-in-out" },
  { transform: "rotate(14deg)", easing: "ease-in-out" },
  { transform: "rotate(-26deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// The tail swishes.
const SWISH: Pose[] = [
  { transform: "rotate(14deg)", easing: "ease-in-out" },
  { transform: "rotate(-8deg)", easing: "ease-in-out" },
  { transform: "none" },
];

export default {
  // A day at the ballpark: a popcorn-butter card, ketchup-red titles and box-seat-blue lines, and tiles of box-seat
  // blue and ketchup red. A mustard-yellow button. At night, the game is under the lights: a deep blue-violet card,
  // mustard titles, and coral lines.
  colours: {
    light: {
      card: "#fff4cc",
      ink: "#2a1a10",
      accentText: "#1660c0",
      softText: "#4a3826",
      amber: "#ffd84a",
      quietText: "#5c4a34",
      bar: "#2a1a10",
      speech: "#fffcf0",
      tileTop: "#1c4eb8",
      tileBottom: "#1846a8",
      field: "#ffffff",
      panel: "#fff8de",
      titleText: "#b02a1a",
    },
    dark: {
      card: "#131c4e",
      ink: "#fdf6e0",
      accentText: "#ff9a7a",
      softText: "#e8dcc4",
      amber: "#ffd84a",
      quietText: "#b9b0a0",
      bar: "#0b0e26",
      speech: "#202a5c",
      tileTop: "#1c4eb8",
      tileBottom: "#1846a8",
      field: "#1b2252",
      panel: "#1c2350",
      titleText: "#ffd84a",
      good: "#7cd67a",
    },
    button: { ground: "#fce36a", hover: "#fdeb8f", words: "#3a2800" },
    tileOdd: ["#a02812", "#8a2010"],
    ruleStart: "#c8381e",
    shower: { colours: ["#c8381e", "#1f55c8", "#f7c531", "#fffcf0", "#e3c29a"], shape: "round" },
  },
  themes: [
    {
      key: "game-day-baseball",
      name: "Game day: baseball",
      group: "game-day",
      drawnWords: true,
      tab: "⚾",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.bigBaseball, 40, 8],
        [art.popcornBucket, 42, 88],
        [art.ballCap, 40, 20],
        [art.hotDog, 40, 76],
        [art.peanutFalling, 34, 94],
        [art.bat, 44, 12],
        [art.admitOne, 40, 68],
        [art.glove, 40, 30],
        // Its place in this list makes it drift to the left as it falls (Scene.tsx), so on the narrowest phone its bubble
        // ends its fall clear of the corner.
        [art.sparrowInPeanuts, 48, 54, "Get your peanuts!"],
        [art.homePlate, 36, 84],
        [art.cottonCandy, 40, 38],
        [art.popcorn, 32, 4],
        [art.smallBaseball, 30, 60],
        [art.peanutFalling, 28, 96],
      ],
      crosser: {
        art: art.raccoon,
        box: art.RACCOON_BOX,
        wide: false,
        flies: false,
        // `rolls`: the page does not rock it. Its legs run in the drawing, and keep a foot on the ground at every moment,
        // and when it slides, it slides on the ground.
        rolls: true,
        says: ["Batter up!", "Safe!", "Play ball!"],
      },
      // The raccoon runs on past the bleachers: they slide up out of its way as it comes near, and settle back.
      corner: { art: art.bleachers, pass: "makes-room" },
      thanks: {
        art: art.squirrelThanks,
        says: ["Thank you!", "You're a hit!"],
        answered: { coming: art.seeYouAtFirstPitch, notComing: art.rainCheck },
      },
      picture: { art: art.intoTheBase, says: "Play ball!" },
      // In the email: the dust flies up round the slide as the raccoon leans in toward the base and sits back; then it
      // waves the arm that is up, and swishes its tail.
      motion: {
        seconds: 4.4,
        moves: [
          { of: "drawing", part: "gdb-pic-raccoon", origin: "22.76px 51.4px", start: 0.06, end: 0.4, poses: ROCK },
          { of: "drawing", part: "gdb-pic-dust", origin: "13.1px 52px", start: 0.06, end: 0.42, poses: PUFF },
          { of: "drawing", part: "gdb-pic-arm", origin: "22.4px 33.4px", start: 0.44, end: 0.8, poses: WAVE },
          { of: "drawing", part: "gdb-pic-tail", origin: "18.8px 48.4px", start: 0.6, end: 0.94, poses: SWISH },
        ],
      },
      maker: [
        { art: art.littleRaccoon, says: "Play ball!" },
        { art: art.littleSquirrel, says: "Pass the peanuts!" },
      ],
      call: recording(batPing),
    },
  ],
} satisfies ThemeModule;
