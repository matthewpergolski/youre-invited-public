import { recording } from "../../scene";
import type { ThemeModule } from "../theme";
import * as art from "./art";
import yankeeDoodle from "./yankee-doodle.m4a";

export default {
  colours: {
    light: {
      card: "#fbf8f0",
      ink: "#14213f",
      accentText: "#b3202f",
      softText: "#34456e",
      amber: "#f5c04a",
      quietText: "#5a6682",
      bar: "#14264f",
      speech: "#fffdf6",
      tileTop: "#1f3a78",
      tileBottom: "#14264f",
      field: "#fffefb",
      panel: "#eef2fa",
      titleText: "#1f3a78",
    },
    dark: {
      card: "#0d1530",
      ink: "#f3f5fc",
      accentText: "#ff9aa2",
      softText: "#c6cfe6",
      amber: "#f5c04a",
      quietText: "#97a4c4",
      bar: "#16244f",
      speech: "#20305f",
      tileTop: "#233a7a",
      tileBottom: "#16244f",
      field: "#141e40",
      panel: "#111a38",
      titleText: "#9fc0f5",
    },
    button: { ground: "#bf2234", hover: "#a51c2c", words: "#ffffff" },
    tileOdd: ["#a31d2d", "#7c1522"],
    ruleStart: "#b3202f",
    shower: { colours: ["#d1293a", "#f7f7f2", "#2f5fb3", "#ffc94a", "#8db8ee"], shape: "round" },
  },
  themes: [
    {
      key: "independence-day",
      name: "Independence Day",
      group: "holiday",
      drawnWords: false,
      tab: "🎆",
      small: art.small,
      // The three fireworks are drawn large, and stand where a wide screen has open sky beside the card.
      falling: [
        [art.redBurst, 104, 52, "Ooooh!"],
        [art.hotDog, 38, 88],
        [art.sparkler, 40, 20],
        [art.watermelon, 38, 62, "One in a melon!"],
        [art.rocket, 42, 10],
        [art.blueBurst, 120, 74, "Aaaah!"],
        [art.icePop, 36, 30],
        [art.libertyBell, 40, 94],
        [art.corn, 34, 44],
        [art.fireflyJar, 40, 68],
        [art.tricorn, 40, 4],
        [art.goldBurst, 92, 86],
        [art.lemonade, 36, 16],
        [art.starPie, 40, 80],
        [art.rosette, 36, 57],
        [art.snareDrum, 38, 34],
      ],
      crosser: {
        art: art.eagleWithBunting,
        box: art.EAGLE_BOX,
        wide: true,
        flies: true,
        rolls: false,
        says: ["Let freedom wing!", "Bald and proud!", "Save me a hot dog!"],
      },
      // The eagle flies over the corner, so a pass does not bump it. Its fuse never quite gets there.
      corner: { art: art.firecracker, pass: "flown-over" },
      thanks: { art: art.eagle, says: ["You're a blast!", "Talon-ted guest!"] },
      // In the email: the eagle puffs out his chest, and nods. His hat is close under the speech bubble, so he never rises.
      motion: {
        seconds: 3.4,
        moves: [
          {
            of: "drawing",
            origin: "45% 100%",
            start: 0.08,
            end: 0.8,
            poses: [
              { transform: "scale(1.08, 0.96)", easing: "ease-out" },
              { transform: "scale(1.08, 0.96)", easing: "ease-in-out" },
              { transform: "rotate(6deg)", easing: "ease-in-out" },
              { transform: "rotate(-3deg)", easing: "ease-in-out" },
            ],
          },
        ],
      },
      maker: [
        { art: art.goldStar, says: "You're a star!" },
        { art: art.hotDog, says: "Frankly, thanks!" },
      ],
      call: recording(yankeeDoodle),
    },
  ],
} satisfies ThemeModule;
