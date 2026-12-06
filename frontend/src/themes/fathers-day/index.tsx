import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import bellyLaugh from "./belly-laugh.m4a";

// A little hop.
const HOP: Pose[] = [
  { transform: "scale(1, 0.95)", easing: "ease-out" },
  { transform: "translateY(-6px) scale(0.98, 1)", easing: "ease-in" },
  { transform: "none" },
];

// He raises his mug to you, tips it a little, and sets it down.
const CHEERS: Pose[] = [
  { transform: "translateY(-5px) rotate(-8deg)", easing: "ease-out" },
  { transform: "translateY(-5px) rotate(3deg)", easing: "ease-in-out" },
  { transform: "translateY(-5px) rotate(-6deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// He waves.
const WAVE: Pose[] = [
  { transform: "rotate(-12deg)", easing: "ease-in-out" },
  { transform: "rotate(8deg)", easing: "ease-in-out" },
  { transform: "rotate(-10deg)", easing: "ease-in-out" },
  { transform: "none" },
];

export default {
  colours: {
    light: {
      card: "#f4f7fa",
      ink: "#17222f",
      accentText: "#24578a",
      softText: "#3f4b58",
      amber: "#f5b273",
      quietText: "#56616e",
      bar: "#1b2c40",
      speech: "#fdfdfb",
      tileTop: "#264a6e",
      tileBottom: "#1c3a58",
      field: "#ffffff",
      panel: "#e9eff5",
      titleText: "#8a4a1c",
    },
    dark: {
      card: "#121a24",
      ink: "#eef3f8",
      accentText: "#f2b27a",
      softText: "#cfd8e2",
      amber: "#f2b27a",
      quietText: "#a3b0be",
      bar: "#0b1118",
      speech: "#1c2836",
      tileTop: "#2a4766",
      tileBottom: "#1f3650",
      field: "#18222e",
      panel: "#16202b",
      titleText: "#9fcaf0",
      good: "#4aa877",
    },
    button: { ground: "#e8894a", hover: "#f0a06a", words: "#2a1405" },
    tileOdd: ["#5e3819", "#4a2b12"],
    ruleStart: "#e8894a",
    shower: { colours: ["#3b6ea5", "#e8894a", "#9cc4ea", "#f6e7cf", "#8a5428"], shape: "round" },
  },
  themes: [
    {
      key: "fathers-day",
      name: "Father's Day",
      group: "holiday",
      drawnWords: true,
      tab: "👔",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.denimTie, 40, 8],
        [art.emberStar, 28, 88],
        [art.coffeeMug, 36, 20],
        [art.bowTie, 36, 76],
        [art.paleStar, 24, 94],
        [art.floatingBobber, 34, 12],
        [art.pancakes, 40, 68],
        [art.ballCap, 36, 30],
        // Its place in this list makes it drift to the left as it falls (Scene.tsx), so on the narrowest phone its bubble
        // ends its fall clear of the grill.
        [art.parachutingCub, 48, 54, "Love you, Dad!"],
        [art.emberTie, 38, 84],
        [art.paperCrown, 36, 38],
        [art.socks, 34, 4],
        [art.cocoaMug, 34, 60],
        [art.sailboat, 38, 96],
        [art.wrench, 34, 24],
      ],
      crosser: {
        art: art.bears,
        box: art.BEARS_BOX,
        wide: true,
        flies: false,
        rolls: false,
        says: ["Best seat in the house!", "Hold on tight, kiddo!", "Happy Father's Day!"],
      },
      // The bears walk on past the grill: it slides up out of their way as they come near, and settles back.
      corner: { art: art.grill, pass: "makes-room" },
      thanks: {
        art: art.bear,
        says: ["Thanks a latte!", "You're the best!"],
        answered: { coming: art.seeYouThere, notComing: art.missYou },
      },
      picture: { art: art.bear, says: "Happy Father's Day!" },
      // In the email: the bear walks past with his cub and their kite, then the bear hops, waves, and raises his mug.
      motion: {
        seconds: 4.8,
        moves: [
          {
            of: "crosser",
            top: 440,
            height: 170,
            keyframes: [
              { offset: 0, transform: "none" },
              { offset: 0.05, transform: "none" },
              { offset: 0.5, transform: "translate(1640px, 0)" },
              { offset: 1, transform: "translate(1640px, 0)" },
            ],
          },
          { of: "drawing", origin: "50% 100%", start: 0.48, end: 0.62, poses: HOP },
          { of: "drawing", part: "fd-wave", origin: "13px 47px", start: 0.6, end: 0.9, poses: WAVE },
          { of: "drawing", part: "fd-mug", origin: "47px 55.4px", start: 0.64, end: 0.96, poses: CHEERS },
        ],
      },
      maker: [
        { art: art.littleCub, says: "Hi, Dad!" },
        { art: art.littleMug, says: "Best dad ever!" },
      ],
      call: recording(bellyLaugh),
    },
  ],
} satisfies ThemeModule;
