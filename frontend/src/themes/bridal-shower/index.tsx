import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import bumblebeeBuzz from "./bumblebee-buzz.m4a";

// A little hop.
const HOP: Pose[] = [
  { transform: "scale(1, 0.95)", easing: "ease-out" },
  { transform: "translateY(-6px) scale(0.98, 1)", easing: "ease-in" },
  { transform: "none" },
];

// She lifts her teacup to her mouth for a sip, and sets it down.
const SIP: Pose[] = [
  { transform: "translate(1px, -3px) rotate(-8deg)", easing: "ease-out" },
  { transform: "translate(1px, -3px) rotate(-8deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// Her soft ear flops this way and that.
const FLOP: Pose[] = [
  { transform: "rotate(-14deg)", easing: "ease-in-out" },
  { transform: "rotate(6deg)", easing: "ease-in-out" },
  { transform: "rotate(-8deg)", easing: "ease-in-out" },
  { transform: "none" },
];

export default {
  colours: {
    light: {
      card: "#fffaf5",
      ink: "#2a2330",
      accentText: "#1d6569",
      softText: "#4a3f48",
      amber: "#f7cc72",
      quietText: "#62575f",
      bar: "#244f53",
      speech: "#fffdfa",
      tileTop: "#285f63",
      tileBottom: "#1f4c4f",
      field: "#ffffff",
      panel: "#f9efe8",
      titleText: "#a33d55",
    },
    dark: {
      card: "#121d20",
      ink: "#f6f1ee",
      accentText: "#ffb796",
      softText: "#d9d2cf",
      amber: "#f8d68a",
      quietText: "#aaa4a3",
      bar: "#0b1416",
      speech: "#1d2a2e",
      tileTop: "#2a5d61",
      tileBottom: "#204b4f",
      field: "#18262a",
      panel: "#16232a",
      titleText: "#a9e3dd",
      good: "#4aa877",
    },
    button: { ground: "#f7ab8a", hover: "#f9bfa5", words: "#3a170b" },
    tileOdd: ["#8f3c4e", "#74303f"],
    ruleStart: "#f7ab8a",
    shower: { colours: ["#f7b6c4", "#f7ab8a", "#aee0dc", "#ffffff", "#ffd24a"], shape: "leaf" },
  },
  themes: [
    {
      key: "bridal-shower",
      name: "Bridal shower",
      group: "party",
      drawnWords: true,
      tab: "🌸",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.teacupBlue, 40, 8],
        [art.blossomPetal, 26, 88],
        [art.sugarCubes, 34, 20],
        [art.macaron, 36, 76],
        [art.peachPetal, 24, 94],
        [art.teaBag, 38, 12],
        [art.gardenRose, 38, 68],
        [art.duckEggPetal, 26, 30],
        // Its place in this list makes it drift to the left as it falls (Scene.tsx), so on the narrowest phone its bubble
        // ends its fall clear of the teapot. 54% across keeps the bubble on that phone, and right of the card on a computer.
        [art.ladybug, 48, 54, "Showers of love!"],
        [art.petitFour, 36, 84],
        [art.teaspoon, 34, 38],
        [art.ribbonBow, 32, 4],
        [art.teacupBlossom, 36, 60],
        [art.strawberry, 30, 96],
        [art.giftBox, 36, 24],
      ],
      crosser: {
        art: art.bumblebee,
        box: art.BEE_BOX,
        wide: true,
        flies: true,
        rolls: false,
        says: ["Flowers for the bride-to-bee!", "Bee-st wishes!", "Buzzing with joy!"],
      },
      // The bee flies over the teapot, so a pass leaves it in its corner.
      corner: { art: art.teapotCorner, pass: "flown-over" },
      thanks: {
        art: art.bunny,
        says: ["Thank you, honey bunny!", "You're tea-riffic!"],
        answered: { coming: art.seeYouThere, notComing: art.missYou },
      },
      picture: { art: art.bunny, says: "Here's to the bride-to-be!" },
      // In the email: the bee flies past with the bouquet, then the bunny hops, sips her tea, and her soft ear flops.
      motion: {
        seconds: 4.8,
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
          { of: "drawing", origin: "50% 100%", start: 0.48, end: 0.62, poses: HOP },
          { of: "drawing", part: "bs-cup", origin: "34px 47.6px", start: 0.6, end: 0.92, poses: SIP },
          { of: "drawing", part: "bs-flop", origin: "39.1px 18.9px", start: 0.64, end: 0.94, poses: FLOP },
        ],
      },
      maker: [
        { art: art.littleTeacup, says: "Tea for two!" },
        { art: art.littleBee, says: "Bee happy!" },
      ],
      call: recording(bumblebeeBuzz),
    },
  ],
} satisfies ThemeModule;
