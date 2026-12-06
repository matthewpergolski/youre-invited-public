import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import puppyWoof from "./puppy-woof.m4a";

// A little hop.
const HOP: Pose[] = [
  { transform: "scale(1, 0.95)", easing: "ease-out" },
  { transform: "translateY(-6px) scale(0.98, 1)", easing: "ease-in" },
  { transform: "none" },
];

// The otter on the right waves.
const WAVE: Pose[] = [
  { transform: "rotate(-14deg)", easing: "ease-in-out" },
  { transform: "rotate(10deg)", easing: "ease-in-out" },
  { transform: "rotate(-12deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// The heart between them rises a little and settles.
const HEART: Pose[] = [
  { transform: "translateY(-2px) scale(0.85)", easing: "ease-out" },
  { transform: "translateY(-3px)", easing: "ease-in-out" },
  { transform: "none" },
];

export default {
  colours: {
    light: {
      card: "#fffbea",
      ink: "#211d47",
      accentText: "#3d42a6",
      softText: "#45415f",
      amber: "#f7d955",
      quietText: "#5a5674",
      bar: "#25225c",
      speech: "#fffef8",
      tileTop: "#3d3f94",
      tileBottom: "#2f317a",
      field: "#ffffff",
      panel: "#f7f1d6",
      titleText: "#7d5300",
    },
    dark: {
      card: "#1c1a36",
      ink: "#f4f2ff",
      accentText: "#bcc1ff",
      softText: "#d6d4ee",
      amber: "#f7e17a",
      quietText: "#aeabcc",
      bar: "#121029",
      speech: "#29264a",
      tileTop: "#3a3c8c",
      tileBottom: "#2d2f72",
      field: "#24223f",
      panel: "#221f3e",
      titleText: "#f7e17a",
      good: "#5cc49a",
    },
    button: { ground: "#8b90f2", hover: "#a3a7f6", words: "#16133a" },
    tileOdd: ["#9b2c58", "#7f2048"],
    ruleStart: "#8b90f2",
    shower: { colours: ["#f7d955", "#8b90f2", "#ff9eb8", "#ffffff", "#9fe0c4"], shape: "round" },
  },
  themes: [
    {
      key: "engagement",
      name: "Engagement party",
      group: "party",
      drawnWords: true,
      tab: "💍",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.lemonSparkle, 34, 8],
        [art.bigBubble, 40, 88],
        [art.diamondRing, 38, 20],
        [art.periHeart, 32, 76],
        [art.lemonSlice, 34, 94],
        [art.bubbles, 40, 12],
        [art.saveTheDate, 40, 68],
        [art.periSparkle, 30, 30],
        // Its place in this list makes it drift to the left as it falls (Scene.tsx), so on the narrowest phone its bubble
        // ends its fall clear of the glasses.
        [art.bubblePup, 48, 54, "Congrats, you two!"],
        [art.openBox, 36, 84],
        [art.bunting, 40, 38],
        [art.pinkSparkle, 28, 4],
        [art.cupcake, 36, 60],
        [art.bigBubble, 30, 96],
        [art.diamondRing, 30, 24],
      ],
      crosser: {
        art: art.puppy,
        box: art.PUPPY_BOX,
        wide: true,
        flies: false,
        rolls: false,
        says: ["Special delivery!", "I've got the ring!", "They said yes!"],
      },
      // The puppy trots on past the glasses: they slide up out of its way as it comes near, and settle back.
      corner: { art: art.lemonade, pass: "makes-room" },
      thanks: {
        art: art.otters,
        says: ["Otterly grateful!", "You make us so happy!"],
        answered: { coming: art.seeYouThere, notComing: art.missYou },
      },
      picture: { art: art.otters, says: "Let's celebrate!" },
      // In the email: the puppy trots past with the ring and its balloons, then the otters hop, the heart rises, and
      // the otter on the right waves.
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
          { of: "drawing", origin: "50% 100%", start: 0.48, end: 0.62, poses: HOP },
          { of: "drawing", part: "en-heart", origin: "32px 10px", start: 0.58, end: 0.8, poses: HEART },
          { of: "drawing", part: "en-wave", origin: "53px 38px", start: 0.62, end: 0.94, poses: WAVE },
        ],
      },
      maker: [
        { art: art.littlePup, says: "Woof! Congrats!" },
        { art: art.littleLemonade, says: "Here's to you two!" },
      ],
      call: recording(puppyWoof),
    },
  ],
} satisfies ThemeModule;
