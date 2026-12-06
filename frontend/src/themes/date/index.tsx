import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import bicycleBell from "./bicycle-bell.m4a";

// A fox leans in to sip from its straw, twice: toward the milkshake, about the middle of its foot.
const sip = (side: -1 | 1): Pose[] => [
  { transform: `rotate(${side * -6}deg)`, easing: "ease-out" },
  { transform: "none", easing: "ease-in-out" },
  { transform: `rotate(${side * -6}deg)`, easing: "ease-out" },
  { transform: "none" },
];

// The cherry hops on the whipped cream, twice, and settles.
const HOP: Pose[] = [
  { transform: "translateY(-3px)", easing: "ease-out" },
  { transform: "none", easing: "ease-in" },
  { transform: "translateY(-2px)", easing: "ease-out" },
  { transform: "none" },
];

// A tail swishes in toward the milkshake and back, twice. Out, it would leave the picture.
const swish = (side: -1 | 1): Pose[] => [
  { transform: `rotate(${side * -14}deg)`, easing: "ease-in-out" },
  { transform: `rotate(${side * 3}deg)`, easing: "ease-in-out" },
  { transform: `rotate(${side * -14}deg)`, easing: "ease-in-out" },
  { transform: "none" },
];

export default {
  // A café date: a latte card, cocoa titles, and lines of the café's deep green; a terracotta button, the stripe of the
  // umbrella. The tiles take turns in cocoa and olive. In the dark, the café after hours: a deep cocoa card, foam-pale
  // titles, and mint lines.
  colours: {
    light: {
      card: "#e9d4ca",
      ink: "#2a1a16",
      accentText: "#2a5e50",
      softText: "#4f3a33",
      amber: "#f2c48a",
      quietText: "#5a443c",
      bar: "#3a2620",
      speech: "#fff8f2",
      tileTop: "#7a3b3b",
      tileBottom: "#66302f",
      field: "#fffaf6",
      panel: "#f3e6de",
      titleText: "#7a3b3b",
    },
    dark: {
      card: "#3a2620",
      ink: "#fbf1ea",
      accentText: "#a8d8c8",
      softText: "#e6d6cc",
      amber: "#f2c48a",
      quietText: "#c8b4a8",
      bar: "#1f1410",
      speech: "#4a3229",
      tileTop: "#7a3b3b",
      tileBottom: "#66302f",
      field: "#46302a",
      panel: "#46302a",
      titleText: "#f8d4c0",
      good: "#8ad4a0",
    },
    button: { ground: "#e0886a", hover: "#e9a185", words: "#2a1208" },
    tileOdd: ["#6a5a2a", "#574a22"],
    ruleStart: "#e0886a",
    shower: { colours: ["#e0886a", "#2a5e50", "#f2c48a", "#fff8f2", "#7a3b3b"], shape: "round" },
  },
  themes: [
    {
      key: "date",
      name: "Date",
      group: "party",
      drawnWords: true,
      tab: "🚲",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.milkshake, 40, 8],
        [art.rollerSkate, 40, 88],
        [art.musicNotes, 32, 20],
        [art.bowlingPin, 38, 76],
        [art.bicycleBell, 32, 94],
        [art.iceCreamCone, 40, 12],
        [art.milkshake, 30, 68],
        [art.musicNotes, 26, 30],
        [art.rollerSkate, 30, 54],
        [art.iceCreamCone, 30, 84],
      ],
      crosser: {
        art: art.tandem,
        box: art.TANDEM_BOX,
        wide: false,
        flies: false,
        // `rolls`: the page does not rock it. Its wheels turn and the foxes pedal as far as it has rolled, in the opening
        // flight too.
        rolls: true,
        says: ["Just the two of us!", "A bicycle built for two!", "Our table is waiting!"],
      },
      // The café table slides up out of the bicycle's way as it comes near, and settles back. By day the table is under
      // its open umbrella; at an evening event the umbrella is folded beside it, and a string of lights is lit over it.
      corner: { art: art.cafeDay, pass: "makes-room" },
      evening: { corner: { art: art.cafeEvening } },
      thanks: {
        art: art.foxesThanks,
        says: ["It's a date!", "Two straws, please!"],
        answered: { coming: art.itsADate, notComing: art.rainCheck },
      },
      picture: { art: art.sharingAShake, says: "It's a date!" },
      // In the email: the two foxes lean in to sip, twice; the cherry hops on the cream, twice; then each fox's tail
      // swishes, twice.
      motion: {
        seconds: 4.4,
        moves: [
          { of: "drawing", part: "dt-pic-lean-left", origin: "14px 53px", start: 0.05, end: 0.38, poses: sip(-1) },
          { of: "drawing", part: "dt-pic-lean-right", origin: "50px 53px", start: 0.05, end: 0.38, poses: sip(1) },
          { of: "drawing", part: "dt-pic-cherry", origin: "32px 22.4px", start: 0.38, end: 0.58, poses: HOP },
          { of: "drawing", part: "dt-pic-tail-left", origin: "10.6px 51px", start: 0.56, end: 0.9, poses: swish(-1) },
          { of: "drawing", part: "dt-pic-tail-right", origin: "53.4px 51px", start: 0.62, end: 0.96, poses: swish(1) },
        ],
      },
      maker: [
        { art: art.littleShake, says: "Save me a sip!" },
        { art: art.littleSkate, says: "Let's roll!" },
      ],
      call: recording(bicycleBell),
    },
  ],
} satisfies ThemeModule;
