import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import midnightBell from "./midnight-bell.m4a";

// A toot: a breath in, a little hop, and down.
const PUFF: Pose[] = [
  { transform: "scale(1.06, 0.93)", easing: "ease-out" },
  { transform: "translateY(-8px) scale(0.98, 1.04)", easing: "ease-in" },
  { transform: "scale(1.04, 0.95)" },
];

// Two toots on the horn: it lifts, and the toot lines flash.
const TOOT: Pose[] = [
  { transform: "rotate(-9deg)", easing: "ease-out" },
  { transform: "rotate(1deg)", easing: "ease-in" },
  { transform: "rotate(-9deg)", easing: "ease-out" },
];

export default {
  colours: {
    light: {
      card: "#fbf7ee",
      ink: "#141a3c",
      accentText: "#a3185a",
      softText: "#3b4268",
      amber: "#f0bd45",
      quietText: "#5b6186",
      bar: "#161d48",
      speech: "#fffdf7",
      tileTop: "#202b6a",
      tileBottom: "#141b4c",
      field: "#fffdf8",
      panel: "#f1f0fa",
      titleText: "#393f92",
    },
    dark: {
      card: "#0b0f28",
      ink: "#f5f1e6",
      accentText: "#f4c95d",
      softText: "#cfd2e8",
      amber: "#f2c14e",
      quietText: "#a2a7cc",
      bar: "#1b2254",
      speech: "#1e2660",
      tileTop: "#212c6c",
      tileBottom: "#151d50",
      field: "#141a3c",
      panel: "#10153a",
      titleText: "#f3d68c",
      good: "#45a56f",
    },
    button: { ground: "#f0bd45", hover: "#ffd166", words: "#141a3c" },
    tileOdd: ["#6a2b7c", "#4a1d58"],
    ruleStart: "#e0457b",
    shower: { colours: ["#f2c14e", "#dfe4f2", "#ff5c9d", "#2fc3d6", "#8b6cff"], shape: "round" },
  },
  themes: [
    {
      key: "new-years-eve",
      name: "New Year's Eve",
      group: "holiday",
      drawnWords: false,
      tab: "🥂",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.streamerGold, 44, 7],
        [art.goldStar, 30, 86],
        [art.topHat, 40, 18],
        [art.partyHorn, 38, 78],
        [art.confetti, 36, 12],
        [art.glitterBall, 42, 91],
        [art.popper, 40, 70],
        [art.streamerPink, 40, 28],
        [art.sparkler, 44, 4],
        // Its place leaves room for its bubble on the narrowest phone.
        [art.sleepyChick, 40, 52, "Is it midnight yet?"],
        [art.mask, 36, 40],
        [art.silverStar, 26, 94],
        [art.bowTie, 32, 64],
      ],
      crosser: {
        art: art.corkRide,
        box: art.CORK_RIDE_BOX,
        wide: true,
        flies: true,
        rolls: false,
        says: ["Happy New Year!", "Hold on to your hats!", "Last flight of the year!"],
      },
      // The cork flies over the clock, so a pass leaves it in its corner.
      corner: { art: art.clock, pass: "flown-over" },
      thanks: { art: art.penguinWithHorn, says: ["Happy New Year!", "Toot toot! Here's to you!"] },
      // In the email: the penguin shoots past on its cork, then the one beside the words hops and toots its horn twice.
      motion: {
        seconds: 4.4,
        moves: [
          {
            of: "crosser",
            top: 24,
            height: 120,
            keyframes: [
              { offset: 0, transform: "none" },
              { offset: 0.05, transform: "none" },
              { offset: 0.2, transform: "translate(520px, -10px)" },
              { offset: 0.34, transform: "translate(1000px, 6px)" },
              { offset: 0.48, transform: "translate(1600px, -8px)" },
              { offset: 1, transform: "translate(1600px, -8px)" },
            ],
          },
          { of: "drawing", origin: "50% 100%", start: 0.5, end: 0.86, poses: [...PUFF, ...PUFF] },
          { of: "drawing", part: "nye-horn", origin: "31px 32px", start: 0.5, end: 0.86, poses: [...TOOT, ...TOOT] },
          {
            of: "drawing",
            part: "nye-toot",
            start: 0.5,
            end: 0.86,
            poses: [{ opacity: 0.1 }, { opacity: 1 }, { opacity: 0.1 }, { opacity: 1 }, { opacity: 0.1 }, { opacity: 1 }],
          },
        ],
      },
      maker: [
        { art: art.topHat, says: "Out with the old!" },
        { art: art.sleepyChick, says: "In with the new!" },
      ],
      call: recording(midnightBell),
    },
  ],
} satisfies ThemeModule;
