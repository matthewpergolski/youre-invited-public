import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import doveCoo from "./dove-coo.m4a";

// A little hop on the branch.
const HOP: Pose[] = [
  { transform: "scale(1.04, 0.95)", easing: "ease-out" },
  { transform: "translateY(-7px) scale(0.98, 1.03)", easing: "ease-in" },
  { transform: "none" },
];

// The doves lean back from each other, then meet beak to beak again: twice. Each is the other's mirror, so one turn
// leans both away.
const KISS: Pose[] = [
  { transform: "rotate(-4deg)", easing: "ease-out" },
  { transform: "none", easing: "ease-in" },
  { transform: "rotate(-4deg)", easing: "ease-out" },
  { transform: "none" },
];

export default {
  colours: {
    light: {
      card: "#fdf9f1",
      ink: "#26302b",
      accentText: "#a03a58",
      softText: "#46534c",
      amber: "#dcb46a",
      quietText: "#5f6b64",
      bar: "#2f4a3d",
      speech: "#fffdf8",
      tileTop: "#385646",
      tileBottom: "#2b4436",
      field: "#fffefb",
      panel: "#f3efe6",
      titleText: "#4a6a59",
    },
    dark: {
      card: "#131c18",
      ink: "#f8f2e7",
      accentText: "#f2b8c5",
      softText: "#d3ddd6",
      amber: "#e2c07a",
      quietText: "#a6b6ac",
      bar: "#1d2e26",
      speech: "#1f2f28",
      tileTop: "#2e4a3c",
      tileBottom: "#20362b",
      field: "#17241e",
      panel: "#15211b",
      titleText: "#ead09a",
      good: "#4aa877",
    },
    button: { ground: "#f2c5cc", hover: "#f8d8dc", words: "#3a2230" },
    tileOdd: ["#7c364c", "#5e2738"],
    ruleStart: "#d98ea0",
    shower: { colours: ["#f6cdd4", "#fffaf0", "#dcb46a", "#a9c3ad", "#d97f96"], shape: "leaf" },
  },
  themes: [
    {
      key: "wedding",
      name: "Wedding",
      group: "party",
      drawnWords: false,
      tab: "💒",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.petalBlush, 30, 7],
        [art.goldRings, 40, 86],
        [art.rice, 38, 18],
        [art.ivoryRose, 42, 78],
        [art.eucalyptus, 44, 12],
        [art.petalRose, 28, 91],
        [art.ribbonBow, 38, 70],
        [art.loveLetter, 36, 28],
        [art.bouquet, 46, 4],
        // Its place leaves room for its bubble on the narrowest phone.
        [art.ringBearer, 42, 52, "I have the rings!"],
        [art.diamondRing, 34, 40],
        [art.petalIvory, 26, 94],
        [art.blushRose, 32, 64],
        [art.blushHeart, 26, 34],
      ],
      // The table's marks: the petals and the rice read as smudges that small, and a second ring and rose as the first.
      marks: [art.goldRings, art.ivoryRose, art.eucalyptus, art.ribbonBow, art.loveLetter, art.bouquet, art.ringBearer, art.blushHeart],
      crosser: {
        art: art.doves,
        box: art.DOVES_BOX,
        wide: true,
        flies: true,
        rolls: false,
        says: ["Love is in the air!", "Off to the wedding!", "Here come the doves!"],
      },
      // The doves fly over the cake, so a pass leaves it in its corner.
      corner: { art: art.cake, pass: "flown-over" },
      thanks: { art: art.twoDoves, says: ["Coo! Coo!", "Thank you, with love!"] },
      // In the email: the doves fly past with their ribbon, then the two on the branch hop, lean back, and meet again,
      // and the heart above them beats.
      motion: {
        seconds: 4.6,
        moves: [
          {
            of: "crosser",
            top: 30,
            height: 120,
            keyframes: [
              { offset: 0, transform: "none" },
              { offset: 0.05, transform: "none" },
              { offset: 0.2, transform: "translate(520px, -12px)" },
              { offset: 0.34, transform: "translate(1000px, 4px)" },
              { offset: 0.48, transform: "translate(1600px, -10px)" },
              { offset: 1, transform: "translate(1600px, -10px)" },
            ],
          },
          { of: "drawing", origin: "50% 100%", start: 0.5, end: 0.66, poses: HOP },
          { of: "drawing", part: "wed-lean", origin: "20px 53px", start: 0.66, end: 0.94, poses: KISS },
          {
            of: "drawing",
            part: "wed-heart",
            origin: "32px 13px",
            start: 0.62,
            end: 0.92,
            poses: [
              { transform: "scale(1.3)", easing: "ease-out" },
              { transform: "none", easing: "ease-in" },
              { transform: "scale(1.3)", easing: "ease-out" },
              { transform: "none" },
            ],
          },
        ],
      },
      maker: [
        { art: art.bouquet, says: "Catch the bouquet!" },
        { art: art.loveLetter, says: "Save the date!" },
      ],
      call: recording(doveCoo),
    },
  ],
} satisfies ThemeModule;
