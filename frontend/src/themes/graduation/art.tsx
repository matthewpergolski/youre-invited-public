import type { ReactNode } from "react";
import { eyes, glint } from "../../drawing";

// An owl in a cap tows a banner across: "CONGRATS, GRAD!". Caps, diplomas, stars, and school things fall, a bookworm
// calls the class dismissed, and the cap on the stack of books in the corner is tossed now and then, and lands again.
// No school's name, crest, or colours: a black cap, a gold tassel, a red ribbon, and books of many colours.

const CAP = "#2a2e39";
const CAP_DEEP = "#14161c";
const CAP_LIGHT = "#4a5163";
const GOLD = "#f2c14e";
const GOLD_DEEP = "#b8862a";
const GOLD_LIGHT = "#fbe6a6";
const PAPER = "#fbf3dc";
const PAPER_EDGE = "#d6c39a";
const PAPER_DEEP = "#b9a272";
const RIBBON = "#d2384a";
const RIBBON_DEEP = "#9a2233";
const TEAL = "#2f8f9d";
const TEAL_DEEP = "#1d6470";
const BLUE = "#4b6fb5";
const BLUE_DEEP = "#2f4b84";
const OWL = "#a8774f";
const OWL_DEEP = "#6e4a2c";
const OWL_WING = "#8c6140";
const OWL_LIGHT = "#f3e2c3";
const OWL_FACE = "#ecd6b2";
const AMBER = "#f6b73c";
const BEAK = "#f39a3d";
const BEAK_DEEP = "#c46d1e";
const BLUSH = "#f4a3a8";
const LEAF = "#5fae63";
const LEAF_DEEP = "#3f9348";
const WOOD = "#f1d3a1";
const PENCIL = "#f7c948";
const PENCIL_DEEP = "#d39b1c";
const ERASER = "#f29aa8";
const METAL = "#c9ccd3";
const METAL_DEEP = "#8d929c";
const WORM = "#9bd36a";
const WORM_DEEP = "#5c9a3b";
const SEA = "#5aa9e6";
const SEA_DEEP = "#2f73b0";
const INK = "#1f2430";
const WHITE = "#ffffff";

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, and each loop ends as it starts. The stack's
// moves share one turn of 12 s: past half of it, the top book gives a little bump, the cap flies up, tumbles, lands
// back on the books, and glints flash.
const moves = (
  <style>{`@media (prefers-reduced-motion: no-preference) {
.grad-wing { transform-box: view-box; transform-origin: 246px 45px; animation: grad-flap 0.6s ease-in-out infinite }
.grad-wing-late { animation-delay: -0.24s }
.grad-streamer { transform-box: view-box; transform-origin: 249.5px 20.5px; animation: grad-stream 0.6s ease-in-out infinite }
.grad-lid { animation: grad-blink 4.2s linear infinite }
.grad-banner { transform-box: view-box; transform-origin: 188px 44px; animation: grad-flutter 1.5s ease-in-out infinite }
.grad-twinkle { transform-box: fill-box; transform-origin: 50% 50%; animation: grad-twinkle 1.6s ease-in-out infinite }
.grad-twinkle-2 { animation-delay: -0.55s }
.grad-twinkle-3 { animation-delay: -1.1s }
.grad-toss { transform-box: view-box; transform-origin: 32px 22px; animation: grad-toss 12s ease-in-out infinite }
.grad-bump { animation: grad-bump 12s ease-in-out infinite }
.grad-shine { animation: grad-shine 12s ease-out infinite }
}
@keyframes grad-flap { 0%, 100% { transform: none } 50% { transform: scaleY(-0.45) } }
@keyframes grad-stream { 0%, 100% { transform: none } 50% { transform: rotate(-16deg) } }
@keyframes grad-blink { 0%, 90%, 100% { opacity: 0 } 91.5%, 94% { opacity: 1 } 95.5% { opacity: 0 } }
@keyframes grad-flutter { 0%, 100% { transform: none } 25% { transform: rotate(1.6deg) } 75% { transform: rotate(-1.6deg) } }
@keyframes grad-twinkle { 0%, 100% { transform: scale(0.7); opacity: 0.55 } 50% { transform: scale(1.15); opacity: 1 } }
@keyframes grad-toss { 0%, 48% { transform: none } 52% { transform: translate(-1px, -13px) rotate(-14deg) } 55.5% { transform: translate(1px, -16.5px) rotate(9deg) } 58.5% { transform: translate(0, -11px) rotate(-5deg) } 61.5% { transform: none } 63% { transform: translateY(-1.8px) rotate(2deg) } 64.5%, 100% { transform: none } }
@keyframes grad-bump { 0%, 48.5% { transform: none } 50% { transform: translateY(-1.6px) } 51.5%, 100% { transform: none } }
@keyframes grad-shine { 0%, 61% { opacity: 0 } 63% { opacity: 1 } 70%, 100% { opacity: 0 } }`}</style>
);

