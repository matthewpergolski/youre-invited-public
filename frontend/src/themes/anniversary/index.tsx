import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import swanCall from "./swan-call.m4a";

// A small bob on the water.
const BOB: Pose[] = [
  { transform: "scale(1, 0.96)", easing: "ease-out" },
  { transform: "translateY(-4px) scale(0.99, 1)", easing: "ease-in" },
  { transform: "none" },
];

// She leans her head over to him, and back.
const LEAN: Pose[] = [
  { transform: "rotate(5deg)", easing: "ease-in-out" },
  { transform: "rotate(3.5deg)", easing: "ease-in-out" },
  { transform: "rotate(5deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// The heart between them rises, and settles.
const HEART: Pose[] = [
  { transform: "translateY(-4px)", easing: "ease-out" },
  { transform: "translateY(-5px)", easing: "ease-in-out" },
  { transform: "none" },
];

export default {
  colours: {
    light: {
      card: "#f5faf7",
      ink: "#2a1424",
      accentText: "#7a2e5c",
      softText: "#4d3a47",
      amber: "#9fdccb",
      quietText: "#5e4c58",
      bar: "#3c1830",
      speech: "#fffdfb",
      tileTop: "#6e2a53",
      tileBottom: "#57203f",
      field: "#ffffff",
      panel: "#e8f3ee",
      titleText: "#1f6b5c",
    },
    dark: {
      card: "#1e1520",
      ink: "#f7eef4",
      accentText: "#e9b3d4",
      softText: "#dccfd8",
      amber: "#9fdccb",
      quietText: "#b5a6b0",
      bar: "#140c13",
      speech: "#2c2030",
      tileTop: "#6a2a50",
      tileBottom: "#52203e",
      field: "#271c2a",
      panel: "#261b29",
      titleText: "#9fdccb",
      good: "#5cc49a",
    },
    button: { ground: "#8fd3c1", hover: "#a9dfd0", words: "#123a33" },
    tileOdd: ["#4d5566", "#3c4352"],
    ruleStart: "#8fd3c1",
    shower: { colours: ["#7a2e5c", "#8fd3c1", "#c9ced8", "#fffdfb", "#e58fa6"], shape: "leaf" },
  },
  themes: [
    {
      key: "anniversary",
      name: "Anniversary",
      group: "party",
      drawnWords: true,
      tab: "💞",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.mulberryHeart, 36, 8],
        [art.petals, 34, 88],
        [art.seaGlassHeart, 38, 20],
        [art.spectacles, 40, 74],
        [art.rose, 38, 94],
        [art.slippers, 40, 12],
        [art.roseHeart, 32, 66],
        [art.knitting, 38, 30],
        // Its place in this list makes it drift to the left as it falls (Scene.tsx), so on the narrowest phone its bubble
        // ends its fall clear of the cake.
        [art.seahorses, 48, 54, "Still holding on!"],
        [art.portrait, 38, 84],
        [art.locket, 36, 40],
        [art.petals, 28, 4],
        [art.silverHeart, 32, 60],
        [art.mulberryHeart, 28, 96],
        [art.seaGlassHeart, 30, 24],
      ],
      crosser: {
        art: art.penguins,
        box: art.PENGUINS_BOX,
        wide: true,
        flies: false,
        rolls: false,
        says: ["Hand in flipper!", "Mind the step, dear!", "Who's counting?"],
      },
      // The couple walk on past the cake: it slides up out of their way as they come near, and settles back.
      corner: { art: art.cake, pass: "makes-room" },
      thanks: {
        art: art.thankYouSwans,
        says: ["You're swan-derful!", "Thank you, dear!"],
        answered: { coming: art.seeYouThere, notComing: art.missYou },
      },
      picture: { art: art.pictureSwans, says: "Happy anniversary!" },
      // In the email: the penguins walk past flipper in flipper, then the swans bob, the heart rises, and she leans her
      // head over to him.
      motion: {
        seconds: 4.8,
        moves: [
          {
            of: "crosser",
            top: 430,
            height: 180,
            keyframes: [
              { offset: 0, transform: "none" },
              { offset: 0.05, transform: "none" },
              { offset: 0.5, transform: "translate(1500px, 0)" },
              { offset: 1, transform: "translate(1500px, 0)" },
            ],
          },
          { of: "drawing", origin: "50% 100%", start: 0.48, end: 0.62, poses: BOB },
          { of: "drawing", part: "an-heart", origin: "32px 33.6px", start: 0.56, end: 0.8, poses: HEART },
          { of: "drawing", part: "an-nod", origin: "27px 43.4px", start: 0.6, end: 0.94, poses: LEAN },
        ],
      },
      maker: [
        { art: art.littleGrandpa, says: "Here's to many more!" },
        { art: art.littleCake, says: "Save me a slice!" },
      ],
      call: recording(swanCall),
    },
  ],
} satisfies ThemeModule;
