import { recording } from "../../scene";
import type { Pose, ThemeModule } from "../theme";
import * as art from "./art";
import diceRoll from "./dice-roll.m4a";

// The photo is held up to be seen: it tips to one side on its foot, then the other, and stands straight.
const SHOW: Pose[] = [
  { transform: "rotate(-6deg)", easing: "ease-in-out" },
  { transform: "rotate(4deg)", easing: "ease-in-out" },
  { transform: "none" },
];

// The bird hops on the capybara's head, twice.
const HOP: Pose[] = [
  { transform: "translateY(-3px)", easing: "ease-out" },
  { transform: "none", easing: "ease-in" },
  { transform: "translateY(-3px)", easing: "ease-out" },
  { transform: "none", easing: "ease-in" },
];

// The mouse pops up on the capybara's back to be seen, and settles.
const POP: Pose[] = [
  { transform: "translateY(-3px)", easing: "ease-out" },
  { transform: "translateY(-3px)", easing: "ease-in" },
  { transform: "none" },
];

// The frog waves at the camera: its arm swings out and back twice on its shoulder.
const WAVE: Pose[] = [
  { transform: "rotate(-28deg)", easing: "ease-in-out" },
  { transform: "rotate(14deg)", easing: "ease-in-out" },
  { transform: "rotate(-28deg)", easing: "ease-in-out" },
  { transform: "rotate(14deg)", easing: "ease-in-out" },
  { transform: "none" },
];

export default {
  // A summer afternoon with friends: a pale aqua card, fuchsia titles, and grape lines; a jade button. The tiles take
  // turns in fuchsia and cobalt. At night, a game night: a deep teal card, orchid titles, and aqua lines.
  colours: {
    light: {
      card: "#d0f2f2",
      ink: "#102a2a",
      accentText: "#7240b0",
      softText: "#2c4a49",
      amber: "#a8f5cc",
      quietText: "#3d5958",
      bar: "#102a2a",
      speech: "#fbffff",
      tileTop: "#9e2f7f",
      tileBottom: "#84256a",
      field: "#ffffff",
      panel: "#e4f8f8",
      titleText: "#a62e6f",
    },
    dark: {
      card: "#002e2e",
      ink: "#e8fbfa",
      accentText: "#58f4e1",
      softText: "#c6e3e1",
      amber: "#a8f5cc",
      quietText: "#9fc2c0",
      bar: "#011f1f",
      speech: "#0f4040",
      tileTop: "#9e2f7f",
      tileBottom: "#84256a",
      field: "#0a3a3a",
      panel: "#0a3a3a",
      titleText: "#f6b9ed",
      good: "#6fdca0",
    },
    button: { ground: "#41d094", hover: "#6fdcae", words: "#0b3a28" },
    tileOdd: ["#1763b5", "#12519a"],
    ruleStart: "#a62e6f",
    shower: { colours: ["#c2287f", "#41d094", "#ffc83d", "#fbffff", "#2a62c9"], shape: "round" },
  },
  themes: [
    {
      key: "get-together",
      // A hyphen that never breaks the line (U+2011), so the name stays whole in a narrow card: "get-" never ends a line.
      name: "Friends' get\u2011together",
      group: "party",
      drawnWords: true,
      tab: "🎲",
      small: (nth) => art.small[nth % art.small.length],
      falling: [
        [art.oneDie, 38, 8],
        [art.marshmallow, 32, 90],
        [art.cardDiamond, 40, 20],
        [art.lantern, 44, 78],
        [art.fallingPawn, 34, 94],
        [art.smoreFalling, 40, 12],
        [art.bracelet, 38, 68],
        [art.littlePhoto, 42, 30],
        [art.frisbee, 44, 56],
        [art.cardClub, 36, 84],
        [art.marshmallow, 26, 40],
        [art.oneDie, 30, 4],
        [art.smoreFalling, 30, 62],
      ],
      crosser: {
        art: art.capybara,
        box: art.CAPYBARA_BOX,
        wide: false,
        flies: false,
        // `rolls`: the page does not rock it. Its legs walk in the drawing and keep a foot on the ground at every moment,
        // and in the opening flight it swims.
        rolls: true,
        says: ["Room for one more!", "Scoot over!", "The more the merrier!"],
      },
      // To one person, a group's words read as an invite to a crowd.
      forOne: { crosser: { says: ["Saved you a seat!", "Can't wait!", "See you soon!"] } },
      // The capybara walks on past the picnic: a friend does not knock the game over. The game slides up out of its way as
      // it comes near, and settles back. Its dice tumble as the capybara reaches it.
      corner: { art: art.picnicGame, pass: "makes-room" },
      thanks: {
        art: art.photoThanks,
        says: ["Say cheese!", "Squeeze in!"],
        answered: { coming: art.seeYouThere, notComing: art.missYou },
      },
      picture: { art: art.photoPicture, says: "Let's hang out!" },
      // In the email: the photo is held up and tips on its foot; then the bird hops twice on the capybara's head, the
      // mouse pops up on its back, and the frog waves.
      motion: {
        seconds: 4.6,
        moves: [
          { of: "drawing", origin: "50% 100%", start: 0.06, end: 0.3, poses: SHOW },
          { of: "drawing", part: "gt-pic-bird", start: 0.3, end: 0.6, poses: HOP },
          { of: "drawing", part: "gt-pic-mouse", start: 0.52, end: 0.72, poses: POP },
          { of: "drawing", part: "gt-pic-arm", origin: "55.97px 44.67px", start: 0.62, end: 0.95, poses: WAVE },
        ],
      },
      maker: [
        { art: art.littleDie, says: "Your turn!" },
        { art: art.littleSmore, says: "Save me a s'more!" },
      ],
      call: recording(diceRoll),
    },
  ],
} satisfies ThemeModule;
