import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import cheer from "./cheer.m4a";

// A little hop.
const HOP: Pose[] = [
  { transform: "scale(1, 0.95)", easing: "ease-out" },
  { transform: "translateY(-7px) scale(0.98, 1)", easing: "ease-in" },
  { transform: "none" },
];

// The owl tips its cap: it lifts on its right side, dips a little, and sits back on.
const TIP: Pose[] = [
  { transform: "rotate(-8deg)", easing: "ease-out" },
  { transform: "rotate(3deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// Its tassel swings, and comes to rest.
const SWING: Pose[] = [
  { transform: "rotate(22deg)", easing: "ease-in-out" },
  { transform: "rotate(-16deg)", easing: "ease-in-out" },
  { transform: "rotate(8deg)", easing: "ease-in-out" },
  { transform: "none" },
];

export default {
  colours: {
    light: {
      card: "#fbf6e9",
      ink: "#1d2330",
      accentText: "#1c5e70",
      softText: "#474d5a",
      amber: "#efc258",
      quietText: "#5c6270",
      bar: "#1d2330",
      speech: "#fffdf6",
      tileTop: "#25485a",
      tileBottom: "#183544",
      field: "#fffefa",
      panel: "#f4eedd",
      titleText: "#174d5e",
    },
    dark: {
      card: "#162224",
      ink: "#f4f1e6",
      accentText: "#f2c86a",
      softText: "#d6dbd2",
      amber: "#f2c86a",
      quietText: "#a9b6b0",
      bar: "#0f191a",
      speech: "#1f2e30",
      tileTop: "#2c4a4d",
      tileBottom: "#1f3739",
      field: "#1b2a2c",
      panel: "#1a2729",
      titleText: "#ffe08f",
      good: "#4aa877",
    },
    button: { ground: "#f2c14e", hover: "#f7d27a", words: "#2a1d05" },
    tileOdd: ["#7a2a35", "#5e1f29"],
    ruleStart: "#2f8f9d",
    shower: { colours: ["#f2c14e", "#2f8f9d", "#d2384a", "#fbf3dc", "#4b6fb5"], shape: "round" },
  },
  themes: [
    {
      key: "graduation",
      name: "Graduation",
      group: "party",
      drawnWords: true,
      tab: "🎓",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.capTilted, 40, 8],
        [art.goldStar, 30, 88],
        [art.diploma, 42, 20],
        [art.apple, 34, 76],
        [art.paleStar, 26, 94],
        [art.pencil, 42, 12],
        [art.openBook, 42, 68],
        [art.rosette, 38, 30],
        // Its place in this list makes it drift to the left as it falls (Scene.tsx), so on the narrowest phone its bubble
        // ends its fall clear of the books. 52% across keeps the bubble on that phone, and right of the card on a computer.
        [art.bookworm, 44, 52, "Class dismissed!"],
        [art.capTossed, 38, 84],
        [art.aPlus, 36, 40],
        [art.tealStar, 26, 4],
        [art.lightbulb, 36, 62],
        [art.globe, 38, 96],
        [art.streamer, 34, 36],
      ],
      crosser: {
        art: art.flyingOwl,
        box: art.OWL_BOX,
        wide: true,
        flies: true,
        rolls: false,
        says: ["Hoo-ray for the grad!", "Hats off to you!", "Whooo's the graduate?"],
      },
      // The owl flies over the books, so a pass leaves them in their corner.
      corner: { art: art.books, pass: "flown-over" },
      thanks: {
        art: art.owl,
        says: ["Hoo-ray!", "Thanks a hoot!"],
        answered: { coming: art.seeYouThere, notComing: art.missYou },
      },
      // In the email: the owl flies past with its banner, then the owl with the diploma hops, tips its cap, and its
      // tassel swings.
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
          { of: "drawing", origin: "50% 100%", start: 0.5, end: 0.64, poses: HOP },
          { of: "drawing", part: "grad-cap", origin: "20px 14px", start: 0.64, end: 0.92, poses: TIP },
          { of: "drawing", part: "grad-tassel", origin: "49.6px 13.4px", start: 0.62, end: 0.97, poses: SWING },
        ],
      },
      maker: [
        { art: art.diploma, says: "Congrats, grad!" },
        { art: art.goldStar, says: "You did it!" },
      ],
      call: recording(cheer),
    },
  ],
} satisfies ThemeModule;