// A five-pointed star about (x, y), `r` from its middle to each point and `inner` to each notch, with one point up
// before it turns by `turn` degrees.
const starPath = (x: number, y: number, r: number, inner = r * 0.45, turn = 0) =>
  `M${Array.from({ length: 10 }, (_, nth) => {
    const angle = ((turn - 90 + nth * 36) * Math.PI) / 180;
    const reach = nth % 2 ? inner : r;
    return `${+(x + reach * Math.cos(angle)).toFixed(2)} ${+(y + reach * Math.sin(angle)).toFixed(2)}`;
  }).join(" L")} Z`;

const star = (x: number, y: number, r: number, fill: string, edge: string, width = 1.4, turn = 0) => (
  <path d={starPath(x, y, r, r * 0.46, turn)} fill={fill} stroke={edge} strokeWidth={width} strokeLinejoin="round" />
);

// ---- The cap ----

// A mortarboard seen from the front at a slant, on the 64 grid: its board from x = 9 to 55, its skull cap's lowest
// point at (32, 21.4), and its tassel hanging from the board's right corner. `tassel` names the tassel's own moves.
const CAP_BASE = "M20 14 V19.6 C25 22.6 39 22.6 44 19.6 V14 Z";
const cap = (tassel?: string) => (
  <>
    <path className="grad-cap-base" d={CAP_BASE} fill={CAP} stroke={CAP_DEEP} strokeWidth="0.8" strokeLinejoin="round" />
    <path d="M9 11 L32 17.5 L55 11 V12.9 L32 19.4 L9 12.9 Z" fill={CAP_DEEP} />
    <path d="M32 4.5 L55 11 L32 17.5 L9 11 Z" fill={CAP} stroke={CAP_LIGHT} strokeWidth="0.8" strokeLinejoin="round" />
    <path d="M14 11 L32 6" stroke={CAP_LIGHT} strokeWidth="1" strokeLinecap="round" />
    <g className={tassel}>
      <path d="M32 11 L49.6 13.4 V24" stroke={GOLD} strokeWidth="1.3" fill="none" strokeLinejoin="round" />
      <path d="M47.8 24.2 H51.4 L52.6 31.6 H46.6 Z" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="0.6" strokeLinejoin="round" />
      <path d="M48.4 26 L48 31 M49.6 26 V31.2 M50.8 26 L51.2 31" stroke={GOLD_DEEP} strokeWidth="0.5" />
      <circle cx="49.6" cy="24" r="1.5" fill={GOLD_DEEP} />
    </g>
    <circle cx="32" cy="11" r="1.6" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="0.5" />
  </>
);

// ---- What falls ----

export const capTilted = <g transform="rotate(-14 32 32) translate(0 14)">{cap()}</g>;
export const capTossed = <g transform="rotate(18 32 32) translate(0 14)">{cap()}</g>;

// A rolled diploma with a red ribbon tied round it, lying from (x0, y) to (x1, y), `r` half its thickness.
const scroll = (x0: number, x1: number, y: number, r: number) => (
  <>
    <rect x={x0} y={y - r} width={x1 - x0} height={r * 2} fill={PAPER} stroke={PAPER_EDGE} strokeWidth="1" />
    <path d={`M${x0 + 2} ${y - r * 0.45} H${x1 - 2}`} stroke={WHITE} strokeWidth={r * 0.35} opacity="0.7" strokeLinecap="round" />
    <ellipse cx={x0} cy={y} rx={r * 0.5} ry={r} fill={PAPER_EDGE} stroke={PAPER_DEEP} strokeWidth="0.8" />
    <path d={`M${x0} ${y} m-${r * 0.18} 0 a${r * 0.2} ${r * 0.4} 0 1 1 ${r * 0.36} 0`} stroke={PAPER_DEEP} strokeWidth="0.7" fill="none" />
    <ellipse cx={x1} cy={y} rx={r * 0.5} ry={r} fill={PAPER} stroke={PAPER_EDGE} strokeWidth="0.8" />
    <path d={`M${x1} ${y} m-${r * 0.18} 0 a${r * 0.2} ${r * 0.4} 0 1 1 ${r * 0.36} 0`} stroke={PAPER_DEEP} strokeWidth="0.7" fill="none" />
  </>
);
const bow = (x: number, y: number, s: number) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path
      d="M-1 1 L-3.6 7.4 L-1.6 6.6 L-0.6 8.6 Z M1 1 L3.6 7.4 L1.6 6.6 L0.6 8.6 Z"
      fill={RIBBON}
      stroke={RIBBON_DEEP}
      strokeWidth="0.6"
      strokeLinejoin="round"
    />
    <path
      d="M0 0 C-4 -5 -8 -3 -6.4 0.6 C-5 3.4 -1.6 1.6 0 0 Z M0 0 C4 -5 8 -3 6.4 0.6 C5 3.4 1.6 1.6 0 0 Z"
      fill={RIBBON}
      stroke={RIBBON_DEEP}
      strokeWidth="0.7"
      strokeLinejoin="round"
    />
    <circle r="1.6" fill={RIBBON_DEEP} />
  </g>
);
export const diploma = (
  <g transform="rotate(-24 32 32)">
    {scroll(9, 55, 32, 6.4)}
    <rect x="30.4" y="25.6" width="3.2" height="12.8" fill={RIBBON} stroke={RIBBON_DEEP} strokeWidth="0.6" />
    {bow(32, 32, 1.2)}
  </g>
);

