import { dishArt } from "../../components/dishArt";
import { goble } from "../../scene";
import type { ThemeModule } from "../theme";
import * as art from "./art";

// "Goble! Goble!" is spelled that way on purpose.

const LEAF_COLOURS = ["#c45c12", "#e08a2e", "#d4a017", "#8c3a12", "#e8b15a"];
const leaf = (nth: number) => (
  <>
    <path d="M32 58 C10 40 10 16 32 6 C54 16 54 40 32 58 Z" fill={LEAF_COLOURS[nth % LEAF_COLOURS.length]} />
    <path d="M32 56 V10" stroke={nth % 2 ? "#6a3a12" : "#8a4a18"} strokeWidth="2" fill="none" />
  </>
);
const cornucopia = (
  <>
    <path d="M6 58 L34 22 L50 34 Z" fill="#c9842e" />
    <path d="M10 56 L36 26 L46 34 Z" fill="#e0a24a" />
    <ellipse cx="44" cy="26" rx="12" ry="8" fill="#f0c14a" />
    <circle cx="38" cy="14" r="5.5" fill="#c4232a" />
    <circle cx="52" cy="12" r="5" fill="#6a8f3a" />
    <circle cx="58" cy="22" r="4.5" fill="#e08a2e" />
    <circle cx="48" cy="8" r="3.5" fill="#f6efe2" />
    <circle cx="32" cy="16" r="4" fill="#7a3412" />
  </>
);
const football = (
  <>
    <ellipse cx="32" cy="32" rx="26" ry="15" fill="#6b3a1a" />
    <path d="M32 20 V44" stroke="#f6efe2" strokeWidth="1.8" />
    <path d="M26 25 H38 M25 32 H39 M26 39 H38" stroke="#f6efe2" strokeWidth="2" strokeLinecap="round" />
  </>
);
// What the turkey beside "Thank you" and the one that walks say, in turn (the host, 2026-10-17). In a disguise, it is what
// gives him away.
const GOBBLES: [string, string] = ["Goble! Goble!", "Gobble! Gobble!"];

export default {
  colours: null,
  themes: [
    {
      key: "thanksgiving",
      name: "Thanksgiving",
      group: "holiday",
      drawnWords: true,
      tab: "🦃",
      small: leaf,
      falling: [
        [art.notATurkey, 54, 7, "Goble! Goble!"],
        [art.inAPumpkin, 34, 86, "gobble"],
        [art.cow, 22, 18, "gobble"],
        [cornucopia, 48, 78],
        [football, 36, 12],
        [art.lostGlasses, 22, 91],
        [dishArt("pumpkin pie"), 40, 70],
        [dishArt("pumpkin pie"), 24, 28],
        [dishArt("mashed potatoes"), 30, 4],
        [dishArt("rolls"), 28, 58],
        [dishArt("cranberries"), 26, 42],
        [dishArt("corn"), 34, 94],
        [art.lostMoustache, 32, 64],
      ],
      crosser: { art: <art.Crosser />, box: "0 0 64 64", wide: false, flies: false, rolls: false, says: GOBBLES },
      corner: { art: art.cornerPumpkin, pass: "bumped" },
      thanks: { art: art.gentleman, says: GOBBLES, answered: { coming: art.tryThePie, notComing: art.savedYouASlice } },
      // In the email: he tips his hat to the reader, and the moustache slips. He puts it back before anyone sees. The hat's
      // crown is close under the drawing's top edge, so it tips without a lift.
      motion: {
        seconds: 4.2,
        moves: [
          {
            of: "drawing",
            origin: "50% 96%",
            start: 0.1,
            end: 0.46,
            poses: [{ transform: "rotate(5deg)" }, { transform: "rotate(5deg)" }],
          },
          {
            of: "drawing",
            part: "thanksgiving-hat",
            origin: "38px 11px",
            start: 0.1,
            end: 0.46,
            poses: [{ transform: "translateY(2px) rotate(-8deg)" }, { transform: "translateY(2px) rotate(-8deg)" }],
          },
          {
            of: "drawing",
            part: "thanksgiving-slip",
            origin: "54px 26px",
            start: 0.4,
            end: 0.86,
            poses: [
              { transform: "translate(-1px, 3px) rotate(-26deg)", easing: "ease-in" },
              { transform: "translate(-1px, 3px) rotate(-26deg)" },
              { transform: "translate(-1px, 3px) rotate(-26deg)" },
            ],
          },
        ],
      },
      maker: [
        { art: art.gentleman, says: "Goble! Goble!" },
        { art: art.cow, says: "gobble gobble" },
      ],
      call: goble,
    },
  ],
} satisfies ThemeModule;
