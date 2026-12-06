import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import whistle from "./whistle.m4a";

// The corgi leans back on its hind paws, ready to go, and settles.
const LEAN: Pose[] = [
  { transform: "rotate(-5deg)", easing: "ease-in-out" },
  { transform: "rotate(-5deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// Its tail wags twice.
const WAG: Pose[] = [
  { transform: "rotate(-16deg)", easing: "ease-in-out" },
  { transform: "rotate(12deg)", easing: "ease-in-out" },
  { transform: "rotate(-16deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// It tosses the ball up out of its mouth, turning, and catches it.
const TOSS: Pose[] = [{ transform: "translate(0px, -16px) rotate(-30deg)", easing: "ease-in" }, { transform: "none" }];

// Its near ear flicks.
const FLICK: Pose[] = [
  { transform: "rotate(-12deg)", easing: "ease-in-out" },
  { transform: "rotate(8deg)", easing: "ease-in-out" },
  { transform: "none" },
];

export default {
  // Turf, chalk, and pigskin: a pale turf card, turf-green titles and pigskin-brown lines, and tiles of turf and the
  // scoreboard's charcoal. The orange of a pylon is the button.
  colours: {
    light: {
      card: "#e6f0d8",
      ink: "#1a2414",
      accentText: "#7a3d1c",
      softText: "#3c4834",
      amber: "#ffd23f",
      quietText: "#4f5c45",
      bar: "#1d2a14",
      speech: "#fbfdf6",
      tileTop: "#245e10",
      tileBottom: "#1a4a0a",
      field: "#ffffff",
      panel: "#edf4e2",
      titleText: "#2b6418",
    },
    dark: {
      card: "#0b220a",
      ink: "#eef4e6",
      accentText: "#e8c39a",
      softText: "#cfd9c4",
      amber: "#ffd23f",
      quietText: "#a7b39b",
      bar: "#071405",
      speech: "#183016",
      tileTop: "#245e10",
      tileBottom: "#1a4a0a",
      field: "#132c10",
      panel: "#142d11",
      titleText: "#c8ec8f",
      good: "#7cc76a",
    },
    button: { ground: "#ff8a2a", hover: "#ffa45a", words: "#2a1404" },
    tileOdd: ["#262a30", "#1b1e23"],
    ruleStart: "#9a4f22",
    shower: { colours: ["#3f8f2f", "#fbfdf6", "#9a4f22", "#ff7a1f", "#ffd23f"], shape: "round" },
  },
  themes: [
    {
      key: "game-day-football",
      name: "Game day: football",
      group: "game-day",
      drawnWords: true,
      tab: "🏈",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.bigFootball, 40, 8],
        [art.foamFinger, 42, 88],
        [art.starPennant, 40, 20],
        [art.pizza, 36, 76],
        [art.helmet, 38, 94],
        [art.zigzagPennant, 40, 12],
        [art.megaphone, 38, 68],
        [art.pretzel, 36, 30],
        // Its place in this list makes it drift to the left as it falls (Scene.tsx), so on the narrowest phone its bubble
        // ends its fall clear of the corner.
        [art.chipmunkInChips, 48, 54, "Pass the chips!"],
        [art.clipboard, 36, 84],
        [art.hero, 40, 38],
        [art.whistle, 32, 4],
        [art.nacho, 34, 60],
        [art.confetti, 34, 96],
        [art.smallFootball, 28, 24],
      ],
      crosser: {
        art: art.corgi,
        box: art.CORGI_BOX,
        wide: true,
        flies: false,
        // `rolls`: the page does not rock it. Its legs run in the drawing, and keep a paw on the ground at every moment.
        rolls: true,
        says: ["Hut, hut, hike!", "Go, go, go!", "Touchdown!"],
      },
      // The corgi runs on past the TV: it slides up out of its way as it comes near, and settles back.
      corner: { art: art.tvCorner, pass: "makes-room" },
      thanks: {
        art: art.zebraThanks,
        says: ["Thank you!", "Good call!"],
        answered: { coming: art.seeYouAtKickoff, notComing: art.nextGame },
      },
      picture: { art: art.kickoff, says: "Game on!" },
      // In the email: the corgi leans back on its hind paws, wags its tail, tosses the ball up and catches it, and flicks
      // an ear.
      motion: {
        seconds: 4.4,
        moves: [
          { of: "drawing", part: "gdf-pic-corgi", origin: "15.25px 56.02px", start: 0.06, end: 0.4, poses: LEAN },
          { of: "drawing", part: "gdf-pic-tail", origin: "11.44px 41.46px", start: 0.1, end: 0.56, poses: WAG },
          { of: "drawing", part: "gdf-pic-ball", origin: "53.22px 41.46px", start: 0.42, end: 0.78, poses: TOSS },
          { of: "drawing", part: "gdf-pic-ear", origin: "49.63px 30.76px", start: 0.54, end: 0.9, poses: FLICK },
        ],
      },
      maker: [
        { art: art.littleCorgi, says: "Game on!" },
        { art: art.littleZebra, says: "Pass the snacks!" },
      ],
      call: recording(whistle),
    },
  ],
} satisfies ThemeModule;
