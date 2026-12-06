import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import dribble from "./dribble.m4a";

// The kangaroo rises to the rim on its toes, and comes back down.
const RISE: Pose[] = [
  { transform: "translateY(-2.4px) rotate(-3deg)", easing: "ease-out" },
  { transform: "translateY(-2.4px) rotate(-3deg)", easing: "ease-in" },
  { transform: "none" },
];

// The net swishes: it stretches down, and springs back.
const SWISH: Pose[] = [
  { transform: "scaleY(1.3) skewX(-6deg)", easing: "ease-out" },
  { transform: "scaleY(0.92) skewX(4deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// The arm pushes the ball down over the rim, twice.
const PUSH: Pose[] = [
  { transform: "rotate(14deg)", easing: "ease-in-out" },
  { transform: "rotate(-6deg)", easing: "ease-in-out" },
  { transform: "rotate(14deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// The tail swings.
const SWING: Pose[] = [
  { transform: "rotate(-10deg)", easing: "ease-in-out" },
  { transform: "rotate(6deg)", easing: "ease-in-out" },
  { transform: "none" },
];

export default {
  // A pick-up game in the gym: a peach card the colour of a new ball's skin, ball-brown titles, and berry lines, the
  // paint of the court's key. Tiles of berry and ball orange, and an aqua button. At night, the gym under its lights: a
  // deep plum card, orange titles, and aqua lines.
  colours: {
    light: {
      card: "#ffd2b0",
      ink: "#2a140a",
      accentText: "#7f1a72",
      softText: "#4a2618",
      amber: "#ffd54a",
      quietText: "#5a3424",
      bar: "#2a140a",
      speech: "#fff6ee",
      tileTop: "#8a1460",
      tileBottom: "#741050",
      field: "#ffffff",
      panel: "#ffe0c8",
      titleText: "#954a00",
    },
    dark: {
      card: "#2b0a2a",
      ink: "#fdeef6",
      accentText: "#5ee4f4",
      softText: "#ecd6e4",
      amber: "#ffd54a",
      quietText: "#bca6b6",
      bar: "#170417",
      speech: "#3c1238",
      tileTop: "#8a1460",
      tileBottom: "#741050",
      field: "#381036",
      panel: "#371134",
      titleText: "#ffaa48",
      good: "#7cd67a",
    },
    button: { ground: "#3ccad0", hover: "#6ad8dc", words: "#062a2c" },
    tileOdd: ["#a04600", "#883a00"],
    ruleStart: "#d0601a",
    shower: { colours: ["#ef7a2a", "#3ccad0", "#a3237f", "#fff6ee", "#ffd54a"], shape: "round" },
  },
  themes: [
    {
      key: "game-day-basketball",
      name: "Game day: basketball",
      group: "game-day",
      drawnWords: true,
      tab: "🏀",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.bigBasketball, 40, 8],
        [art.orangeSlices, 38, 88],
        [art.highTop, 42, 20],
        [art.cupcake, 38, 76],
        [art.sweatband, 32, 94],
        [art.pomPom, 42, 12],
        [art.trophy, 40, 68],
        [art.jersey, 40, 30],
        // Its place in this list makes it drift to the left as it falls (Scene.tsx), so on the narrowest phone its bubble
        // ends its fall clear of the corner.
        [art.hamsterInSneaker, 48, 54, "Nothing but net!"],
        [art.cheesePuffs, 38, 84],
        [art.smallBasketball, 30, 38],
        [art.orangeSlices, 30, 60],
        [art.sweatband, 26, 4],
      ],
      crosser: {
        art: art.kangaroo,
        box: art.KANGAROO_BOX,
        wide: false,
        flies: false,
        // `rolls`: the page does not rock it. It hops in its drawing: its feet are down and stay put for half of each
        // hop, and in the air for the other half.
        rolls: true,
        says: ["Game on!", "Swish!", "Hop to the hoop!"],
      },
      // The kangaroo hops on past the hoop: it slides up out of its way as it comes near, and settles back.
      corner: { art: art.hoop, pass: "makes-room" },
      thanks: {
        art: art.giraffeThanks,
        says: ["Thank you!", "You're a slam dunk!"],
        answered: { coming: art.seeYouAtTipOff, notComing: art.nextGame },
      },
      picture: { art: art.theDunk, says: "Game on!" },
      // In the email: the kangaroo rises to the rim on its toes and comes down, as its arm pushes the ball down over the
      // rim twice; the net swishes, and its tail swings.
      motion: {
        seconds: 4.4,
        moves: [
          { of: "drawing", part: "gdh-pic-roo", origin: "28.8px 53.48px", start: 0.06, end: 0.5, poses: RISE },
          { of: "drawing", part: "gdh-pic-arm", origin: "43px 28.5px", start: 0.1, end: 0.5, poses: PUSH },
          { of: "drawing", part: "gdh-pic-net", origin: "48.4px 23px", start: 0.36, end: 0.7, poses: SWISH },
          { of: "drawing", part: "gdh-pic-tail", origin: "28px 41.5px", start: 0.56, end: 0.94, poses: SWING },
        ],
      },
      maker: [
        { art: art.littleKangaroo, says: "Game on!" },
        { art: art.littleGiraffe, says: "Pass the orange slices!" },
      ],
      call: recording(dribble),
    },
  ],
} satisfies ThemeModule;
