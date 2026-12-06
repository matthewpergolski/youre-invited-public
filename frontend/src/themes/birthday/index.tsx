import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import partyBlower from "./party-blower.m4a";

// A hop: a crouch, a low jump, a squash. The speech bubble is close over the head, so the jump stays under it.
const HOP: Pose[] = [
  { transform: "scale(1.06, 0.92)", easing: "ease-out" },
  { transform: "translateY(-3px)", easing: "ease-in" },
  { transform: "scale(1.08, 0.9)" },
];

export default {
  colours: {
    light: {
      card: "#fff7ec",
      ink: "#1c2148",
      accentText: "#b8124f",
      softText: "#40456e",
      amber: "#ffb81f",
      quietText: "#5f6388",
      bar: "#1f2a6b",
      speech: "#fffdf8",
      tileTop: "#0a5c55",
      tileBottom: "#074640",
      field: "#fffdf8",
      panel: "#eef3ff",
      titleText: "#3b3f99",
    },
    dark: {
      card: "#141838",
      ink: "#f3f1ff",
      accentText: "#ff9cc2",
      softText: "#cfd1ee",
      amber: "#ffc83d",
      quietText: "#a4a8d6",
      bar: "#262d6e",
      speech: "#2b3278",
      tileTop: "#0a5c55",
      tileBottom: "#074640",
      field: "#1c2148",
      panel: "#181c40",
      titleText: "#ffd46b",
      good: "#45a56f",
    },
    button: { ground: "#c2134f", hover: "#a80f43", words: "#ffffff" },
    tileOdd: ["#a00d44", "#7d0a34"],
    ruleStart: "#e5275f",
    shower: { colours: ["#e5275f", "#ffcf33", "#2cc4a6", "#3f5fe0", "#ff8a1f"], shape: "round" },
  },
  themes: [
    {
      key: "birthday",
      name: "Birthday",
      group: "party",
      drawnWords: false,
      tab: "🎂",
      small: (nth) => art.bits[nth % art.bits.length],
      falling: [
        [art.patchedBalloon, 44, 7, "Phew!"],
        [art.cupcake, 36, 86],
        [art.partyHat, 38, 18],
        [art.gift, 36, 78],
        [art.donut, 32, 12],
        [art.partyBlower, 34, 91],
        [art.slice, 40, 70],
        [art.whoIsCounting, 38, 28, "Who's counting?"],
        [art.cake, 42, 4],
        [art.flatBalloon, 40, 58, "Oops!"],
        [art.pinata, 40, 42],
        [art.tealBalloon, 46, 94],
        [art.hedgehog, 38, 64],
      ],
      crosser: {
        art: art.cakeRide,
        box: art.CAKE_RIDE_BOX,
        wide: true,
        flies: true,
        rolls: false,
        says: ["Cake coming through!", "More candles, more balloons!", "Nobody hug the balloons!"],
      },
      // The cake flies over the corner, so a pass does not bump it. The gift has its own surprise.
      corner: { art: art.surprise, pass: "flown-over" },
      thanks: { art: art.hedgehogWithBalloon, says: ["You take the cake!", "Icing on the cake!"] },
      // In the email: the hedgehog bounces twice, and the balloon bobs after it. The balloon is close to the drawing's
      // edges and to the speech bubble, so it bobs down and back, with a small sway.
      motion: {
        seconds: 3.4,
        moves: [
          { of: "drawing", origin: "50% 100%", start: 0.08, end: 0.6, poses: [...HOP, ...HOP] },
          {
            of: "drawing",
            part: "birthday-balloon",
            origin: "13px 50px",
            start: 0.12,
            end: 0.84,
            poses: [
              { transform: "translateY(3px) rotate(-1deg)", easing: "ease-in-out" },
              { transform: "translateY(0.5px) rotate(1deg)", easing: "ease-in-out" },
              { transform: "translateY(2.5px) rotate(-0.8deg)", easing: "ease-in-out" },
              { transform: "translateY(0.5px) rotate(0.5deg)", easing: "ease-in-out" },
              { transform: "translateY(1.5px) rotate(-0.5deg)", easing: "ease-in-out" },
            ],
          },
        ],
      },
      maker: [
        { art: art.slice, says: "Piece of cake!" },
        { art: art.surprise, says: "Is it for me?" },
      ],
      call: recording(partyBlower),
    },
  ],
} satisfies ThemeModule;
