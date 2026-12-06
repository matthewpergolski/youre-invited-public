import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import deskBell from "./desk-bell.m4a";

// The beaver pops up from behind its desk to say hello, and sinks back.
const POP: Pose[] = [
  { transform: "translateY(-5px)", easing: "ease-out" },
  { transform: "translateY(-5px)", easing: "ease-in" },
  { transform: "none" },
];

// It waves hello at its desk with its tail: the tail swings out and in twice on its root.
const WAG: Pose[] = [
  { transform: "rotate(-18deg)", easing: "ease-in-out" },
  { transform: "rotate(4deg)", easing: "ease-in-out" },
  { transform: "rotate(-18deg)", easing: "ease-in-out" },
  { transform: "rotate(4deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// Its tie flicks to one side on its knot, and back.
const FLICK: Pose[] = [
  { transform: "rotate(22deg)", easing: "ease-out" },
  { transform: "rotate(-14deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// The plant on the desk sways on its soil.
const SWAY: Pose[] = [
  { transform: "rotate(-12deg)", easing: "ease-in-out" },
  { transform: "rotate(9deg)", easing: "ease-in-out" },
  { transform: "none" },
];

export default {
  // A new start on a fresh morning: a lavender card, violet titles, and lines of go-ahead green; a lime "go" button.
  // The tiles take turns in violet and deep teal. At night, the evening before the first day: a deep violet card,
  // lavender titles, and lime lines.
  colours: {
    light: {
      card: "#efe9ff",
      ink: "#24183a",
      accentText: "#3b6b00",
      softText: "#43365a",
      amber: "#b8f06a",
      quietText: "#54476a",
      bar: "#24183a",
      speech: "#fcfaff",
      tileTop: "#4a2a9a",
      tileBottom: "#3d2283",
      field: "#ffffff",
      panel: "#f5f1ff",
      titleText: "#6a2bb0",
    },
    dark: {
      card: "#22123a",
      ink: "#f4eeff",
      accentText: "#b8f06a",
      softText: "#e0d6f0",
      amber: "#b8f06a",
      quietText: "#b4a8c8",
      bar: "#150b26",
      speech: "#2e1c4a",
      tileTop: "#4a2a9a",
      tileBottom: "#3d2283",
      field: "#2a1844",
      panel: "#2a1844",
      titleText: "#e2d4ff",
      good: "#8fe07a",
    },
    button: { ground: "#b8f06a", hover: "#ccf590", words: "#1f3300" },
    tileOdd: ["#0a6680", "#08546a"],
    ruleStart: "#6a2bb0",
    shower: { colours: ["#6a2bb0", "#b8f06a", "#ffe066", "#fcfaff", "#ff9ac4"], shape: "round" },
  },
  themes: [
    {
      key: "new-job",
      name: "New job",
      group: "party",
      drawnWords: true,
      tab: "💼",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.briefcase, 40, 8],
        [art.coffeeToGo, 38, 88],
        [art.stickyCheck, 34, 20],
        [art.helloBadge, 42, 76],
        [art.paperClip, 30, 94],
        [art.pottedPlant, 38, 12],
        [art.lanyard, 40, 68],
        [art.stickyHeart, 32, 30],
        // Its place in this list makes it drift to the left as it falls (Scene.tsx), so on the narrowest phone its bubble
        // ends its fall clear of the corner.
        [art.hedgehogInCase, 48, 54, "You got this!"],
        [art.rocket, 38, 84],
        [art.confetti, 40, 38],
        [art.stickyStar, 30, 4],
        [art.coffeeToGo, 30, 60],
        [art.paperClip, 26, 96],
      ],
      crosser: {
        art: art.beaver,
        box: art.BEAVER_BOX,
        wide: false,
        flies: false,
        // `rolls`: the page does not rock it. Its legs walk in the drawing and keep a foot on the ground at every moment,
        // and in the flight it sleds on its briefcase.
        rolls: true,
        says: ["Off to my new job!", "First day!", "A fresh start!"],
      },
      // The beaver walks on past its new desk: the desk slides up out of its way as it comes near, and settles back.
      corner: { art: art.newDesk, pass: "makes-room" },
      thanks: {
        art: art.beaverThanks,
        says: ["Thank you!", "Welcome aboard!"],
        answered: { coming: art.cantWait, notComing: art.savingYouCake },
      },
      picture: { art: art.atTheDesk, says: "A new start!" },
      // In the email: the beaver pops up from behind its desk and sinks back; it waves its tail, twice; then its tie flicks
      // on its knot, and the plant sways.
      motion: {
        seconds: 4.4,
        moves: [
          { of: "drawing", part: "nj-pic-beaver", origin: "33px 44px", start: 0.06, end: 0.3, poses: POP },
          { of: "drawing", part: "nj-pic-tail", origin: "44.6px 35.6px", start: 0.3, end: 0.7, poses: WAG },
          { of: "drawing", part: "nj-pic-tie", origin: "33px 35.2px", start: 0.7, end: 0.86, poses: FLICK },
          { of: "drawing", part: "nj-pic-plant", origin: "16px 31.6px", start: 0.66, end: 0.94, poses: SWAY },
        ],
      },
      maker: [
        { art: art.littleBeaver, says: "Big day!" },
        { art: art.littleNote, says: "Congrats!" },
      ],
      call: recording(deskBell),
    },
  ],
} satisfies ThemeModule;
