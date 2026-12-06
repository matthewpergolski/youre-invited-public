import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import rattleShake from "./rattle-shake.m4a";

// A little hop.
const HOP: Pose[] = [
  { transform: "scale(1, 0.95)", easing: "ease-out" },
  { transform: "translateY(-6px) scale(0.98, 1)", easing: "ease-in" },
  { transform: "none" },
];

// The duckling shakes its rattle about its shoulder: shake, shake, and a third.
const SHAKE: Pose[] = [
  { transform: "rotate(-14deg)", easing: "ease-in-out" },
  { transform: "rotate(4deg)", easing: "ease-in-out" },
  { transform: "rotate(-12deg)", easing: "ease-in-out" },
  { transform: "rotate(3deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// It blinks once.
const BLINK: Pose[] = [{ transform: "scaleY(0.1)", easing: "ease-in-out" }, { transform: "none" }];

export default {
  colours: {
    light: {
      card: "#faf8f2",
      ink: "#2d2a27",
      accentText: "#1d6a52",
      softText: "#45403b",
      amber: "#f5c842",
      quietText: "#5e5852",
      bar: "#3d3934",
      speech: "#fffdf7",
      tileTop: "#1f6a52",
      tileBottom: "#185440",
      field: "#ffffff",
      panel: "#f1eee5",
      titleText: "#5f5043",
    },
    dark: {
      card: "#22201e",
      ink: "#f6f3ec",
      accentText: "#9fe0c2",
      softText: "#d8d3ca",
      amber: "#f7d66b",
      quietText: "#ada79e",
      bar: "#161412",
      speech: "#2d2a27",
      tileTop: "#1d5845",
      tileBottom: "#16473a",
      field: "#2a2724",
      panel: "#282522",
      titleText: "#f7d66b",
      good: "#5cc49a",
    },
    button: { ground: "#f5c842", hover: "#f8d76f", words: "#3a2c05" },
    tileOdd: ["#524c46", "#423d38"],
    ruleStart: "#f5c842",
    shower: { colours: ["#f5c842", "#9fe0c2", "#ffffff", "#c9c3ba", "#fff1b8"], shape: "round" },
  },
  themes: [
    {
      key: "baby-shower",
      name: "Baby shower",
      group: "party",
      drawnWords: true,
      tab: "🍼",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.rattle, 40, 8],
        [art.happyStar, 30, 88],
        [art.bottle, 36, 20],
        [art.booties, 38, 76],
        [art.mintStar, 26, 94],
        [art.abcBlock, 34, 12],
        [art.onesie, 38, 68],
        [art.moon, 32, 30],
        // Its place in this list makes it drift to the left as it falls (Scene.tsx), so on the narrowest phone its bubble
        // ends its fall clear of the mobile.
        [art.lambOnCloud, 48, 54, "Oh, baby!"],
        [art.teddy, 36, 84],
        [art.dumbbell, 34, 38],
        [art.happyStar, 24, 4],
        [art.softCloud, 36, 60],
        [art.bottle, 28, 96],
        [art.mintStar, 30, 24],
      ],
      crosser: {
        art: art.stork,
        box: art.STORK_BOX,
        wide: true,
        flies: true,
        rolls: false,
        says: ["Bundle of joy, coming through!", "Look who's coming!", "Little one on the way!"],
      },
      // The stork flies over the mobile, so a pass leaves it in its corner.
      corner: { art: art.mobile, pass: "flown-over" },
      thanks: {
        art: art.ducklingThanks,
        says: ["Thank you, thank you!", "You're just ducky!"],
        answered: { coming: art.seeYouThere, notComing: art.missYou },
      },
      picture: { art: art.duckling, says: "Welcome, little one!" },
      // In the email: the stork flies past with the bundle, then the duckling hops, shakes its rattle, and blinks.
      motion: {
        seconds: 4.8,
        moves: [
          {
            of: "crosser",
            top: 40,
            height: 150,
            keyframes: [
              { offset: 0, transform: "none" },
              { offset: 0.05, transform: "none" },
              { offset: 0.2, transform: "translate(560px, -10px)" },
              { offset: 0.34, transform: "translate(1060px, 6px)" },
              { offset: 0.48, transform: "translate(1600px, -8px)" },
              { offset: 1, transform: "translate(1600px, -8px)" },
            ],
          },
          { of: "drawing", origin: "50% 100%", start: 0.48, end: 0.62, poses: HOP },
          { of: "drawing", part: "bb-shake", origin: "42.4px 35.6px", start: 0.6, end: 0.9, poses: SHAKE },
          { of: "drawing", part: "bb-blink", origin: "30px 23.2px", start: 0.86, end: 0.95, poses: BLINK },
        ],
      },
      maker: [
        { art: art.littleRattle, says: "Shake, shake, hooray!" },
        { art: art.littleBlocks, says: "Easy as ABC!" },
      ],
      call: recording(rattleShake),
    },
  ],
} satisfies ThemeModule;
