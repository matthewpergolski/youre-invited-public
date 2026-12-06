import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import mallardCall from "./mallard-call.m4a";

// A little hop.
const HOP: Pose[] = [
  { transform: "scale(1, 0.95)", easing: "ease-out" },
  { transform: "translateY(-6px) scale(0.98, 1)", easing: "ease-in" },
  { transform: "none" },
];

// She lifts her bouquet, and waves it a little.
const WAVE: Pose[] = [
  { transform: "rotate(-12deg)", easing: "ease-out" },
  { transform: "rotate(-4deg)", easing: "ease-in-out" },
  { transform: "rotate(-12deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// Her chick stretches up on its toes to see.
const PEEK: Pose[] = [{ transform: "translateY(-2.4px)", easing: "ease-out" }, { transform: "translateY(-2.4px)" }, { transform: "none" }];

export default {
  colours: {
    light: {
      card: "#fcf8fb",
      ink: "#2b2236",
      accentText: "#7a3f8e",
      softText: "#4d4258",
      amber: "#f3c96b",
      quietText: "#655a70",
      bar: "#4a2f5c",
      speech: "#fffdfb",
      tileTop: "#6a4887",
      tileBottom: "#523670",
      field: "#fffeff",
      panel: "#f4eef6",
      titleText: "#8a3a74",
    },
    dark: {
      card: "#1b1622",
      ink: "#f7f0f7",
      accentText: "#e3b8f2",
      softText: "#ddd0e2",
      amber: "#f3d27a",
      quietText: "#b4a4bd",
      bar: "#140f1a",
      speech: "#2a2133",
      tileTop: "#4a3560",
      tileBottom: "#3a2a4d",
      field: "#221b2a",
      panel: "#201a28",
      titleText: "#ffc9de",
      good: "#4aa877",
    },
    button: { ground: "#cbb5ee", hover: "#dacbf3", words: "#2b1640" },
    tileOdd: ["#a3446c", "#843456"],
    ruleStart: "#e48bb0",
    shower: { colours: ["#f39bbd", "#b99ae6", "#ffe08a", "#ffffff", "#a8d69a"], shape: "leaf" },
  },
  themes: [
    {
      key: "mothers-day",
      name: "Mother's Day",
      group: "holiday",
      drawnWords: true,
      tab: "💐",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.tulipPink, 40, 8],
        [art.pinkPetal, 26, 88],
        [art.daisy, 34, 20],
        [art.carnation, 40, 76],
        [art.lilacPetal, 24, 94],
        [art.forgetMeNots, 38, 12],
        [art.peony, 38, 68],
        [art.flutter, 30, 30],
        // Its place in this list makes it drift to the left as it falls (Scene.tsx), so on the narrowest phone its bubble
        // ends its fall clear of the flowerpot. 54% across keeps the bubble on that phone, and right of the card on a computer.
        [art.floatingDuckling, 48, 54, "Love you, Mom!"],
        [art.posy, 40, 84],
        [art.homemadeCard, 34, 38],
        [art.peachPetal, 24, 4],
        [art.lilyOfTheValley, 38, 60],
        [art.sunHat, 36, 96],
        [art.tulipLilac, 34, 24],
      ],
      // The table's marks: the petals read as smudges that small, and the lilac tulip as the pink one.
      marks: [
        art.tulipPink,
        art.daisy,
        art.carnation,
        art.forgetMeNots,
        art.peony,
        art.flutter,
        art.floatingDuckling,
        art.posy,
        art.homemadeCard,
        art.lilyOfTheValley,
        art.sunHat,
      ],
      crosser: {
        art: art.ducks,
        box: art.DUCKS_BOX,
        wide: true,
        flies: false,
        rolls: false,
        says: ["All my ducks in a row!", "Keep up, little ones!", "Happy Mother's Day!"],
      },
      // The ducks walk on past the flowerpot: it slides up out of their way as they come near, and settles back.
      corner: { art: art.flowerpot, pass: "makes-room" },
      thanks: {
        art: art.hen,
        says: ["Thanks a bunch!", "You made my day!"],
        answered: { coming: art.seeYouThere, notComing: art.missYou },
      },
      picture: { art: art.hen, says: "Happy Mother's Day!" },
      // In the email: the duck and her ducklings walk past, then the hen hops, lifts her bouquet, and her chick stretches
      // up to see.
      motion: {
        seconds: 4.8,
        moves: [
          {
            of: "crosser",
            top: 470,
            height: 120,
            keyframes: [
              { offset: 0, transform: "none" },
              { offset: 0.05, transform: "none" },
              { offset: 0.5, transform: "translate(1640px, 0)" },
              { offset: 1, transform: "translate(1640px, 0)" },
            ],
          },
          { of: "drawing", origin: "50% 100%", start: 0.48, end: 0.62, poses: HOP },
          { of: "drawing", part: "md-bouquet", origin: "46px 48px", start: 0.6, end: 0.94, poses: WAVE },
          { of: "drawing", part: "md-chick", origin: "11px 60px", start: 0.64, end: 0.92, poses: PEEK },
        ],
      },
      maker: [
        { art: art.littleDuckling, says: "Hi, Mom!" },
        { art: art.posy, says: "Best mom ever!" },
      ],
      call: recording(mallardCall),
    },
  ],
} satisfies ThemeModule;
