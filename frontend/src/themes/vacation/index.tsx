import { recording } from "../../scene";
import type { ThemeModule } from "../theme";
import * as art from "./art";
import gull from "./gull.m4a";

const SHELLS = [art.scallop, art.spiralShell, art.starfish];

export default {
  colours: {
    light: {
      card: "#fdf7ea",
      ink: "#0e2f3a",
      accentText: "#b23a18",
      softText: "#2c5260",
      amber: "#f6a13c",
      quietText: "#4e6b76",
      bar: "#0b4a58",
      speech: "#fffcf2",
      tileTop: "#0c5a66",
      tileBottom: "#083f4c",
      field: "#fffdf6",
      panel: "#eaf6f3",
      titleText: "#0b6470",
    },
    dark: {
      card: "#0a222c",
      ink: "#eef8f4",
      accentText: "#ffb08a",
      softText: "#c5dedf",
      amber: "#ffbf5e",
      quietText: "#94b7bc",
      bar: "#0f4250",
      speech: "#124a58",
      tileTop: "#115260",
      tileBottom: "#0b3a47",
      field: "#0f2c38",
      panel: "#0d2833",
      titleText: "#7fdbd0",
      good: "#46a870",
    },
    button: { ground: "#bf3f1c", hover: "#a63515", words: "#ffffff" },
    tileOdd: ["#86301a", "#5f1f10"],
    ruleStart: "#0f8f96",
    shower: { colours: ["#ff7a59", "#18a7ad", "#ffd166", "#fffcf2", "#f25f7a"], shape: "round" },
  },
  themes: [
    {
      key: "vacation",
      name: "Vacation",
      group: "party",
      drawnWords: true,
      tab: "🏖️",
      small: (nth) => (nth % 2 ? SHELLS[Math.floor(nth / 2) % SHELLS.length] : art.sparkle),
      falling: [
        [art.beachBall, 36, 86],
        // Its turn in this list makes it drift right, and its place leaves room for its bubble on the narrowest phone.
        [art.sun, 46, 14, "Looking bright!"],
        [art.umbrella, 46, 18],
        [art.postcard, 44, 78],
        [art.iceCream, 36, 12],
        [art.bottle, 36, 91],
        [art.surfboard, 44, 70],
        [art.scallop, 28, 28],
        [art.suitcase, 38, 4],
        [art.flipFlops, 36, 58],
        [art.starfish, 30, 42],
        [art.coconutDrink, 38, 94],
        [art.crab, 40, 64, "Pinch me!"],
      ],
      crosser: {
        art: art.seaplaneWithABanner,
        box: art.PLANE_BOX,
        wide: true,
        flies: true,
        rolls: false,
        says: ["Out of office!", "Your captain is now napping.", "Seas the day!"],
      },
      // The plane flies over the palm, so a pass leaves it standing.
      corner: { art: art.island, pass: "flown-over" },
      thanks: { art: art.crab, says: ["Shore thing!", "Claw-some!"] },
      // In the email: the crab scuttles sideways and back, and snaps its claws.
      motion: {
        seconds: 3.4,
        moves: [
          {
            of: "drawing",
            start: 0.08,
            end: 0.5,
            poses: [
              { transform: "translate(-26px, -4px)" },
              { transform: "translate(-52px, 0)" },
              { transform: "translate(-26px, -4px)" },
              { transform: "translate(0, 0)" },
              { transform: "translate(18px, -3px)" },
            ],
          },
          {
            of: "drawing",
            part: "vacation-claw",
            origin: "16px 36px",
            start: 0.48,
            end: 0.76,
            poses: [{ transform: "rotate(14deg)" }, { transform: "none" }, { transform: "rotate(14deg)" }],
          },
        ],
      },
      maker: [
        { art: art.coconutDrink, says: "Sip, sip, hooray!" },
        { art: art.flipFlops, says: "Flip! Flop!" },
      ],
      call: recording(gull),
    },
  ],
} satisfies ThemeModule;
