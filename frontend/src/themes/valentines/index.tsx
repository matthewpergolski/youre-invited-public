import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import musicBox from "./music-box.m4a";

// A little hop.
const HOP: Pose[] = [
  { transform: "scale(1.04, 0.95)", easing: "ease-out" },
  { transform: "translateY(-7px) scale(0.98, 1.03)", easing: "ease-in" },
  { transform: "none" },
];

// The bear tips its head to one side, then the other, and back.
const TILT: Pose[] = [
  { transform: "rotate(-9deg)", easing: "ease-in-out" },
  { transform: "rotate(7deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// The heart in its arms beats twice.
const BEAT: Pose[] = [
  { transform: "scale(1.18)", easing: "ease-out" },
  { transform: "none", easing: "ease-in" },
  { transform: "scale(1.18)", easing: "ease-out" },
  { transform: "none" },
];

export default {
  colours: {
    light: {
      card: "#fff5f6",
      ink: "#3a1220",
      accentText: "#b0203d",
      softText: "#5e2f3d",
      amber: "#f2a7b6",
      quietText: "#7a4553",
      bar: "#6e1530",
      speech: "#fffafb",
      tileTop: "#9c1d3a",
      tileBottom: "#7c142d",
      field: "#fffdfd",
      panel: "#fbecef",
      titleText: "#9a1c38",
    },
    dark: {
      card: "#1f1215",
      ink: "#fdf0f2",
      accentText: "#ff9db1",
      softText: "#e6cdd3",
      amber: "#f4b6c2",
      quietText: "#c39aa5",
      bar: "#3a1a22",
      speech: "#2c1a1f",
      tileTop: "#6b2335",
      tileBottom: "#521a29",
      field: "#26161a",
      panel: "#23141a",
      titleText: "#ffc2cf",
      good: "#4aa877",
    },
    button: { ground: "#ff8fa6", hover: "#ffa9ba", words: "#4a0e22" },
    tileOdd: ["#8e2445", "#701a37"],
    ruleStart: "#e8607d",
    shower: { colours: ["#e0284f", "#ff9fb4", "#ffd3dc", "#a8183a", "#fff8f0"], shape: "leaf" },
  },
  themes: [
    {
      key: "valentines",
      name: "Valentine's Day",
      group: "holiday",
      drawnWords: true,
      tab: "💝",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.redHeart, 34, 8],
        [art.petalPink, 28, 88],
        [art.candyHug, 38, 20],
        [art.loveNote, 40, 76],
        [art.petalRed, 26, 94],
        [art.lollipop, 42, 12],
        [art.doily, 40, 68],
        [art.arrowHeart, 40, 30],
        [art.feltHeart, 32, 84],
        // Its place leaves room for its bubble on the narrowest phone.
        [art.hedgehog, 44, 52, "Sending hedgehugs!"],
        [art.bonbon, 34, 40],
        [art.petalBlush, 26, 4],
        [art.candyXo, 34, 62],
        [art.rosebud, 40, 96],
        [art.tinyHearts, 34, 36],
      ],
      crosser: {
        art: art.lovebirds,
        box: art.LOVEBIRDS_BOX,
        wide: true,
        flies: true,
        rolls: false,
        says: ["Special delivery!", "Happy Valentine's Day!", "Lovebirds coming through!"],
      },
      // The lovebirds fly over the box, so a pass leaves it in its corner.
      corner: { art: art.chocolates, pass: "flown-over" },
      thanks: { art: art.bear, says: ["Bear hugs!", "Thank you, sweet pea!"] },
      // In the email: the lovebirds fly past with their heart, then the bear hops, tips its head this way and that, and
      // the heart in its arms beats twice.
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
          { of: "drawing", part: "val-head", origin: "32px 34px", start: 0.64, end: 0.94, poses: TILT },
          { of: "drawing", part: "val-heart", origin: "32px 45px", start: 0.62, end: 0.92, poses: BEAT },
        ],
      },
      maker: [
        { art: art.candyHug, says: "You're sweet!" },
        { art: art.loveNote, says: "Happy Valentine's Day!" },
      ],
      call: recording(musicBox),
    },
  ],
} satisfies ThemeModule;
