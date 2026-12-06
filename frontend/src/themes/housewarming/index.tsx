import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import doorbell from "./doorbell.m4a";

// The snail stretches up to look at its new street: its front lifts, its tail stays on the ground, and it settles.
const STRETCH: Pose[] = [
  { transform: "rotate(-4deg)", easing: "ease-in-out" },
  { transform: "rotate(-4deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// The snail looks up: its eye stalks wave hello, one after the other.
const WAVE: Pose[] = [
  { transform: "rotate(-14deg)", easing: "ease-in-out" },
  { transform: "rotate(10deg)", easing: "ease-in-out" },
  { transform: "rotate(-10deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// The door swings open on its hinge, stays open a moment, and shuts.
const OPEN: Pose[] = [
  { transform: "scaleX(0.16)", easing: "ease-in-out" },
  { transform: "scaleX(0.16)", easing: "ease-in-out" },
  { transform: "none" },
];

// The heart over the house beats twice.
const BEAT: Pose[] = [
  { transform: "scale(1.35)", easing: "ease-out" },
  { transform: "none", easing: "ease-in" },
  { transform: "scale(1.35)", easing: "ease-out" },
  { transform: "none" },
];

export default {
  // Warm brick, honey, and linen: a linen card, brick titles and honey lines, and tiles of brick and honey. The sage of
  // the door is in the button and the panels.
  colours: {
    light: {
      card: "#f5e4cc",
      ink: "#2a1f1b",
      accentText: "#80520f",
      softText: "#4e3f37",
      amber: "#ffd27a",
      quietText: "#66564c",
      bar: "#4a2418",
      speech: "#fffaf2",
      tileTop: "#803f30",
      tileBottom: "#6b3427",
      field: "#ffffff",
      panel: "#e9f0e3",
      titleText: "#9a3a22",
    },
    dark: {
      card: "#24190f",
      ink: "#f3ece4",
      accentText: "#f0c27e",
      softText: "#d6cec4",
      amber: "#ffd27a",
      quietText: "#b3aa9e",
      bar: "#140e0b",
      speech: "#2d231c",
      tileTop: "#803f30",
      tileBottom: "#6b3427",
      field: "#2a201a",
      panel: "#2b211a",
      titleText: "#f6b48f",
      good: "#74c48c",
    },
    button: { ground: "#9cc296", hover: "#b3d1ae", words: "#1b2e1d" },
    tileOdd: ["#7c500e", "#66410b"],
    ruleStart: "#c4603f",
    shower: { colours: ["#c4603f", "#8fb08a", "#f2b544", "#fff4e2", "#f2c2ad"], shape: "leaf" },
  },
  themes: [
    {
      key: "housewarming",
      name: "Housewarming",
      group: "party",
      drawnWords: true,
      tab: "🏡",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.brassKey, 36, 8],
        [art.monstera, 42, 88],
        [art.kitchenBox, 40, 20],
        [art.cocoa, 34, 76],
        [art.keyRing, 36, 94],
        [art.pothos, 40, 12],
        [art.lamp, 36, 68],
        [art.upBox, 36, 30],
        // Its place in this list makes it drift to the left as it falls (Scene.tsx), so on the narrowest phone its bubble
        // ends its fall clear of the corner.
        [art.mouseInBox, 48, 54, "Mind if I move in?"],
        [art.homeDrawing, 36, 84],
        [art.cushion, 34, 38],
        [art.loaf, 36, 4],
        [art.kettle, 34, 60],
        [art.brassKey, 26, 96],
        [art.monstera, 30, 24],
      ],
      crosser: {
        art: art.snail,
        box: art.SNAIL_BOX,
        wide: true,
        flies: false,
        // A snail glides on its foot: it keeps its sole on the ground, so it does not rock as the walkers do.
        rolls: true,
        says: ["Home sweet home!", "I brought the house!", "Come on in!"],
      },
      // The snail goes on past the box: it slides up out of its way as it comes near, and settles back.
      corner: { art: art.plantOnBox, pass: "makes-room" },
      thanks: {
        art: art.catThanks,
        says: ["Thank you!", "This box is mine now!"],
        answered: { coming: art.comeOnIn, notComing: art.visitSoon },
      },
      picture: { art: art.doorstep, says: "Come on in!" },
      // In the email: the snail stretches up and waves its eye stalks, its door opens and shuts, and the heart over its
      // house beats.
      motion: {
        seconds: 4.4,
        moves: [
          { of: "drawing", part: "hw-pic-snail", origin: "3.24px 57px", start: 0.06, end: 0.52, poses: STRETCH },
          { of: "drawing", part: "hw-pic-stalk-far", origin: "55.89px 39.43px", start: 0.1, end: 0.48, poses: WAVE },
          { of: "drawing", part: "hw-pic-stalk-near", origin: "59.13px 39.16px", start: 0.16, end: 0.54, poses: WAVE },
          { of: "drawing", part: "hw-pic-door", origin: "28.62px 48.2px", start: 0.42, end: 0.82, poses: OPEN },
          { of: "drawing", part: "hw-pic-heart", origin: "37.8px 12.44px", start: 0.6, end: 0.98, poses: BEAT },
        ],
      },
      maker: [
        { art: art.littleSnail, says: "Welcome home!" },
        { art: art.littleCat, says: "Mind the boxes!" },
      ],
      call: recording(doorbell),
    },
  ],
} satisfies ThemeModule;
