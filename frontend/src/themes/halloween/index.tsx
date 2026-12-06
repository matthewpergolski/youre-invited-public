import { recording } from "../../scene";
import type { ThemeModule } from "../theme";
import * as art from "./art";
import cackle from "./cackle.m4a";

export default {
  colours: {
    light: {
      card: "#fbf3e6",
      ink: "#241733",
      accentText: "#a33f0a",
      softText: "#4d3a5e",
      amber: "#f0902a",
      quietText: "#6b5a78",
      bar: "#2c1b47",
      speech: "#fff8ee",
      tileTop: "#3a2360",
      tileBottom: "#241540",
      field: "#fffaf2",
      panel: "#f6eefb",
      titleText: "#5a3590",
    },
    dark: {
      card: "#17111f",
      ink: "#f2ebf8",
      accentText: "#ffb061",
      softText: "#cfc3dc",
      amber: "#f5a13a",
      quietText: "#a797b8",
      bar: "#2f1d4d",
      speech: "#33214f",
      tileTop: "#37235c",
      tileBottom: "#241640",
      field: "#211830",
      panel: "#1d1529",
      titleText: "#c3a9e8",
    },
    button: { ground: "#b84f0a", hover: "#a34506", words: "#ffffff" },
    tileOdd: ["#622604", "#451a03"],
    ruleStart: "#6b3fa0",
    shower: { colours: ["#f28c1e", "#6b3fa0", "#ffd54a", "#a9dc6e", "#f7f5ff"], shape: "leaf" },
  },
  themes: [
    {
      key: "halloween",
      name: "Halloween",
      group: "holiday",
      drawnWords: false,
      tab: "🎃",
      small: (nth) => (nth % 2 ? art.leaf(Math.floor(nth / 2)) : art.bat),
      falling: [
        [art.ghost, 40, 7, "Boo!"],
        [art.candyCorn, 34, 86],
        [art.witchHat, 44, 18],
        [art.bat, 46, 78],
        [art.wrappedCandy, 30, 12],
        [art.spider, 34, 91],
        [art.jackOLantern, 38, 70],
        [art.candyPail, 36, 28],
        [art.owl, 36, 4],
        [art.moon, 44, 58],
        [art.mummy, 34, 42],
        [art.cauldron, 36, 94],
        [art.blackCat, 40, 64, "Mew!"],
      ],
      crosser: {
        art: art.witchOnABroom,
        box: art.BROOM_BOX,
        wide: true,
        flies: true,
        rolls: false,
        says: ["Witch way to the candy?", "Hang on back there!", "Boo!"],
      },
      // The broom flies over the corner, on a short screen too, so a pass does not bump it at all.
      corner: { art: art.jackOLantern, pass: "flown-over" },
      thanks: { art: art.ghost, says: ["Boo-tiful!", "Thanks a boo-nch!"] },
      // In the email: the ghost floats up and fades a little, then drifts back down.
      motion: {
        seconds: 3.6,
        moves: [
          {
            of: "drawing",
            origin: "50% 100%",
            start: 0.08,
            end: 0.8,
            poses: [
              { transform: "translateY(-14px) rotate(-5deg)", opacity: 0.62, easing: "ease-in-out" },
              { transform: "translateY(-9px) rotate(5deg)", opacity: 0.8, easing: "ease-in-out" },
              { transform: "translateY(-4px) rotate(-2deg)", easing: "ease-in-out" },
            ],
          },
        ],
      },
      maker: [
        { art: art.blackCat, says: "Me-wow!" },
        { art: art.jackOLantern, says: "Gourd to see you!" },
      ],
      call: recording(cackle),
    },
  ],
} satisfies ThemeModule;
