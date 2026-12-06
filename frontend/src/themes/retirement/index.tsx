import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import chairBell from "./chair-bell.m4a";

// The ring makes everyone jump: a little leap.
const JUMP: Pose[] = [
  { transform: "translateY(-7px)", easing: "ease-out" },
  { transform: "translateY(-2px)", easing: "ease-in" },
  { transform: "none" },
];

// The alarm clock rings: it shakes on its feet.
const RING: Pose[] = [
  { transform: "rotate(-12deg)", easing: "ease-in-out" },
  { transform: "rotate(12deg)", easing: "ease-in-out" },
  { transform: "rotate(-12deg)", easing: "ease-in-out" },
  { transform: "rotate(12deg)", easing: "ease-in-out" },
  { transform: "rotate(-8deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// It pays the clock no heed: it tips its hat down over its eyes, about the back of its brim, and naps on.
const HAT_DOWN: Pose[] = [
  { transform: "rotate(22deg)", easing: "ease-in-out" },
  { transform: "rotate(22deg)", easing: "ease-in-out" },
  { transform: "rotate(22deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// Back to sleep: the z's come again.
const DOZE: Pose[] = [
  { transform: "scale(0.5)", opacity: 0, easing: "ease-out" },
  { transform: "scale(0.8)", opacity: 0.7, easing: "ease-in-out" },
  { transform: "none" },
];

export default {
  colours: {
    light: {
      card: "#fbfaf0",
      ink: "#232816",
      accentText: "#4b5a12",
      softText: "#454a35",
      amber: "#ffc94d",
      quietText: "#585e45",
      bar: "#2e3812",
      speech: "#fffef6",
      tileTop: "#556316",
      tileBottom: "#45510f",
      field: "#ffffff",
      panel: "#eef3dc",
      titleText: "#1f5a85",
    },
    dark: {
      card: "#1a1f0f",
      ink: "#f3f5e6",
      accentText: "#c5d97a",
      softText: "#d5d9c2",
      amber: "#ffd36b",
      quietText: "#b0b59a",
      bar: "#11150a",
      speech: "#272e17",
      tileTop: "#4f5c15",
      tileBottom: "#414c10",
      field: "#222914",
      panel: "#20271a",
      titleText: "#8fd0f5",
      good: "#6cc58f",
    },
    button: { ground: "#7cc4f0", hover: "#9dd3f4", words: "#11283a" },
    tileOdd: ["#2b6890", "#21567a"],
    ruleStart: "#f07a5f",
    shower: { colours: ["#7cc4f0", "#ffc94d", "#f07a5f", "#fffaf0", "#a9c25a"], shape: "leaf" },
  },
  themes: [
    {
      key: "retirement",
      name: "Retirement",
      group: "party",
      drawnWords: true,
      tab: "⛳",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.calendarMonday, 38, 8],
        [art.skyPlane, 40, 88],
        [art.sleepyClock, 38, 20],
        [art.calendarSaturday, 36, 76],
        [art.coolSun, 34, 94],
        [art.coralPlane, 40, 12],
        [art.postcard, 38, 68],
        [art.fallingHat, 36, 30],
        // Its place in this list makes it drift to the left as it falls (Scene.tsx), so on the narrowest phone its bubble
        // ends its fall clear of the sign.
        [art.slothOnPlane, 48, 54, "Five more minutes!"],
        [art.golfFlag, 36, 84],
        [art.wateringCan, 36, 38],
        [art.paperPlane, 30, 4],
        [art.calendarSunny, 34, 60],
        [art.calendarMonday, 28, 96],
        [art.skyPlane, 30, 24],
      ],
      crosser: {
        art: art.chair,
        box: art.CHAIR_BOX,
        wide: true,
        flies: false,
        rolls: true,
        says: ["No more alarm clocks!", "Every day is Saturday!", "Gone fishing!"],
      },
      // The chair rolls on past the sign: it slides up out of its way as it comes near, and settles back.
      corner: { art: art.goneFishing, pass: "makes-room" },
      thanks: {
        art: art.tortoiseThanks,
        says: ["Thanks a bunch!", "Time to put my feet up!"],
        answered: { coming: art.seeYouThere, notComing: art.missYou },
      },
      picture: { art: art.napping, says: "Happy retirement!" },
      // In the email: the alarm clock rings beside the napping tortoise and makes it jump, then it tips its hat down
      // over its eyes, and dozes on.
      motion: {
        seconds: 4.6,
        moves: [
          { of: "drawing", origin: "50% 100%", start: 0.08, end: 0.24, poses: JUMP },
          { of: "drawing", part: "rt-pic-clock", origin: "52px 55.2px", start: 0.06, end: 0.32, poses: RING },
          { of: "drawing", part: "rt-pic-hat", origin: "15px 10px", start: 0.34, end: 0.98, poses: HAT_DOWN },
          { of: "drawing", part: "rt-pic-z", origin: "41px 13px", start: 0.6, end: 0.88, poses: DOZE },
        ],
      },
      maker: [
        { art: art.littleTortoise, says: "Happy retirement!" },
        { art: art.littleClock, says: "Shh! No more alarms." },
      ],
      call: recording(chairBell),
    },
  ],
} satisfies ThemeModule;
