import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import chickPeeps from "./chick-peeps.m4a";
import easterBells from "./easter-bells.m4a";
import * as spring from "./spring";
import * as sunrise from "./sunrise";

// A hop: a crouch, a low jump, a squash. The speech bubble is close over the head, so the jump stays under it.
const HOP: Pose[] = [
  { transform: "scale(1.06, 0.92)", easing: "ease-out" },
  { transform: "translateY(-8px)", easing: "ease-in" },
  { transform: "scale(1.08, 0.9)" },
];

// Both looks wear one set of colours: a garden at first light. Cream and rose by day, the sky before dawn by night.
export default {
  colours: {
    light: {
      card: "#fdf8ee",
      ink: "#2b2340",
      accentText: "#a12a5e",
      softText: "#4d4563",
      amber: "#f2bf4a",
      quietText: "#655d7c",
      bar: "#40336f",
      speech: "#fffdf7",
      tileTop: "#54448c",
      tileBottom: "#3c3069",
      field: "#fffdf8",
      panel: "#f1f7ec",
      titleText: "#3f6b3c",
    },
    dark: {
      card: "#161428",
      ink: "#f5f1fa",
      accentText: "#f8cf70",
      softText: "#d4cde4",
      amber: "#f5c95f",
      quietText: "#a9a0c2",
      bar: "#2d2653",
      speech: "#2f2857",
      tileTop: "#3d3370",
      tileBottom: "#28214d",
      field: "#201c39",
      panel: "#1b1831",
      titleText: "#b9d6a3",
    },
    button: { ground: "#a82f66", hover: "#912555", words: "#ffffff" },
    tileOdd: ["#a23a68", "#7c284e"],
    ruleStart: "#ec6f9e",
    shower: { colours: ["#f9b4cc", "#fff7e6", "#ffd86b", "#c6b2f0", "#a8dc8c"], shape: "leaf" },
  },
  themes: [
    {
      key: "easter-spring",
      name: "Easter: spring bunnies",
      group: "holiday",
      drawnWords: false,
      tab: "🐣",
      small: spring.small,
      falling: [
        [spring.eggs.rose, 34, 7],
        [spring.tulip, 40, 86],
        [spring.chick, 42, 18, "Peep!"],
        [spring.butterfly, 38, 78],
        [spring.eggs.sky, 30, 12],
        [spring.daffodil, 36, 91],
        [spring.carrot, 36, 70],
        [spring.eggs.butter, 28, 28],
        [spring.bee, 28, 4],
        [spring.eggs.lilac, 32, 58],
        [spring.bunny, 44, 42, "Hop!"],
        [spring.eggs.mint, 30, 94],
        [spring.tulip, 30, 64],
      ],
      crosser: {
        art: spring.bunnyAndWagon,
        box: spring.WAGON_BOX,
        wide: true,
        flies: false,
        rolls: false,
        says: ["Hop to it!", "Eggs coming through!", "Some bunny's glad you came!"],
      },
      corner: { art: spring.basket, pass: "bumped" },
      thanks: { art: spring.bunny, says: ["Hoppy to see you!", "You're egg-cellent!"] },
      // In the email: the bunny hops, and hops again.
      motion: { seconds: 3.2, moves: [{ of: "drawing", origin: "50% 100%", start: 0.1, end: 0.76, poses: [...HOP, ...HOP] }] },
      maker: [
        { art: spring.chick, says: "Peep peep!" },
        { art: spring.basket, says: "A-tisket, a-tasket!" },
      ],
      call: recording(chickPeeps),
    },
    {
      key: "easter-sunrise",
      name: "Easter: the sunrise",
      group: "holiday",
      drawnWords: false,
      tab: "🌅",
      small: (nth) => (nth % 3 === 2 ? sunrise.glint : sunrise.whitePetal),
      falling: [
        [sunrise.lilyBloom, 36, 7],
        [sunrise.oliveSprig, 38, 86],
        [sunrise.dogwood, 34, 18],
        [sunrise.paleButterfly, 34, 78],
        [sunrise.palm, 42, 12],
        [sunrise.lilyBloom, 28, 91],
        [sunrise.glint, 24, 70],
        [sunrise.dogwood, 26, 28],
        [sunrise.oliveSprig, 30, 4],
        [sunrise.lilyBloom, 40, 58],
        [sunrise.paleButterfly, 28, 42],
        [sunrise.palm, 34, 94],
        [sunrise.glint, 20, 64],
      ],
      crosser: {
        art: sunrise.threeDoves,
        box: sunrise.DOVES_BOX,
        wide: true,
        flies: true,
        rolls: false,
        says: ["He is risen!", "He is risen indeed!", "Alleluia!"],
      },
      // The tomb stays where it is: a pass does not bump it.
      corner: { art: sunrise.emptyTomb, pass: "flown-over" },
      thanks: { art: sunrise.lily, says: ["Thanks be to God", "This is the day!"] },
      // The link's picture is the empty tomb, with the cross, and the good news. In the email the morning sun grows
      // brighter behind the cross, then settles. The cross does not move.
      picture: { art: sunrise.emptyTomb, says: "He is Risen!" },
      motion: {
        seconds: 3.6,
        moves: [
          {
            of: "drawing",
            part: "sunrise-dawn",
            origin: "23px 32px",
            start: 0.08,
            end: 0.86,
            poses: [
              { transform: "scale(1.2)", easing: "ease-in-out" },
              { transform: "scale(1.28)", easing: "ease-in-out" },
              { transform: "scale(1.12)", easing: "ease-in-out" },
            ],
          },
          {
            of: "drawing",
            part: "sunrise-dawn-core",
            origin: "23px 32px",
            start: 0.1,
            end: 0.88,
            poses: [
              { transform: "scale(1.5)", easing: "ease-in-out" },
              { transform: "scale(1.65)", easing: "ease-in-out" },
              { transform: "scale(1.25)", easing: "ease-in-out" },
            ],
          },
        ],
      },
      maker: [
        { art: sunrise.lamb, says: "Peace be with you" },
        { art: sunrise.dove, says: "Rejoice!" },
      ],
      call: recording(easterBells),
    },
  ],
} satisfies ThemeModule;
