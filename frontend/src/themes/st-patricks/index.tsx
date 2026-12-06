import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import springPeeper from "./spring-peeper.m4a";

// A little hop on the gold, then a jig: it rocks from foot to foot.
const HOP_AND_JIG: Pose[] = [
  { transform: "scale(1.05, 0.94)", easing: "ease-out" },
  { transform: "translateY(-8px) scale(0.98, 1.03)", easing: "ease-in" },
  { transform: "rotate(-6deg)", easing: "ease-in-out" },
  { transform: "translateY(-4px) rotate(6deg)", easing: "ease-in-out" },
  { transform: "rotate(-6deg)", easing: "ease-in-out" },
];

export default {
  colours: {
    light: {
      card: "#fbf8ec",
      ink: "#18291f",
      accentText: "#1a6b3a",
      softText: "#3a4f42",
      amber: "#e2b33a",
      quietText: "#55685b",
      bar: "#1b5532",
      speech: "#fffdf5",
      tileTop: "#195b34",
      tileBottom: "#124427",
      field: "#fffef8",
      panel: "#eff0e0",
      titleText: "#256b40",
    },
    dark: {
      card: "#0d1c14",
      ink: "#f3f1e2",
      accentText: "#8fdc9c",
      softText: "#cde0d0",
      amber: "#f0c94e",
      quietText: "#9db8a5",
      bar: "#143023",
      speech: "#173426",
      tileTop: "#1d4a31",
      tileBottom: "#143823",
      field: "#122a1c",
      panel: "#102419",
      titleText: "#f2d46e",
      good: "#4cc27a",
    },
    button: { ground: "#f4c430", hover: "#f8d665", words: "#15301f" },
    tileOdd: ["#65340f", "#4a2509"],
    ruleStart: "#e2b33a",
    shower: { colours: ["#5cb85c", "#f4c430", "#a5dc7f", "#fff2a8", "#2e7d32"], shape: "round" },
  },
  themes: [
    {
      key: "st-patricks",
      name: "St. Patrick's Day",
      group: "holiday",
      drawnWords: false,
      tab: "☘️",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.shamrockGreen, 40, 7],
        [art.goldCoin, 34, 86],
        [art.shamrockLight, 34, 18],
        [art.horseshoe, 38, 78],
        [art.coins, 40, 12],
        [art.shamrockDeep, 36, 91],
        [art.rainbow, 44, 70],
        [art.greenHat, 40, 28],
        [art.fourLeaf, 40, 4],
        // Its place keeps its bubble on the narrowest phone, and clear of the pot in the corner.
        [art.ladybug, 40, 42, "Lucky me!"],
        [art.rosette, 36, 40],
        [art.sparkles, 28, 94],
        [art.goldCoin, 26, 64],
        [art.shamrockLight, 26, 34],
      ],
      crosser: {
        art: art.balloon,
        box: art.BALLOON_BOX,
        wide: false,
        flies: true,
        rolls: false,
        says: ["Follow the rainbow!", "Off to find the gold!", "Wish me luck!"],
      },
      // The balloon floats over the pot of gold, so a pass leaves it in its corner.
      corner: { art: art.pot, pass: "flown-over" },
      thanks: { art: art.frog, says: ["Ribbit! Ribbit!", "Thank you, and good luck!"] },
      // In the email: the rainbow balloon floats past, then the frog on the gold hops and dances a jig.
      motion: {
        seconds: 4.6,
        moves: [
          {
            of: "crosser",
            top: 30,
            height: 160,
            keyframes: [
              { offset: 0, transform: "none" },
              { offset: 0.05, transform: "none" },
              { offset: 0.22, transform: "translate(470px, -8px)" },
              { offset: 0.36, transform: "translate(900px, 6px)" },
              { offset: 0.5, transform: "translate(1450px, -6px)" },
              { offset: 1, transform: "translate(1450px, -6px)" },
            ],
          },
          { of: "drawing", origin: "50% 100%", start: 0.5, end: 0.84, poses: HOP_AND_JIG },
        ],
      },
      maker: [
        { art: art.fourLeaf, says: "Feeling lucky!" },
        { art: art.horseshoe, says: "Lucky to have you!" },
      ],
      call: recording(springPeeper),
    },
  ],
} satisfies ThemeModule;