export const goldStar = (
  <>
    {star(32, 33, 27, GOLD, GOLD_DEEP, 1.8)}
    <path d="M22 26 L28.5 24.6" stroke={WHITE} strokeWidth="2.4" strokeLinecap="round" opacity="0.7" />
  </>
);
export const paleStar = (
  <>
    {star(32, 33, 24, GOLD_LIGHT, GOLD, 1.6, 12)}
    {glint(48, 16, 5, WHITE)}
  </>
);
export const tealStar = star(32, 33, 22, TEAL, TEAL_DEEP, 1.6, -14);

// A pencil, sharpened.
export const pencil = (
  <g transform="rotate(-38 32 32)">
    <rect x="15" y="28" width="30" height="8" fill={PENCIL} stroke={PENCIL_DEEP} strokeWidth="1" />
    <path d="M15 30.7 H45 M15 33.3 H45" stroke={PENCIL_DEEP} strokeWidth="0.6" opacity="0.7" />
    <path d="M45 28 L55 32 L45 36 Z" fill={WOOD} stroke={PENCIL_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <path d="M51.6 30.6 L55 32 L51.6 33.4 Z" fill={INK} />
    <rect x="10" y="28" width="5.4" height="8" fill={METAL} stroke={METAL_DEEP} strokeWidth="0.8" />
    <path d="M11.8 28 V36 M13.6 28 V36" stroke={METAL_DEEP} strokeWidth="0.6" />
    <path d="M10 28 H7.6 C6 28 5.4 30 5.4 32 C5.4 34 6 36 7.6 36 H10 Z" fill={ERASER} stroke="#c9707f" strokeWidth="0.8" />
  </g>
);

// An apple for the teacher.
export const apple = (
  <>
    <path
      d="M32 20 C26 15 13 16 12 30 C11 44 20 57 27 57 C29.5 57 30.5 55.6 32 55.6 C33.5 55.6 34.5 57 37 57 C44 57 53 44 52 30 C51 16 38 15 32 20 Z"
      fill={RIBBON}
      stroke={RIBBON_DEEP}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path d="M18 28 C18 23 21 21 24 21" stroke={WHITE} strokeWidth="2.6" fill="none" strokeLinecap="round" opacity="0.6" />
    <path d="M32 21 C32 16 33 12 35.6 9" stroke={OWL_DEEP} strokeWidth="2.2" fill="none" strokeLinecap="round" />
    <path d="M34.6 14 C38 8 45 8 48 10 C45 15 39 16 34.6 14 Z" fill={LEAF} stroke={LEAF_DEEP} strokeWidth="1" strokeLinejoin="round" />
  </>
);

// An open book, its pages fanned a little.
export const openBook = (
  <>
    <path
      d="M6 22 C14 18 24 18 32 23 C40 18 50 18 58 22 V50 C50 46 40 46 32 51 C24 46 14 46 6 50 Z"
      fill={BLUE}
      stroke={BLUE_DEEP}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M8.5 19.5 C16 16 25 16 32 21 V47.5 C25 43 16 43 8.5 46.5 Z"
      fill={PAPER}
      stroke={PAPER_EDGE}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path
      d="M55.5 19.5 C48 16 39 16 32 21 V47.5 C39 43 48 43 55.5 46.5 Z"
      fill={WHITE}
      stroke={PAPER_EDGE}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path
      d="M12.5 24 C18 22 23 22 28 24.6 M12.5 29 C18 27 23 27 28 29.6 M12.5 34 C18 32 23 32 28 34.6 M36 24.6 C41 22 46 22 51.5 24 M36 29.6 C41 27 46 27 51.5 29 M36 34.6 C41 32 46 32 51.5 34"
      stroke={PAPER_DEEP}
      strokeWidth="1"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M32 21 V51" stroke={BLUE_DEEP} strokeWidth="1.2" />
    <path d="M44 40 V54 L46.4 51.6 L48.8 54 V40" fill={RIBBON} stroke={RIBBON_DEEP} strokeWidth="0.6" strokeLinejoin="round" />
  </>
);

// A gold rosette, for the top of the class, with two ribbon tails.
const PLEATS = 14;
export const rosette = (
  <>
    <path d="M27 36 L19 60 L24.4 56.4 L27.6 61.6 L33 40 Z" fill={TEAL} stroke={TEAL_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <path d="M37 36 L45 60 L39.6 56.4 L36.4 61.6 L31 40 Z" fill={RIBBON} stroke={RIBBON_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <path
      d={`${Array.from({ length: PLEATS * 2 }, (_, nth) => {
        const angle = (nth * Math.PI) / PLEATS;
        const reach = nth % 2 ? 17 : 20.5;
        return `${nth ? "L" : "M"}${(32 + reach * Math.cos(angle)).toFixed(2)} ${(28 + reach * Math.sin(angle)).toFixed(2)}`;
      }).join(" ")} Z`}
      fill={GOLD}
      stroke={GOLD_DEEP}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <circle cx="32" cy="28" r="12.6" fill={GOLD_LIGHT} stroke={GOLD_DEEP} strokeWidth="1" />
    {star(32, 28.6, 8.6, GOLD, GOLD_DEEP, 1)}
  </>
);

// A test paper with an A+ and a gold star.
export const aPlus = (
  <g transform="rotate(7 32 32)">
    <path d="M13 7 H45 L52 14 V57 H13 Z" fill={WHITE} stroke={PAPER_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M45 7 V14 H52" fill={PAPER} stroke={PAPER_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <path d="M18 38 H47 M18 43.5 H47 M18 49 H40" stroke={SEA} strokeWidth="1" opacity="0.7" />
    <text x="17" y="31" fill={RIBBON} fontFamily="system-ui, sans-serif" fontSize="21" fontWeight="900">
      A+
    </text>
    <path d="M17 34 C24 35.5 32 35 38 33" stroke={RIBBON} strokeWidth="1.6" fill="none" strokeLinecap="round" />
    {star(43, 50, 6.4, GOLD, GOLD_DEEP, 1)}
  </g>
);

// A bright idea.
export const lightbulb = (
  <>
    <path d="M14 18 L9 14 M50 18 L55 14 M10 32 H4 M54 32 H60 M32 5 V0.5" stroke={GOLD} strokeWidth="2.4" strokeLinecap="round" />
    <path
      d="M32 9 C21 9 15 17 15 25.6 C15 33 21 36.6 23.4 42 V45 H40.6 V42 C43 36.6 49 33 49 25.6 C49 17 43 9 32 9 Z"
      fill={GOLD_LIGHT}
      stroke={GOLD_DEEP}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path
      d="M28 42 C28 36 26 31 29 28 C30.5 31 33.5 31 35 28 C38 31 36 36 36 42"
      stroke={GOLD_DEEP}
      strokeWidth="1.2"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M20.6 22 C21.6 17.6 25 15 28.6 14.4" stroke={WHITE} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    <rect x="23" y="45" width="18" height="10" rx="1.6" fill={METAL} stroke={METAL_DEEP} strokeWidth="1" />
    <path d="M23 48.4 H41 M23 51.6 H41" stroke={METAL_DEEP} strokeWidth="0.9" />
    <path d="M27 55 H37 L35 59 H29 Z" fill={METAL_DEEP} />
  </>
);

// A globe on its stand, its land made up.
export const globe = (
  <>
    <path d="M24 56 H40 L38 60.5 H26 Z" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <path d="M32 51 V56" stroke={GOLD_DEEP} strokeWidth="2.4" />
    <circle cx="32" cy="28" r="20" fill={SEA} stroke={SEA_DEEP} strokeWidth="1.4" />
    <path
      d="M21 16 C26 13 31 15 30 20 C29 25 23 24 22 29 C21 33 16 31 14.6 27 C14 22 17 18 21 16 Z"
      fill={LEAF}
      stroke={LEAF_DEEP}
      strokeWidth="0.8"
    />
    <path
      d="M37 22 C42 19 48 22 48 28 C48 34 44 40 39 42 C36 43 35 39 37 36 C39 33 35 31 34 28 C33 25 34 23 37 22 Z"
      fill={LEAF}
      stroke={LEAF_DEEP}
      strokeWidth="0.8"
    />
    <path d="M24 41 C27 39 30 41 29 44 C27 46 24 45 24 41 Z" fill={LEAF} stroke={LEAF_DEEP} strokeWidth="0.8" />
    <path d="M18 18 C19.6 15 22 13 24.6 11.6" stroke={WHITE} strokeWidth="2.2" fill="none" strokeLinecap="round" opacity="0.6" />
    <path d="M15.4 47 A24 24 0 0 0 51 41.6" stroke={GOLD_DEEP} strokeWidth="2.6" fill="none" strokeLinecap="round" />
    <path d="M51 41.6 A24 24 0 0 0 46 8.6" stroke={GOLD_DEEP} strokeWidth="2.6" fill="none" strokeLinecap="round" />
  </>
);

// A curl of party streamer.
export const streamer = (
  <>
    <path
      d="M8 46 C14 30 24 54 30 38 C36 22 46 46 52 30 C55 22 58 20 60 22"
      stroke={TEAL}
      strokeWidth="5"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M6 22 C14 12 22 30 30 18 C36 9 44 24 52 12" stroke={GOLD} strokeWidth="4" fill="none" strokeLinecap="round" />
    {star(14, 56, 4.6, RIBBON, RIBBON_DEEP, 0.8)}
    {star(48, 52, 3.8, BLUE, BLUE_DEEP, 0.8, 20)}
  </>
);

// A bookworm in round glasses and a little cap, out of the top of a red book.
export const bookworm = (
  <>
    <rect x="12" y="38" width="40" height="22" rx="2" fill={RIBBON} stroke={RIBBON_DEEP} strokeWidth="1.4" />
    <path d="M15 38 V60 M49 38 V60" stroke={GOLD} strokeWidth="1.4" />
    <rect x="24" y="44" width="16" height="9" rx="1" fill={PAPER} stroke={PAPER_EDGE} strokeWidth="0.8" />
    <path d="M27 47.2 H37 M27 50 H34" stroke={PAPER_DEEP} strokeWidth="1" strokeLinecap="round" />
    <path d="M13.4 38 H50.6 V36 H13.4 Z" fill={PAPER} stroke={PAPER_EDGE} strokeWidth="0.8" />
    <path
      d="M26 37 C25 30 26 25 31 22 C34 20 40 20 42 24 C44 28 41 32 37 32 C34.4 32 33 34 33 37 Z"
      fill={WORM}
      stroke={WORM_DEEP}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path
      d="M27 31 C29 31.6 31 31.6 32.6 31 M26.2 35 C28 35.6 30.4 35.6 32.4 35"
      stroke={WORM_DEEP}
      strokeWidth="0.9"
      fill="none"
      strokeLinecap="round"
    />
    <circle cx="34" cy="25.6" r="3.4" fill={WHITE} opacity="0.5" stroke={INK} strokeWidth="1.1" />
    <circle cx="41" cy="25.6" r="3.4" fill={WHITE} opacity="0.5" stroke={INK} strokeWidth="1.1" />
    <path d="M37.4 25.6 H37.6" stroke={INK} strokeWidth="1.1" strokeLinecap="round" />
    {eyes(34, 41, 25.8, 1.5, INK)}
    <path d="M36 29.4 C37 30.6 39 30.6 40 29.4" stroke={INK} strokeWidth="0.9" fill="none" strokeLinecap="round" />
    <g transform="translate(37.4 21.6) scale(0.4) rotate(-10) translate(-32 -21.4)">{cap()}</g>
  </>
);

// ---- The owl, in a cap ----

const wings = (
  <>
    <path
      d="M15 33 C10 38 9.4 46 12.4 50.6 C15 50 18 48 19.6 45.4 C19 40 17.6 36 15 33 Z"
      fill={OWL_WING}
      stroke={OWL_DEEP}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path
      d="M49 33 C54 38 54.6 46 51.6 50.6 C49 50 46 48 44.4 45.4 C45 40 46.4 36 49 33 Z"
      fill={OWL_WING}
      stroke={OWL_DEEP}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path
      d="M13.6 39 C14.6 41.4 15.4 44 15.4 47 M50.4 39 C49.4 41.4 48.6 44 48.6 47"
      stroke={OWL_DEEP}
      strokeWidth="0.7"
      fill="none"
      strokeLinecap="round"
    />
  </>
);

// The owl seen from the front, its cap on, holding `held` in its wings: they wrap a diploma, and hold a `sign` by its
// sides, behind it, so its words stay clear. Its cap and tassel carry the classes the email picture moves.
const owlFront = (held: ReactNode, sign = false) => (
  <>
    <path
      d="M22.5 57 C22 59.6 20.4 60.8 19.2 61.4 M24.6 57.4 V61.8 M26.6 57 C27.2 59.6 28.6 60.8 29.8 61.4 M41.5 57 C42 59.6 43.6 60.8 44.8 61.4 M39.4 57.4 V61.8 M37.4 57 C36.8 59.6 35.4 60.8 34.2 61.4"
      stroke={BEAK}
      strokeWidth="2"
      fill="none"
      strokeLinecap="round"
    />
    <path
      d="M32 19 C45 19 51 31 50.5 43 C50 54 42 59.5 32 59.5 C22 59.5 14 54 13.5 43 C13 31 19 19 32 19 Z"
      fill={OWL}
      stroke={OWL_DEEP}
      strokeWidth="1"
    />
    <path d="M32 34 C41 34 45 42 44.5 48.5 C44 55 38.5 58.5 32 58.5 C25.5 58.5 20 55 19.5 48.5 C19 42 23 34 32 34 Z" fill={OWL_LIGHT} />
    <path d="M24.5 54 q2 2 4 0 M30 55.4 q2 2 4 0 M35.5 54 q2 2 4 0" stroke={OWL} strokeWidth="1" fill="none" strokeLinecap="round" />
    <g>
      <ellipse cx="32" cy="27" rx="18" ry="14.5" fill={OWL} stroke={OWL_DEEP} strokeWidth="1" />
      <circle cx="25" cy="28" r="7.6" fill={OWL_FACE} stroke={OWL_DEEP} strokeWidth="0.8" />
      <circle cx="39" cy="28" r="7.6" fill={OWL_FACE} stroke={OWL_DEEP} strokeWidth="0.8" />
      <circle cx="25" cy="28" r="4.8" fill={AMBER} />
      <circle cx="39" cy="28" r="4.8" fill={AMBER} />
      {eyes(25, 39, 28, 3.1, INK)}
      <ellipse cx="18.6" cy="35" rx="2.2" ry="1.3" fill={BLUSH} opacity="0.6" />
      <ellipse cx="45.4" cy="35" rx="2.2" ry="1.3" fill={BLUSH} opacity="0.6" />
      <path d="M29.8 31.8 H34.2 L32 36.4 Z" fill={BEAK} stroke={BEAK_DEEP} strokeWidth="0.6" strokeLinejoin="round" />
      <g className="grad-cap">{cap("grad-tassel")}</g>
    </g>
    {sign ? (
      <>
        {wings}
        {held}
        <path
          className="grad-wing-tip"
          d="M5.6 39 C4.4 42 5 45.6 7.4 47.4 C9.6 46.6 10.6 44 10.4 41.4 C9.6 39.6 7.6 38.6 5.6 39 Z"
          fill={OWL_WING}
          stroke={OWL_DEEP}
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        <path
          className="grad-wing-tip"
          d="M58.4 39 C59.6 42 59 45.6 56.6 47.4 C54.4 46.6 53.4 44 53.6 41.4 C54.4 39.6 56.4 38.6 58.4 39 Z"
          fill={OWL_WING}
          stroke={OWL_DEEP}
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
      </>
    ) : (
      <>
        {held}
        {wings}
      </>
    )}
  </>
);

// Beside "Thank you": the owl hugs its diploma.
export const owl = owlFront(
  <>
    {scroll(13.5, 50.5, 47, 4.2)}
    <rect x="30.5" y="42.8" width="3" height="8.4" fill={RIBBON} stroke={RIBBON_DEEP} strokeWidth="0.5" />
    {bow(32, 47, 0.75)}
  </>,
);

// A line of words on the open diploma, `length` wide about its middle.
const words = (text: string, y: number, size: number, length: number, fill: string) => (
  <text
    x="32"
    y={y}
    textAnchor="middle"
    fontFamily="system-ui, sans-serif"
    fontSize={size}
    fontWeight="900"
    fill={fill}
    textLength={length}
    lengthAdjust="spacingAndGlyphs"
  >
    {text}
  </text>
);
// After a reply: the owl holds its diploma open, and it says so.
const openDiploma = (lines: ReactNode) =>
  owlFront(
    <>
      <rect className="grad-sheet" x="8" y="36" width="48" height="19.6" fill={PAPER} stroke={PAPER_EDGE} strokeWidth="0.8" />
      <rect x="10" y="38" width="44" height="15.6" fill="none" stroke={GOLD} strokeWidth="0.6" strokeDasharray="1.4 1" />
      {lines}
      <rect x="6.5" y="33.6" width="51" height="4" rx="2" fill={PAPER} stroke={PAPER_DEEP} strokeWidth="0.8" />
      <rect x="6.5" y="54" width="51" height="4" rx="2" fill={PAPER} stroke={PAPER_DEEP} strokeWidth="0.8" />
    </>,
    true,
  );
export const seeYouThere = openDiploma(
  <>
    {words("SEE YOU", 45, 7.6, 29, INK)}
    {words("THERE!", 52.6, 8, 27, RIBBON_DEEP)}
  </>,
);
export const missYou = openDiploma(
  <>
    {words("WE'LL", 45, 7.6, 22, INK)}
    {words("MISS YOU", 52.6, 8, 34, RIBBON_DEEP)}
  </>,
);

// The owl flying right, its face to us: a banner on a rope from its feet, at (240.5, 65), to the banner, just behind its
// pole at x = 188. The owl is drawn a little larger about its feet. Its wings beat from the shoulder at (246, 45), and
// its tassel streams back from the cap's corner.
export const OWL_BOX = "0 0 300 90";
const BANNER = "M188 30 C160 27 128 35 96 31 C70 28 46 29 26 32 L36 45 L26 58 C46 55 70 55 96 58 C128 62 160 54 188 58 Z";
export const flyingOwl = (
  <>
    {moves}
    <g className="grad-twinkle">{star(14, 26, 5, GOLD, GOLD_DEEP, 0.9)}</g>
    <g className="grad-twinkle grad-twinkle-2">{star(8, 52, 4, GOLD_LIGHT, GOLD, 0.9, 18)}</g>
    <g className="grad-twinkle grad-twinkle-3">{star(18, 72, 3.4, GOLD, GOLD_DEEP, 0.8, -12)}</g>
    <g className="grad-banner">
      <path className="grad-flag" d={BANNER} fill={PAPER} stroke={GOLD_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M184 34 C158 31.4 128 39 96 35 C72 32 50 33 36 35" stroke={RIBBON} strokeWidth="1.6" fill="none" opacity="0.8" />
      <path d="M184 54 C158 50 128 58 96 54 C72 51 50 51 36 54" stroke={RIBBON} strokeWidth="1.6" fill="none" opacity="0.8" />
      <text
        x="110"
        y="49.4"
        textAnchor="middle"
        fill={RIBBON_DEEP}
        fontFamily="system-ui, sans-serif"
        fontSize="14"
        fontWeight="900"
        letterSpacing="0.6"
        textLength="134"
        lengthAdjust="spacingAndGlyphs"
      >
        CONGRATS, GRAD!
      </text>
      <path d="M188.6 27.6 V60.4" stroke={GOLD_DEEP} strokeWidth="2.6" strokeLinecap="round" />
    </g>
    <path
      className="grad-rope"
      d="M240.5 65 C222 67 204 54 186.6 44.4"
      stroke={OWL_DEEP}
      strokeWidth="1.4"
      fill="none"
      strokeLinecap="round"
    />
    <g transform="translate(236 65) scale(1.15) translate(-236 -65)">
      <g className="grad-wing grad-wing-late">
        <path
          d="M246 41 C238 26 226 17 209 14 C215 20 217 26 217 31 C223 38 233 43 246 47 Z"
          fill={OWL_DEEP}
          stroke={OWL_DEEP}
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </g>
      <path d="M228 49 L212 44.6 L215 51 L211.4 57.6 L229 56 Z" fill={OWL_WING} stroke={OWL_DEEP} strokeWidth="1" strokeLinejoin="round" />
      <ellipse cx="246" cy="51" rx="21" ry="14" transform="rotate(-12 246 51)" fill={OWL} stroke={OWL_DEEP} strokeWidth="1" />
      <ellipse cx="250" cy="55" rx="13.6" ry="8" transform="rotate(-12 250 55)" fill={OWL_LIGHT} />
      <path
        d="M244 57 q1.6 1.6 3.2 0 M250 56 q1.6 1.6 3.2 0 M256 54.4 q1.6 1.6 3.2 0"
        stroke={OWL}
        strokeWidth="0.9"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M237.6 57.6 C237.4 61 238.8 63.2 240.6 63.6 C242.4 63.2 243.8 61 243.6 57.6 Z"
        fill={OWL_LIGHT}
        stroke={OWL_DEEP}
        strokeWidth="0.7"
      />
      <path
        className="grad-grip"
        d="M238.6 62.6 C237.2 64 237.4 66.2 239 66.8 M240.6 63.2 C239.8 64.8 240.2 66.6 241.6 67 M242.6 62.6 C243.8 64 243.4 66 241.8 66.8"
        stroke={BEAK}
        strokeWidth="1.6"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx="268" cy="36" r="15" fill={OWL} stroke={OWL_DEEP} strokeWidth="1" />
      <circle cx="262" cy="37" r="6.2" fill={OWL_FACE} stroke={OWL_DEEP} strokeWidth="0.7" />
      <circle cx="274" cy="37" r="6.2" fill={OWL_FACE} stroke={OWL_DEEP} strokeWidth="0.7" />
      <circle cx="262" cy="37" r="4" fill={AMBER} />
      <circle cx="274" cy="37" r="4" fill={AMBER} />
      {eyes(262, 274, 37, 2.6, INK)}
      <g className="grad-lid" opacity="0">
        <circle cx="262" cy="37" r="4.3" fill={OWL_FACE} />
        <circle cx="274" cy="37" r="4.3" fill={OWL_FACE} />
        <path
          d="M258.4 37.4 Q262 39.6 265.6 37.4 M270.4 37.4 Q274 39.6 277.6 37.4"
          stroke={OWL_DEEP}
          strokeWidth="1"
          fill="none"
          strokeLinecap="round"
        />
      </g>
      <ellipse cx="256.6" cy="43" rx="2" ry="1.2" fill={BLUSH} opacity="0.6" />
      <ellipse cx="279.4" cy="43" rx="2" ry="1.2" fill={BLUSH} opacity="0.6" />
      <path d="M266 40.6 H270 L268 44.8 Z" fill={BEAK} stroke={BEAK_DEEP} strokeWidth="0.6" strokeLinejoin="round" />
      <g className="grad-wing">
        <path
          d="M249 44 C241 30 229 21 212 20 C218 26 220 31 219 36 C227 43 237 48 249 51 Z"
          fill={OWL_WING}
          stroke={OWL_DEEP}
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <path
          d="M241 38 C235 32 228 28 220 26 M244 44 C236 40 229 37 222 35"
          stroke={OWL_DEEP}
          strokeWidth="0.7"
          fill="none"
          strokeLinecap="round"
        />
      </g>
      <g transform="rotate(-8 268 26)">
        <path
          d="M257.6 21.6 V26.6 C262 29.2 274 29.2 278.4 26.6 V21.6 Z"
          fill={CAP}
          stroke={CAP_DEEP}
          strokeWidth="0.8"
          strokeLinejoin="round"
        />
        <path d="M248 18.6 L268 24.4 L288 18.6 V20.4 L268 26.2 L248 20.4 Z" fill={CAP_DEEP} />
        <path d="M268 12.8 L288 18.6 L268 24.4 L248 18.6 Z" fill={CAP} stroke={CAP_DEEP} strokeWidth="0.8" strokeLinejoin="round" />
        <path d="M268 18.6 L249.5 20.5" stroke={GOLD} strokeWidth="1.2" strokeLinecap="round" />
        <g className="grad-streamer">
          <path d="M249.5 20.5 C245 23 242 25.6 239.4 28.6" stroke={GOLD} strokeWidth="1.2" fill="none" strokeLinecap="round" />
          <path
            d="M241 27.4 L238 30.2 L233 35 L236.6 36.6 L240.4 31.6 Z"
            fill={GOLD}
            stroke={GOLD_DEEP}
            strokeWidth="0.6"
            strokeLinejoin="round"
          />
          <circle cx="239.6" cy="28.6" r="1.4" fill={GOLD_DEEP} />
        </g>
        <circle cx="268" cy="18.6" r="1.4" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="0.5" />
      </g>
    </g>
    {glint(293, 76, 3.4, GOLD_LIGHT)}
    {glint(198, 70, 2.8, WHITE)}
  </>
);

// ---- The stack of books in the corner, with a cap on top ----

// One book on its side, its spine to us from x0 to x1 and y0 to y1, its pages at the right end.
const book = (x0: number, x1: number, y0: number, y1: number, fill: string, deep: string, className?: string) => (
  <path
    className={className}
    d={`M${x0} ${y0} H${x1} V${y1} H${x0} Z`}
    fill={fill}
    stroke={deep}
    strokeWidth="0.9"
    strokeLinejoin="round"
  />
);
const spine = (x0: number, x1: number, y0: number, y1: number, fill: string, deep: string, className?: string) => (
  <>
    {book(x0, x1, y0, y1, fill, deep, className)}
    <rect x={x1 - 3.4} y={y0 + 1} width="3" height={y1 - y0 - 2} fill={PAPER} />
    <path
      d={`M${x1 - 3} ${y0 + 2.6} H${x1 - 0.8} M${x1 - 3} ${(y0 + y1) / 2} H${x1 - 0.8} M${x1 - 3} ${y1 - 2.6} H${x1 - 0.8}`}
      stroke={PAPER_EDGE}
      strokeWidth="0.5"
    />
    <path d={`M${x0 + 3} ${y0} V${y1} M${x1 - 6.4} ${y0} V${y1}`} stroke={GOLD_LIGHT} strokeWidth="0.9" opacity="0.85" />
    <rect x={(x0 + x1) / 2 - 7} y={y0 + (y1 - y0) / 2 - 1.6} width="11" height="3.2" rx="0.6" fill={GOLD_LIGHT} opacity="0.85" />
  </>
);

// The top book's spine is at y = 28; the cap rests on it, its skull cap's lowest point at (32, 28).
export const books = (
  <>
    {moves}
    <ellipse cx="31" cy="59.4" rx="27" ry="3" fill={CAP_DEEP} opacity="0.3" />
    {spine(6, 56, 49.5, 58.5, TEAL, TEAL_DEEP)}
    {spine(10, 53, 42, 49.5, RIBBON, RIBBON_DEEP)}
    {spine(8, 50, 35, 42, BLUE, BLUE_DEEP)}
    <g className="grad-bump">{spine(13, 49, 28, 35, GOLD, GOLD_DEEP, "grad-top")}</g>
    <g className="grad-toss">
      <g transform="translate(32 28) scale(0.66) translate(-32 -21.4)">{cap()}</g>
    </g>
    <g className="grad-shine" opacity="0">
      {glint(10, 20, 3.2, GOLD_LIGHT)}
      {glint(54, 18, 2.8, GOLD_LIGHT)}
      {glint(5, 31, 2, WHITE)}
      {glint(59, 29, 2, WHITE)}
    </g>
  </>
);

// ---- The eight small ones: stars and confetti, with a blue cap as the fifth. ----

export const small: ReactNode[] = [
  <path key="a" d={starPath(32, 33, 26)} fill={GOLD} />,
  <rect key="b" x="22" y="14" width="20" height="36" rx="3" fill={TEAL} transform="rotate(28 32 32)" />,
  <path key="c" d={starPath(32, 33, 24, 11, 16)} fill={GOLD_LIGHT} />,
  <circle key="d" cx="32" cy="32" r="18" fill={RIBBON} />,
  <path key="e" d="M32 12 L58 24 L32 36 L6 24 Z M18 30 V40 C24 45 40 45 46 40 V30 L32 36 Z" fill={BLUE} />,
  <rect key="f" x="22" y="14" width="20" height="36" rx="3" fill={BLUE} transform="rotate(-34 32 32)" />,
  <path key="g" d={starPath(32, 33, 22, 10, -18)} fill={TEAL} />,
  <path key="h" d={starPath(32, 33, 28)} fill={GOLD_DEEP} />,
];
