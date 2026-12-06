import type { ReactNode } from "react";
import { eye, glint, heartPath } from "../../drawing";

// An old penguin couple walk across, flipper in flipper: she in her shawl and pearls with her handbag, he in his
// sweater vest and flat cap, with his cane. Once in each pass he tips his cap to her, and a heart pops up between
// them. Hearts, rose petals, reading glasses, and slippers fall, and two seahorses float down with their tails curled
// together. In the corner, a cake on Grandma's cake stand has a number candle that cannot decide on a number: it
// flips from one to fifty and back to forever. Beside "Thank you", two old swans float on the pond, in spectacles.

const MULBERRY = "#7a2e5c";
const MULBERRY_DEEP = "#4f1a3c";
const MULBERRY_LIGHT = "#e9b3d4";
const SEA = "#8fd3c1";
const SEA_DEEP = "#2f7f6f";
const SEA_LIGHT = "#d5f1e9";
const SILVER = "#c9ced8";
const SILVER_DEEP = "#6f7686";
const SILVER_LIGHT = "#eef0f5";
const ROSE = "#e58fa6";
const ROSE_DEEP = "#b4506d";
const ROSE_LIGHT = "#f7c9d5";
const HONEY = "#f6b73c";
const HONEY_LIGHT = "#fff1b8";
const BEAK = "#f29a3a";
const BEAK_DEEP = "#b8621a";
const FEATHER = "#2b3140";
const FEATHER_DEEP = "#171b25";
const TWEED = "#9aa1ae";
const TWEED_DEEP = "#5c6371";
const WOOD = "#9a6a3c";
const WOOD_DEEP = "#5e3d1f";
const LINEN = "#fbf6ec";
const ICING = "#fffaf6";
const CHEEK = "#f6a2b5";
const INK = "#2c2a33";
const WHITE = "#ffffff";

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, and each loop ends as it starts. A part
// that turns or grows turns about a point on itself: its own box (`fill-box`), or a point in the drawing's own units
// on a part with no transformed group around it but a bob.
// - The penguins walk in step: each lifts its near foot, then its far foot, and each comes down where it was, so each
//   always has a foot on the ground. They bob together, so their joined flippers stay joined. Her handbag swings
//   from her flipper. Once in each pass, while they are on the screen of a phone or a computer, he tips his cap and a
//   heart pops up from their joined flippers. Those two run with the pass (`.go`, the page's 9 s `strut` in
//   styles.css), so their 9 s must stay the pass's.
// - The corner: the candle flips through its numbers in a 10 s turn, each flame flickers, and sparkles show when it
//   comes back to forever.
// - The swans bob on the pond, out of step, the heart between them rises a little, and the ripples spread.
// - A falling heart throbs, a sea-glass heart glints, and a seahorse's fin flutters.
const moves = (
  <style>{`@media (prefers-reduced-motion: no-preference) {
.an-step { animation: an-step 1s ease-in-out infinite }
.an-step-late { animation-delay: -0.5s }
.an-bob { animation: an-bob 0.5s ease-in-out infinite }
.an-bag { transform-box: fill-box; transform-origin: 50% 0%; animation: an-bag 1s ease-in-out infinite }
.an-cap { transform-box: fill-box; transform-origin: 5% 100% }
.go .an-cap { animation: an-cap 9s ease-in-out both }
.an-pop { transform-box: fill-box; transform-origin: 50% 100% }
.go .an-pop { animation: an-pop 9s ease-out both }
.an-number { transform-box: fill-box; transform-origin: 50% 100% }
.an-forever { animation: an-forever 10s ease-in-out infinite }
.an-one { animation: an-one 10s ease-in-out infinite }
.an-ten { animation: an-ten 10s ease-in-out infinite }
.an-twenty-five { animation: an-twenty-five 10s ease-in-out infinite }
.an-forty { animation: an-forty 10s ease-in-out infinite }
.an-fifty { animation: an-fifty 10s ease-in-out infinite }
.an-flame { transform-box: fill-box; transform-origin: 50% 100%; animation: an-flame 0.7s ease-in-out infinite }
.an-flame-late { animation-delay: -0.35s }
.an-sparkle { transform-box: fill-box; transform-origin: 50% 50%; animation: an-sparkle 10s ease-out infinite }
.an-float { animation: an-float 2.4s ease-in-out infinite }
.an-float-late { animation-delay: -1.2s }
.an-rise { animation: an-rise 3.2s ease-in-out infinite }
.an-ripple { transform-box: fill-box; transform-origin: 50% 50%; animation: an-ripple 3.2s ease-out infinite }
.an-ripple-late { animation-delay: -1.6s }
.an-throb { transform-box: fill-box; transform-origin: 50% 50%; animation: an-throb 1.6s ease-in-out infinite }
.an-glint { transform-box: fill-box; transform-origin: 50% 50%; animation: an-glint 2.2s ease-in-out infinite }
.an-fin { transform-box: fill-box; transform-origin: 100% 50%; animation: an-fin 0.6s ease-in-out infinite }
.an-fin-right { transform-origin: 0% 50% }
}
@keyframes an-step { 0%, 50%, 100% { transform: none } 25% { transform: translateY(-3px) } }
@keyframes an-bob { 0%, 100% { transform: none } 50% { transform: translateY(-1.2px) } }
@keyframes an-bag { 0%, 100% { transform: rotate(-7deg) } 50% { transform: rotate(7deg) } }
@keyframes an-cap { 0%, 36%, 58%, 100% { transform: none } 42%, 52% { transform: rotate(-24deg) } }
@keyframes an-pop { 0%, 38%, 62%, 100% { transform: translateY(0) scale(0.2); opacity: 0 } 42% { transform: translateY(-14px) scale(1.15); opacity: 1 } 46% { transform: translateY(-17px) scale(0.95); opacity: 1 } 56% { transform: translateY(-22px) scale(1); opacity: 1 } }
@keyframes an-forever { 0%, 14%, 80%, 100% { transform: none; opacity: 1 } 17%, 77% { transform: scale(1, 0.02); opacity: 0 } }
@keyframes an-one { 0%, 17%, 29%, 100% { transform: scale(1, 0.02); opacity: 0 } 20%, 26% { transform: none; opacity: 1 } }
@keyframes an-ten { 0%, 29%, 41%, 100% { transform: scale(1, 0.02); opacity: 0 } 32%, 38% { transform: none; opacity: 1 } }
@keyframes an-twenty-five { 0%, 41%, 53%, 100% { transform: scale(1, 0.02); opacity: 0 } 44%, 50% { transform: none; opacity: 1 } }
@keyframes an-forty { 0%, 53%, 65%, 100% { transform: scale(1, 0.02); opacity: 0 } 56%, 62% { transform: none; opacity: 1 } }
@keyframes an-fifty { 0%, 65%, 77%, 100% { transform: scale(1, 0.02); opacity: 0 } 68%, 74% { transform: none; opacity: 1 } }
@keyframes an-flame { 0%, 100% { transform: none } 50% { transform: scale(0.86, 1.12) } }
@keyframes an-sparkle { 0%, 79%, 92%, 100% { transform: scale(0.3); opacity: 0 } 83% { transform: scale(1.15); opacity: 1 } 87% { transform: scale(0.9); opacity: 1 } }
@keyframes an-float { 0%, 100% { transform: none } 50% { transform: translateY(1.2px) } }
@keyframes an-rise { 0%, 100% { transform: none } 50% { transform: translateY(-2.4px) } }
@keyframes an-ripple { 0% { transform: scale(0.5); opacity: 0 } 15% { transform: scale(0.65); opacity: 0.9 } 100% { transform: scale(1.2); opacity: 0 } }
@keyframes an-throb { 0%, 100% { transform: none } 15% { transform: scale(1.08) } 30% { transform: scale(0.97) } 45% { transform: scale(1.05) } }
@keyframes an-glint { 0%, 100% { transform: scale(0.6); opacity: 0.5 } 50% { transform: scale(1.1); opacity: 1 } }
@keyframes an-fin { 0%, 100% { transform: none } 50% { transform: scale(0.6, 1) } }`}</style>
);

// ---- Shapes the look draws more than once ----

// A round-ended stroke with an outline, from `d`.
const limb = (d: string, width: number, fill: string, edge: string) => (
  <>
    <path d={d} stroke={edge} strokeWidth={width + 1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} stroke={fill} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </>
);

// One lens of a pair of spectacles seen from the side, about (x, y), with its arm back to (armX, armY).
const lens = (x: number, y: number, r: number, armX: number, armY: number) => (
  <>
    <path d={`M${x - r} ${y - 0.4} L${armX} ${armY}`} stroke={SILVER_DEEP} strokeWidth={r * 0.24} strokeLinecap="round" />
    <circle cx={x} cy={y} r={r} fill={WHITE} fillOpacity="0.28" stroke={SILVER_DEEP} strokeWidth={r * 0.24} />
    <path
      d={`M${x - r * 0.5} ${y - r * 0.45} Q${x - r * 0.1} ${y - r * 0.75} ${x + r * 0.35} ${y - r * 0.6}`}
      stroke={WHITE}
      strokeWidth={r * 0.18}
      fill="none"
      strokeLinecap="round"
    />
  </>
);

// A heart with a stitched seam inside its edge, as a quilted or felt heart is.
const stitchedHeart = (x: number, y: number, r: number, fill: string, edge: string, seam: string) => (
  <>
    <path d={heartPath(x, y, r)} fill={fill} stroke={edge} strokeWidth={r * 0.08} strokeLinejoin="round" />
    <path
      d={heartPath(x, y + r * 0.04, r * 0.8)}
      fill="none"
      stroke={seam}
      strokeWidth={r * 0.06}
      strokeDasharray={`${r * 0.16} ${r * 0.12}`}
      strokeLinecap="round"
    />
  </>
);

// A rose seen from above about (x, y), `r` from its middle to the edge of its outer petals.
const rosette = (x: number, y: number, r: number, fill: string, edge: string, light: string) => (
  <>
    <circle cx={x} cy={y} r={r} fill={fill} stroke={edge} strokeWidth={r * 0.1} />
    <path
      d={`M${x - r * 0.62} ${y + r * 0.1} C${x - r * 0.6} ${y - r * 0.6} ${x + r * 0.5} ${y - r * 0.7} ${x + r * 0.6} ${y - r * 0.05} C${x + r * 0.62} ${y + r * 0.55} ${x - r * 0.2} ${y + r * 0.6} ${x - r * 0.25} ${y + r * 0.05} C${x - r * 0.25} ${y - r * 0.3} ${x + r * 0.25} ${y - r * 0.28} ${x + r * 0.22} ${y + r * 0.05}`}
      stroke={edge}
      strokeWidth={r * 0.12}
      fill="none"
      strokeLinecap="round"
    />
    <path
      d={`M${x - r * 0.5} ${y - r * 0.55} Q${x - r * 0.1} ${y - r * 0.85} ${x + r * 0.35} ${y - r * 0.7}`}
      stroke={light}
      strokeWidth={r * 0.12}
      fill="none"
      strokeLinecap="round"
    />
  </>
);

// One rose petal, its base at (x, y), `length` long toward `turn` degrees (0 is up).
const petal = (x: number, y: number, length: number, turn: number, fill = ROSE, edge = ROSE_DEEP) => (
  <g transform={`rotate(${turn} ${x} ${y})`}>
    <path
      d={`M${x} ${y} C${x - length * 0.55} ${y - length * 0.2} ${x - length * 0.5} ${y - length * 0.95} ${x} ${y - length} C${x + length * 0.5} ${y - length * 0.95} ${x + length * 0.55} ${y - length * 0.2} ${x} ${y} Z`}
      fill={fill}
      stroke={edge}
      strokeWidth={length * 0.05}
      strokeLinejoin="round"
    />
    <path
      d={`M${x} ${y - length * 0.15} Q${x - length * 0.12} ${y - length * 0.55} ${x + length * 0.05} ${y - length * 0.85}`}
      stroke={ROSE_LIGHT}
      strokeWidth={length * 0.07}
      fill="none"
      strokeLinecap="round"
    />
  </g>
);

// ---- The two old penguins: the crosser ----

// The drawing's own units run from x 10 to 118: the couple faces right, their feet on the ground at y 74.
export const PENGUINS_BOX = "10 4 108 72";
const GROUND = 74;

// A webbed foot flat on the ground, its heel at x - 4 and its toes at x + 7, on a short leg whose top is hidden in the
// body. It steps: it lifts and comes down where it was.
const foot = (x: number, fill: string, className: string) => (
  <g className={`an-step ${className}`}>
    <rect className="an-leg" x={x - 2.2} y="64" width="4.4" height="8" rx="2" fill={fill} stroke={BEAK_DEEP} strokeWidth="0.7" />
    <path
      className="an-foot"
      d={`M${x - 4} ${GROUND} C${x - 4.2} ${GROUND - 2.6} ${x - 1.4} ${GROUND - 3.6} ${x + 1.6} ${GROUND - 3.2} L${x + 6.4} ${GROUND - 1.6} C${x + 7.6} ${GROUND - 1} ${x + 7.4} ${GROUND} ${x + 6} ${GROUND} Z`}
      fill={fill}
      stroke={BEAK_DEEP}
      strokeWidth="0.7"
      strokeLinejoin="round"
    />
  </g>
);

// She is the one behind, on the left: a white perm with a flower clip, spectacles on a chain, a mulberry shawl, pearls,
// and her handbag on her far flipper. Her near flipper reaches forward and holds his.
const herFarSide = (
  <>
    <path
      d="M33.6 45 C29 48.4 25 52 21.6 55.4 C20.6 56.6 21.6 57.8 22.8 57.2 C27 54.6 31 52 35 49.6 Z"
      fill={FEATHER_DEEP}
      stroke={FEATHER_DEEP}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    <g className="an-bag">
      <path className="an-bag-handle" d="M17.6 59.6 C17.6 55.4 25.4 55.4 25.4 59.6" stroke={MULBERRY_DEEP} strokeWidth="1.1" fill="none" />
      <path
        d="M15.8 59.4 H27.2 C27.8 59.4 28.1 59.8 28 60.4 L27 66.6 C26.9 67.3 26.4 67.6 25.8 67.6 H17.2 C16.6 67.6 16.1 67.3 16 66.6 L15 60.4 C14.9 59.8 15.2 59.4 15.8 59.4 Z"
        fill={MULBERRY}
        stroke={MULBERRY_DEEP}
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <path d="M15.4 62 H27.6" stroke={MULBERRY_DEEP} strokeWidth="0.7" />
      <circle cx="21.5" cy="62" r="1.1" fill={SILVER} stroke={SILVER_DEEP} strokeWidth="0.5" />
    </g>
  </>
);

const her = (
  <>
    <path
      className="an-her-body"
      d="M40 26 C50 26 55 36 55.5 48 C56 60 52 71 40 71 C28 71 24.5 60 25 48 C25.5 36 30 26 40 26 Z"
      fill={FEATHER}
      stroke={FEATHER_DEEP}
      strokeWidth="0.9"
    />
    <path
      d="M46.4 34.4 C52 38.4 54.2 46 54.2 54 C54.2 62.6 50.6 69.2 43 70 C37 69.2 35.8 61 36.6 53 C37.4 45 40.4 37.8 46.4 34.4 Z"
      fill={WHITE}
    />
    {/* Her white perm, with a sea-glass flower clip. */}
    <circle cx="34.6" cy="27" r="2.6" fill={WHITE} stroke={SILVER_DEEP} strokeWidth="0.6" />
    <circle cx="39" cy="25" r="2.9" fill={WHITE} stroke={SILVER_DEEP} strokeWidth="0.6" />
    <circle cx="43.6" cy="25.8" r="2.5" fill={WHITE} stroke={SILVER_DEEP} strokeWidth="0.6" />
    <circle cx="37" cy="27.4" r="1.6" fill={WHITE} />
    {[0, 72, 144, 216, 288].map((turn) => (
      <circle
        key={turn}
        cx={+(46.6 + 1.5 * Math.cos((turn * Math.PI) / 180)).toFixed(2)}
        cy={+(25.4 + 1.5 * Math.sin((turn * Math.PI) / 180)).toFixed(2)}
        r="1.2"
        fill={SEA}
        stroke={SEA_DEEP}
        strokeWidth="0.35"
      />
    ))}
    <circle cx="46.6" cy="25.4" r="0.8" fill={HONEY} />
    <path d="M53 32.6 L60.4 35.2 L53 37.8 Z" fill={BEAK} stroke={BEAK_DEEP} strokeWidth="0.7" strokeLinejoin="round" />
    {eye(49.2, 31.6, 1.6)}
    <ellipse cx="50.2" cy="37" rx="2" ry="1.2" fill={CHEEK} opacity="0.9" />
    {lens(49.4, 31.6, 3.4, 41.6, 30.6)}
    {/* The chain of her spectacles, from the arm round the back of her neck. */}
    <path d="M41.6 30.6 C37 33 32.4 37 30.4 40.4" stroke={SILVER_DEEP} strokeWidth="0.6" strokeDasharray="0.7 0.7" fill="none" />
    {/* Her shawl, knitted, with a fringe, over her shoulders and down her back. */}
    <path
      d="M26.6 38.6 C31 36 44 36.6 53.2 40.8 L51.6 46.6 C44.4 43.8 35 43.8 28 46.8 L23.2 54.8 C22.4 49 23.6 42.6 26.6 38.6 Z"
      fill={MULBERRY}
      stroke={MULBERRY_DEEP}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path
      d="M30 40.2 l1.6 1.6 l1.6 -1.6 M36 39.4 l1.6 1.6 l1.6 -1.6 M42 39.8 l1.6 1.6 l1.6 -1.6 M47.4 41 l1.6 1.6 l1.6 -1.6"
      stroke={MULBERRY_LIGHT}
      strokeWidth="0.6"
      fill="none"
      opacity="0.8"
    />
    <path
      d="M51.8 47 l-0.4 2.2 M49.6 46.2 l-0.4 2.2 M47.4 45.6 l-0.4 2.2 M24 55.4 l-0.8 2 M25.6 52.6 l-1 1.8"
      stroke={MULBERRY}
      strokeWidth="0.8"
      strokeLinecap="round"
    />
    {/* Pearls, at her throat under the shawl's edge. */}
    {[
      [45.4, 42.6],
      [47.6, 43.2],
      [49.8, 44],
    ].map(([x, y]) => (
      <circle key={x} cx={x} cy={y} r="0.9" fill={WHITE} stroke={SILVER_DEEP} strokeWidth="0.35" />
    ))}
  </>
);

// He is the one in front, on the right: a flat cap over a bald head, bushy brows, spectacles, a bow tie, a sweater vest,
// and his cane in his far flipper. His near flipper reaches back and holds hers.
// The cane stands on the ground while his body bobs: its shaft is upright, so his flipper slides along it.
const cane = (
  <>
    <path
      className="an-cane"
      d="M110.5 72.4 L108.8 47.6 C108.6 44 106.6 42.6 104.8 43.2 C103.2 43.8 103 45.6 103.8 46.6"
      stroke={WOOD_DEEP}
      strokeWidth="3"
      fill="none"
      strokeLinecap="round"
    />
    <path
      d="M110.5 72.4 L108.8 47.6 C108.6 44 106.6 42.6 104.8 43.2 C103.2 43.8 103 45.6 103.8 46.6"
      stroke={WOOD}
      strokeWidth="1.8"
      fill="none"
      strokeLinecap="round"
    />
    <path className="an-cane-tip" d="M110.2 71.4 L110.5 73" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
  </>
);

const hisFarSide = (
  <>
    <path
      className="an-cane-flipper"
      d="M93 42 C98 42.6 103.6 44 108 45.4 C109.4 46 109.2 48 107.6 48.2 C102.6 48.4 97.6 48 93.4 48.4 Z"
      fill={FEATHER_DEEP}
      stroke={FEATHER_DEEP}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
  </>
);

// His cap, about a point on his head near its back edge: he tips it once in each pass.
const cap = (
  <g className="an-cap">
    <path
      d="M74.4 22.4 C75.4 16 81.6 13.4 88 13.6 C94.4 13.8 98.4 16.6 99.6 20.2 L105.2 21.4 C106.2 22.2 105.4 23.6 103.8 23.6 L76 23.6 C74.8 23.6 74.2 23.2 74.4 22.4 Z"
      fill={TWEED}
      stroke={TWEED_DEEP}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path
      d="M77.6 19 L95.6 17.4 M78.6 16.4 L93.4 15.6 M76.2 21.6 L98.6 20"
      stroke={TWEED_DEEP}
      strokeWidth="0.45"
      strokeDasharray="1 0.8"
      opacity="0.8"
    />
    <path d="M99.6 20.2 C99 21.6 99.2 22.8 100.4 23.6" stroke={TWEED_DEEP} strokeWidth="0.6" fill="none" />
    <circle cx="87.6" cy="13.8" r="1" fill={TWEED_DEEP} />
  </g>
);

const him = (
  <>
    <path
      className="an-his-body"
      d="M86 18 C97 18 102.5 30 103 44 C103.5 59 99 71 86 71 C73 71 69 59 69.5 44 C70 30 75 18 86 18 Z"
      fill={FEATHER}
      stroke={FEATHER_DEEP}
      strokeWidth="0.9"
    />
    <path d="M93 27 C99.5 32 102 40 102 50 C102 61 97.6 69.6 89 70 C82 69.4 81 59 82 50 C83 40 86 31 93 27 Z" fill={WHITE} />
    {/* His sweater vest: knitted, with buttons down its front edge and a ribbed hem. */}
    <path
      d="M70.6 36 C75 34 80 34.4 84.6 36 C82.8 42 81.8 47 82 52 C82.1 56 82.5 59.6 83.2 62.6 C78 63.8 74 63.4 72 62.2 C70 55 69.8 44 70.6 36 Z"
      fill={SEA}
      stroke={SEA_DEEP}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path
      d="M74 37.6 V61.4 M77.4 37.2 V62.6 M80.6 37.4 V62.8"
      stroke={SEA_DEEP}
      strokeWidth="0.5"
      strokeDasharray="1.2 0.8"
      opacity="0.6"
    />
    <path d="M72.4 60.4 C76 61.4 79.6 61.4 82.9 60.6" stroke={SEA_DEEP} strokeWidth="0.6" fill="none" />
    {[
      [83.4, 41],
      [82.5, 46.6],
      [82.4, 52.4],
      [82.8, 58],
    ].map(([x, y]) => (
      <circle key={y} cx={x} cy={y} r="0.95" fill={MULBERRY} stroke={MULBERRY_DEEP} strokeWidth="0.4" />
    ))}
    {/* Under the cap: a bald head, and one hair that will not lie down. */}
    <path d="M86 18.4 C86.6 15.8 88.6 15.6 88.4 17.4" stroke={FEATHER_DEEP} strokeWidth="0.6" fill="none" strokeLinecap="round" />
    <path
      d="M72.4 26.6 C72.8 24.4 74.2 23 75.6 23.4 C76.6 24.6 75.6 26.8 73.8 27.6 Z"
      fill={WHITE}
      stroke={SILVER_DEEP}
      strokeWidth="0.5"
    />
    <path d="M101.4 29.8 L109.2 32.6 L101.4 35.4 Z" fill={BEAK} stroke={BEAK_DEEP} strokeWidth="0.7" strokeLinejoin="round" />
    {eye(95, 29, 1.7)}
    <ellipse cx="97.4" cy="34.6" rx="2" ry="1.2" fill={CHEEK} opacity="0.9" />
    {lens(95.2, 29, 3.6, 87.4, 28)}
    {/* A bushy white brow over his spectacles. */}
    <path d="M91 24.6 C93 23.2 96.4 23.4 99 25.2" stroke={SILVER_DEEP} strokeWidth="2.6" fill="none" strokeLinecap="round" />
    <path d="M91 24.6 C93 23.2 96.4 23.4 99 25.2" stroke={WHITE} strokeWidth="1.6" fill="none" strokeLinecap="round" />
    {/* A mulberry bow tie at his throat. */}
    <path
      d="M98.2 39.6 L94.6 37.4 V41.8 Z M98.2 39.6 L101.8 37.4 V41.8 Z"
      fill={MULBERRY}
      stroke={MULBERRY_DEEP}
      strokeWidth="0.6"
      strokeLinejoin="round"
    />
    <circle cx="98.2" cy="39.6" r="1" fill={MULBERRY_DEEP} />
    {cap}
  </>
);

// Their joined flippers: hers reaches forward from her shoulder, his reaches back from his, and the tips overlap. Each
// tip stays inside the other's flipper. They are drawn in the drawing's own units.
const flippers = (
  <>
    <path
      className="an-her-flipper"
      d="M49.6 42.4 C55.4 43.4 61.6 48 66.6 53.6 C67.8 55 66.6 56.8 64.8 56.2 C60 54.4 55 52.6 50 50.6 Z"
      fill={FEATHER}
      stroke={FEATHER_DEEP}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    <path
      className="an-his-flipper"
      d="M80.6 42.4 C75 44.4 70 48.4 65.8 53.4 C64.8 54.8 66 56.6 67.8 56 C72 53.6 76.4 51.2 81 49.2 Z"
      fill={FEATHER}
      stroke={FEATHER_DEEP}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
  </>
);

// The heart that pops up from their joined flippers, once in each pass. At rest it is unseen, at the clasp.
const pop = (
  <g className="an-pop" opacity="0">
    <path d={heartPath(66.2, 49.6, 4.4)} fill={ROSE} stroke={ROSE_DEEP} strokeWidth="0.8" strokeLinejoin="round" />
    <path d="M63 48.4 Q63.6 46.8 65 46.6" stroke={WHITE} strokeWidth="0.8" fill="none" strokeLinecap="round" />
  </g>
);

// She is drawn about x 40 and walks five units to the right of that, close to him.
const NEAR_HIM = "translate(5 0)";

export const penguins = (
  <>
    {moves}
    <g transform={NEAR_HIM}>{foot(35, BEAK_DEEP, "an-step-late")}</g>
    {foot(80, BEAK_DEEP, "an-step-late")}
    {cane}
    <g className="an-bob">
      <g transform={NEAR_HIM}>{herFarSide}</g>
      {hisFarSide}
    </g>
    <g transform={NEAR_HIM}>{foot(44, BEAK, "")}</g>
    {foot(90, BEAK, "")}
    <g className="an-bob">
      <g transform={NEAR_HIM}>{her}</g>
      {him}
      {flippers}
      {pop}
    </g>
  </>
);

// ---- The cake in the corner ----

// A number candle: each figure is a candle of wax, `d` drawn as a thick round line with a dark edge and a light stripe,
// with a flame on a wick at each top point.
const wax = (d: string, fill: string, edge: string) => (
  <>
    <path d={d} stroke={edge} strokeWidth="4.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} stroke={fill} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} stroke={WHITE} strokeWidth="0.7" fill="none" strokeLinecap="round" strokeDasharray="1.4 2.2" opacity="0.8" />
  </>
);
const flame = (x: number, y: number, late: boolean) => (
  <>
    <path d={`M${x} ${y + 2.4} V${y}`} stroke={INK} strokeWidth="0.6" strokeLinecap="round" />
    <path
      className={`an-flame${late ? " an-flame-late" : ""}`}
      d={`M${x} ${y - 5.6} C${x + 1.8} ${y - 3.4} ${x + 2.4} ${y - 2} ${x + 2.4} ${y - 1} A2.4 2.4 0 0 1 ${x - 2.4} ${y - 1} C${x - 2.4} ${y - 2} ${x - 1.8} ${y - 3.4} ${x} ${y - 5.6} Z`}
      fill={HONEY}
    />
    <path
      d={`M${x} ${y - 3.2} C${x + 0.9} ${y - 2} ${x + 1.2} ${y - 1.4} ${x + 1.2} ${y - 0.9} A1.2 1.2 0 0 1 ${x - 1.2} ${y - 0.9} C${x - 1.2} ${y - 1.4} ${x - 0.9} ${y - 2} ${x} ${y - 3.2} Z`}
      fill={HONEY_LIGHT}
    />
  </>
);

// The figures, each 8 wide and 12 high, its top left at (x, 20). Each gives its line and the top of its wick.
const FIGURES: Record<string, (x: number) => { d: string; wick: [number, number] }> = {
  "1": (x) => ({ d: `M${x + 1.6} 23.4 L${x + 5} 20.6 V32`, wick: [x + 5, 18.4] }),
  "0": (x) => ({
    d: `M${x + 4} 20.6 C${x + 8.2} 20.6 ${x + 8.2} 32 ${x + 4} 32 C${x - 0.2} 32 ${x - 0.2} 20.6 ${x + 4} 20.6 Z`,
    wick: [x + 4, 18.4],
  }),
  "2": (x) => ({
    d: `M${x + 0.8} 23.6 C${x + 1.2} 20.2 ${x + 7.4} 19.8 ${x + 7.4} 23.8 C${x + 7.4} 27 ${x + 1.4} 29 ${x + 0.8} 32 H${x + 7.6}`,
    wick: [x + 4.2, 18.4],
  }),
  "5": (x) => ({
    d: `M${x + 7.2} 20.8 H${x + 1.8} L${x + 1.2} 26 C${x + 3.4} 24.4 ${x + 7.6} 25 ${x + 7.6} 28.4 C${x + 7.6} 32.4 ${x + 2.6} 33 ${x + 0.6} 30.8`,
    wick: [x + 4.6, 18.6],
  }),
  "4": (x) => ({ d: `M${x + 5.6} 32 V20.8 L${x + 0.6} 28.2 H${x + 7.8}`, wick: [x + 5.6, 18.6] }),
};
// One number, drawn in `fill` wax, its figures side by side about the cake's middle. It flips in and out of its turn
// about its foot (`className`); every number but forever starts unseen.
const number = (figures: string, fill: string, edge: string, className: string) => {
  const left = 32 - (figures.length * 8 + (figures.length - 1) * 2) / 2;
  const drawn = [...figures].map((figure, nth) => FIGURES[figure](left + nth * 10));
  return (
    <g className={`an-number ${className}`} opacity="0">
      {drawn.map(({ d }) => (
        <g key={d}>{wax(d, fill, edge)}</g>
      ))}
      {drawn.map(({ wick: [x, y] }, nth) => (
        <g key={x}>{flame(x, y, nth % 2 === 1)}</g>
      ))}
    </g>
  );
};

// Forever: an infinity sign of silver wax with a flame on each loop. It is the candle's still picture.
const forever = (
  <g className="an-number an-forever">
    {wax(
      "M32 26.6 C29.4 22.6 23.4 22.6 23.4 26.6 C23.4 30.6 29.4 30.6 32 26.6 C34.6 22.6 40.6 22.6 40.6 26.6 C40.6 30.6 34.6 30.6 32 26.6 Z",
      SILVER_LIGHT,
      SILVER_DEEP,
    )}
    <path d="M32 30 V32.6" stroke={SILVER_DEEP} strokeWidth="1.4" strokeLinecap="round" />
    {flame(27.2, 21.6, false)}
    {flame(36.8, 21.6, true)}
  </g>
);

export const cake = (
  <>
    {moves}
    {/* The cake stand: a silver plate on a stem, with a paper doily on it. */}
    <ellipse cx="32" cy="59.6" rx="11" ry="2.6" fill={SILVER} stroke={SILVER_DEEP} strokeWidth="0.9" />
    <path d="M29 59 L29.8 51.6 H34.2 L35 59 Z" fill={SILVER} stroke={SILVER_DEEP} strokeWidth="0.9" strokeLinejoin="round" />
    <path d="M30.6 52.4 L30.2 58" stroke={WHITE} strokeWidth="0.7" strokeLinecap="round" opacity="0.8" />
    <ellipse cx="32" cy="50.4" rx="27" ry="4.2" fill={SILVER} stroke={SILVER_DEEP} strokeWidth="0.9" />
    <ellipse cx="32" cy="49.8" rx="24.4" ry="3" fill={SILVER_LIGHT} />
    <path
      d="M8.4 49.6 Q9.6 52.4 12 51.6 Q13.6 53.6 16.4 52.6 Q18.6 54.2 21.4 53.2 Q24 54.6 26.8 53.6 Q29.4 54.8 32 53.8 Q34.6 54.8 37.2 53.6 Q40 54.6 42.6 53.2 Q45.4 54.2 47.6 52.6 Q50.4 53.6 52 51.6 Q54.4 52.4 55.6 49.6 Z"
      fill={WHITE}
      stroke={SILVER_DEEP}
      strokeWidth="0.5"
      strokeLinejoin="round"
    />
    {/* One round layer in sea-glass icing, with white icing on top that drips down, and a piped edge. */}
    <path d="M12 33 V48 C12 51.4 52 51.4 52 48 V33 Z" fill={SEA} stroke={SEA_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <path d="M12 44.6 C12 47.6 52 47.6 52 44.6" stroke={MULBERRY_LIGHT} strokeWidth="1.6" fill="none" />
    <path
      d="M12 33 C12 29 52 29 52 33 V35.4 C52 37.6 50 37.6 49.6 35.8 C49 39.6 46 39.6 45.6 36.6 C44.6 38.8 41 38.8 40.6 37.2 C39.4 41 35.6 41 35 37.6 C33.6 39.4 30.4 39.4 29.4 37.6 C28.6 40.8 24.6 40.8 23.6 37.2 C22.6 38.8 19.4 38.8 18.6 36.8 C18 39.4 14.8 39.4 14.4 36 C13.6 37.6 12 37.4 12 35.4 Z"
      fill={ICING}
      stroke={SEA_DEEP}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    {[14.6, 19.6, 24.6, 29.6, 34.6, 39.6, 44.6, 49.4].map((x) => (
      <circle key={x} cx={x} cy={48.8 + (Math.abs(32 - x) / 20) ** 2 * -1.4} r="1.5" fill={WHITE} stroke={SEA_DEEP} strokeWidth="0.45" />
    ))}
    {/* Two frosting roses on the top, and a leaf by each. */}
    <path d="M17.6 33.6 l-3 1.2 l2.6 1.4 Z M46.4 33.6 l3 1.2 l-2.6 1.4 Z" fill={SEA_DEEP} />
    <g>{rosette(19.6, 32.4, 3.2, MULBERRY, MULBERRY_DEEP, MULBERRY_LIGHT)}</g>
    <g>{rosette(44.4, 32.4, 3.2, MULBERRY, MULBERRY_DEEP, MULBERRY_LIGHT)}</g>
    {/* The candle: forever, then one, ten, twenty-five, forty, and fifty, then forever again. */}
    {forever}
    {number("1", MULBERRY_LIGHT, MULBERRY_DEEP, "an-one")}
    {number("10", MULBERRY_LIGHT, MULBERRY_DEEP, "an-ten")}
    {number("25", SILVER_LIGHT, SILVER_DEEP, "an-twenty-five")}
    {number("40", ROSE_LIGHT, ROSE_DEEP, "an-forty")}
    {number("50", HONEY_LIGHT, BEAK_DEEP, "an-fifty")}
    <g className="an-sparkle" opacity="0">
      {glint(18, 14, 3.4, HONEY)}
      {glint(46, 13, 3, SILVER)}
      {glint(32, 7.4, 2.4, HONEY_LIGHT)}
    </g>
  </>
);

// ---- The two old swans beside "Thank you" ----

// The right swan is the left one turned to face her: each x of a path is mirrored about the middle, x = 32. Paths use
// only absolute commands.
const mirrored = (d: string, side: 1 | -1) => {
  if (side === 1) return d;
  const parts = d.match(/[A-Za-z]|-?\d*\.?\d+/g) ?? [];
  let command = "";
  let nth = 0;
  return parts
    .map((part) => {
      if (/[A-Za-z]/.test(part)) {
        command = part;
        nth = 0;
        return part;
      }
      const value = Number(part);
      const at = nth++;
      const mirror = (n: number) => `${+(64 - n).toFixed(2)}`;
      if (command === "H") return mirror(value);
      if (command === "V") return part;
      if (command === "A") {
        const step = at % 7;
        if (step === 4) return value ? "0" : "1";
        return step === 5 ? mirror(value) : part;
      }
      return at % 2 === 0 ? mirror(value) : part;
    })
    .join(" ");
};

// A swan floating on the pond, facing the middle: the left one (`side` 1) faces right. Its neck rises from the front
// of its body, bows out, and curves over, so that the two necks make a heart between them and the beaks nearly meet.
const swanBody = (side: 1 | -1) => {
  const at = (d: string) => mirrored(d, side);
  return (
    <>
      <path
        className="an-swan-body"
        d={at(
          "M4.4 36.4 C3.4 36.8 3 38 3.4 39.2 C4.6 42.4 6.4 43.4 10.4 43.6 C15 40.2 25.6 39.8 30 42.6 C33.4 44.8 32.8 50.6 28 52.6 C21 55.4 9.4 54.6 6 49.6 C4.2 46.6 5.4 41.4 4.4 36.4 Z",
        )}
        fill={WHITE}
        stroke={SILVER_DEEP}
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <path
        d={at("M8.6 44 C13.6 40.4 22.6 40.6 26.8 44 C23.2 45.8 18.4 50.2 11.6 49.8 C9.4 48.6 8.2 46.2 8.6 44 Z")}
        fill={SILVER_LIGHT}
        stroke={SILVER_DEEP}
        strokeWidth="0.6"
        strokeLinejoin="round"
      />
      <path
        d={at("M12.4 45.6 C14.8 44.6 17.6 44.6 19.6 45.6 M13.4 47.8 C15.6 47 18 47 20 47.8")}
        stroke={SILVER_DEEP}
        strokeWidth="0.5"
        fill="none"
        strokeLinecap="round"
      />
    </>
  );
};
const NECK = "M27 43.4 C21 38 17.6 31.6 18.8 25.6 C20 20.4 24.8 18.6 27.4 21.4";
const swanNeck = (side: 1 | -1) => {
  const at = (d: string) => mirrored(d, side);
  return (
    <>
      <path className="an-neck" d={at(NECK)} stroke={SILVER_DEEP} strokeWidth="6.2" fill="none" strokeLinecap="round" />
      <path d={at(NECK)} stroke={WHITE} strokeWidth="4.6" fill="none" strokeLinecap="round" />
      <circle className="an-swan-head" cx={side === 1 ? 26 : 38} cy="21.6" r="3.6" fill={WHITE} />
      <path
        className="an-beak"
        d={at("M27.6 19.6 L29 20.2 L32.8 24 C33.2 24.8 32.4 25.4 31.6 25 L27.8 22.8 Z")}
        fill={BEAK}
        stroke={BEAK_DEEP}
        strokeWidth="0.55"
        strokeLinejoin="round"
      />
      <path d={at("M27.4 19.4 C28.4 19.2 29.2 19.8 29 20.8 L27.8 22.6 C26.8 22.2 26.6 20.4 27.4 19.4 Z")} fill={INK} />
      {eye(side === 1 ? 25.6 : 38.4, 20.6, 0.95)}
      {lens(side === 1 ? 25.8 : 38.2, 20.7, 2.1, side === 1 ? 22.4 : 41.6, 20)}
    </>
  );
};

// The pond, its top at y, with ripples about each swan and lily pads.
const pond = (y: number) => (
  <>
    <path
      d={`M0 ${y} Q4 ${y - 1.6} 8 ${y} T16 ${y} T24 ${y} T32 ${y} T40 ${y} T48 ${y} T56 ${y} T64 ${y} V64 H0 Z`}
      fill={SEA}
      stroke={SEA_DEEP}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path d={`M8 ${y + 4.6} h6 M28 ${y + 6} h7 M50 ${y + 4.6} h6`} stroke={SEA_LIGHT} strokeWidth="0.9" strokeLinecap="round" />
    <path d={`M1 ${y + 9} C3 ${y + 7.4} 7 ${y + 7.4} 9 ${y + 9} L5 ${y + 9.6} Z`} fill={SEA_DEEP} opacity="0.8" />
    <path d={`M55 ${y + 9.4} C57 ${y + 7.8} 61 ${y + 7.8} 63 ${y + 9.4} L59 ${y + 10} Z`} fill={SEA_DEEP} opacity="0.8" />
  </>
);

// Her pearls and the flower behind her head; his cap and brow.
const herTrim = (
  <>
    {[
      [20.4, 36.4],
      [21.8, 38.2],
      [23.6, 39.6],
      [25.6, 40.4],
    ].map(([x, y]) => (
      <circle key={x} cx={x} cy={y} r="0.8" fill={WHITE} stroke={SILVER_DEEP} strokeWidth="0.35" />
    ))}
    {[0, 72, 144, 216, 288].map((turn) => (
      <circle
        key={turn}
        cx={+(21.8 + 1.4 * Math.cos((turn * Math.PI) / 180)).toFixed(2)}
        cy={+(18.6 + 1.4 * Math.sin((turn * Math.PI) / 180)).toFixed(2)}
        r="1.1"
        fill={ROSE}
        stroke={ROSE_DEEP}
        strokeWidth="0.35"
      />
    ))}
    <circle cx="21.8" cy="18.6" r="0.7" fill={HONEY} />
  </>
);
const hisTrim = (
  <>
    <path
      d="M35.6 18.2 C36 15.2 38.6 14 41.4 14.2 C44 14.4 45.4 16 45.6 18.4 L44.8 19.2 H36.6 L33 19.6 C32.6 19 33.6 18.4 35.6 18.2 Z"
      fill={TWEED}
      stroke={TWEED_DEEP}
      strokeWidth="0.7"
      strokeLinejoin="round"
    />
    <path d="M37 16.6 L44 16 M36.6 18 L44.6 17.6" stroke={TWEED_DEEP} strokeWidth="0.35" strokeDasharray="0.8 0.6" />
    <path d="M36.4 19.4 C37.6 18.8 39.4 18.9 40.6 19.8" stroke={WHITE} strokeWidth="1.2" fill="none" strokeLinecap="round" />
  </>
);

// `moving`: on the page the swans bob out of step, the heart rises, and the ripples spread. The link picture and the
// email's picture draw them still, so that only the email's own moves change its frames.
const swans = (moving: boolean) => (
  <>
    {moving && moves}
    <g className="an-heart">
      <g className={moving ? "an-rise" : undefined}>
        <path d={heartPath(32, 33.6, 5)} fill={ROSE} stroke={ROSE_DEEP} strokeWidth="0.9" strokeLinejoin="round" />
        <path d="M28.4 32.2 Q29 30.2 30.8 30" stroke={WHITE} strokeWidth="0.9" fill="none" strokeLinecap="round" />
      </g>
    </g>
    <g className={moving ? "an-float" : undefined}>
      {swanBody(1)}
      <g className="an-nod">
        {swanNeck(1)}
        {herTrim}
      </g>
    </g>
    <g className={moving ? "an-float an-float-late" : undefined}>
      {swanBody(-1)}
      {swanNeck(-1)}
      {hisTrim}
    </g>
    {pond(50)}
    {moving && (
      <>
        <ellipse className="an-ripple" cx="17" cy="53.6" rx="12" ry="1.6" fill="none" stroke={SEA_LIGHT} strokeWidth="0.8" opacity="0" />
        <ellipse
          className="an-ripple an-ripple-late"
          cx="47"
          cy="53.6"
          rx="12"
          ry="1.6"
          fill="none"
          stroke={SEA_LIGHT}
          strokeWidth="0.8"
          opacity="0"
        />
      </>
    )}
  </>
);

// The two swans, with a heart between their necks (`an-heart`, which the email moves): beside Thank you, and still
// for the link and the email.
export const thankYouSwans = swans(true);
export const pictureSwans = swans(false);

// A line of words stitched on the hoop, `length` wide about its middle.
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

// After a reply: the swans hold up an embroidery hoop between them, its rim in their beaks, with the words stitched
// on its linen. The swans are drawn smaller below it, and keep still so that the hoop stays in their beaks.
const hoop = (lines: ReactNode) => (
  <>
    {moves}
    <ellipse className="an-hoop" cx="32" cy="17" rx="27" ry="15" fill={LINEN} stroke={WOOD_DEEP} strokeWidth="3.2" />
    <ellipse cx="32" cy="17" rx="27" ry="15" fill="none" stroke={WOOD} strokeWidth="1.8" />
    <rect x="29.6" y="0.4" width="4.8" height="2.6" rx="0.8" fill={SILVER} stroke={SILVER_DEEP} strokeWidth="0.6" />
    <path d={heartPath(10.6, 17.4, 1.8)} fill={ROSE} />
    <path d={heartPath(53.4, 17.4, 1.8)} fill={ROSE} />
    {lines}
    <g transform="translate(6.4 12.6) scale(0.8)">
      {swanBody(1)}
      {swanNeck(1)}
      {herTrim}
    </g>
    <g transform="translate(6.4 12.6) scale(0.8)">
      {swanBody(-1)}
      {swanNeck(-1)}
      {hisTrim}
    </g>
    {pond(57)}
  </>
);
export const seeYouThere = hoop(
  <>
    {words("SEE YOU", 14.4, 7.6, 30, INK)}
    {words("THERE!", 23.2, 7.8, 28, MULBERRY_DEEP)}
  </>,
);
export const missYou = hoop(
  <>
    {words("WE'LL", 14.4, 7.6, 22, INK)}
    {words("MISS YOU", 23.2, 7.8, 36, MULBERRY_DEEP)}
  </>,
);

// ---- What falls ----

export const mulberryHeart = (
  <>
    {moves}
    <g className="an-throb">{stitchedHeart(32, 31, 22, MULBERRY, MULBERRY_DEEP, MULBERRY_LIGHT)}</g>
  </>
);

export const roseHeart = (
  <>
    {moves}
    <g className="an-throb">{stitchedHeart(32, 31, 21, ROSE, ROSE_DEEP, ROSE_LIGHT)}</g>
  </>
);

// A heart of sea glass: frosted, worn smooth, with a light in it.
export const seaGlassHeart = (
  <>
    {moves}
    <path d={heartPath(32, 31, 22)} fill={SEA} fillOpacity="0.85" stroke={SEA_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <path d={heartPath(30, 28, 12)} fill={SEA_LIGHT} opacity="0.55" />
    <path d="M14 22 Q16 14 23 13" stroke={WHITE} strokeWidth="2.6" fill="none" strokeLinecap="round" opacity="0.85" />
    <g className="an-glint">{glint(44, 20, 5, WHITE)}</g>
  </>
);

export const silverHeart = (
  <>
    <path d={heartPath(32, 31, 20)} fill={SILVER} stroke={SILVER_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <path d={heartPath(32, 31, 14)} fill="none" stroke={SILVER_LIGHT} strokeWidth="1.6" />
    {glint(46, 16, 4.4, WHITE)}
  </>
);

export const petals = (
  <>
    {petal(30, 40, 22, -30)}
    {petal(36, 44, 18, 60, ROSE_LIGHT, ROSE_DEEP)}
    {petal(22, 34, 14, -100, MULBERRY_LIGHT, MULBERRY)}
  </>
);

// One rose in bloom, seen from the side, on its stem with two leaves.
export const rose = (
  <>
    <path d="M32 40 C31 48 33 54 32 61" stroke={SEA_DEEP} strokeWidth="2.2" fill="none" strokeLinecap="round" />
    <path d="M32 50 C26 46 18 47 13 52 C19 55 26 55 32 50 Z" fill={SEA} stroke={SEA_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M32.4 55 C38 51 46 52 51 57 C45 60 38 60 32.4 55 Z" fill={SEA} stroke={SEA_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M17 51.6 Q23 50.6 29 50.4 M35 55.2 Q41 55.2 47 56.6" stroke={SEA_DEEP} strokeWidth="0.7" fill="none" />
    <path
      d="M14.4 22 C12 10 24 4 32 9 C40 4 52 10 49.6 22 C46 18 18 18 14.4 22 Z"
      fill={ROSE}
      stroke={ROSE_DEEP}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M22 18 C22 9 42 9 42 18 C42 25 22 25 22 18 Z" fill={ROSE} stroke={ROSE_DEEP} strokeWidth="1.2" />
    <path
      d="M27 16 C27 12 37 12 37 17 C37 20 30 20.4 30 17.4 C30 15.6 33.6 15.6 33.4 17.2"
      stroke={ROSE_DEEP}
      strokeWidth="1.1"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M13 20 C12 32 20 42 32 42 C27 35 23 27 13 20 Z" fill={ROSE} stroke={ROSE_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M51 20 C52 32 44 42 32 42 C37 35 41 27 51 20 Z" fill={ROSE} stroke={ROSE_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path
      d="M20 30 C23 38 41 38 44 30 C38 33 26 33 20 30 Z"
      fill={ROSE_LIGHT}
      stroke={ROSE_DEEP}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path d="M26 41 L32 45 L38 41 L32 42.6 Z" fill={SEA_DEEP} />
    <path d="M17 24 Q18 30 22 34" stroke={ROSE_LIGHT} strokeWidth="1.4" fill="none" strokeLinecap="round" />
  </>
);

// Her spectacles and his, folded, one pair across the other.
export const spectacles = (
  <>
    <g transform="rotate(-14 32 32)">
      <circle cx="21" cy="26" r="9" fill={WHITE} fillOpacity="0.3" stroke={SILVER_DEEP} strokeWidth="2" />
      <circle cx="43" cy="26" r="9" fill={WHITE} fillOpacity="0.3" stroke={SILVER_DEEP} strokeWidth="2" />
      <path d="M30 25 Q32 22.4 34 25" stroke={SILVER_DEEP} strokeWidth="2" fill="none" />
      <path d="M12 25 L5 29 M52 25 L59 29" stroke={SILVER_DEEP} strokeWidth="1.8" strokeLinecap="round" />
    </g>
    <g transform="rotate(10 32 32)">
      <path
        d="M12 38 C12 33 18 32 23 33 C28 34 29 37 28 41 C27 45 24 47 20 47 C15 47 12 43 12 38 Z"
        fill={WHITE}
        fillOpacity="0.3"
        stroke={MULBERRY}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M52 38 C52 33 46 32 41 33 C36 34 35 37 36 41 C37 45 40 47 44 47 C49 47 52 43 52 38 Z"
        fill={WHITE}
        fillOpacity="0.3"
        stroke={MULBERRY}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M28 37 Q32 34.6 36 37" stroke={MULBERRY} strokeWidth="2" fill="none" />
      <path d="M12 36 L9.6 33 M52 36 L54.4 33" stroke={MULBERRY} strokeWidth="2.2" strokeLinecap="round" />
    </g>
    {glint(19, 22, 2.6, WHITE)}
  </>
);

// His slippers and hers, side by side, seen from above: his checked, hers with a pom-pom.
const slipper = (x: number, tilt: number, fill: string, edge: string, top: string) => (
  <g transform={`rotate(${tilt} ${x} 34)`}>
    <path
      d={`M${x - 9} 50 C${x - 11} 40 ${x - 10} 22 ${x - 6} 14 C${x - 3} 8 ${x + 3} 8 ${x + 6} 14 C${x + 10} 22 ${x + 11} 40 ${x + 9} 50 C${x + 7} 58 ${x - 7} 58 ${x - 9} 50 Z`}
      fill={fill}
      stroke={edge}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d={`M${x - 6} 48 C${x - 7} 42 ${x - 5} 38 ${x} 38 C${x + 5} 38 ${x + 7} 42 ${x + 6} 48 C${x + 5} 54 ${x - 5} 54 ${x - 6} 48 Z`}
      fill={LINEN}
      stroke={edge}
      strokeWidth="0.8"
    />
    <path
      d={`M${x - 9.6} 34 C${x - 9.6} 22 ${x - 6} 12 ${x} 12 C${x + 6} 12 ${x + 9.6} 22 ${x + 9.6} 34 C${x + 4} 36.6 ${x - 4} 36.6 ${x - 9.6} 34 Z`}
      fill={top}
      stroke={edge}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  </g>
);
export const slippers = (
  <>
    {slipper(20, -10, SEA, SEA_DEEP, SEA)}
    <g transform="rotate(-10 20 34)">
      <path d="M11.6 22 H28.4 M10.6 28 H29.4 M14 13.6 V35.4 M20 12 V36 M26 13.6 V35.4" stroke={SEA_DEEP} strokeWidth="0.8" opacity="0.7" />
    </g>
    {slipper(44, 10, MULBERRY_LIGHT, MULBERRY, MULBERRY)}
    <circle cx="45.2" cy="27" r="5" fill={MULBERRY_LIGHT} stroke={MULBERRY} strokeWidth="1" />
    <path
      d="M42.6 25.4 l1.2 1.2 M45.2 24.4 v1.6 M47.8 25.4 l-1.2 1.2 M43.2 29 l1.2 -1 M47.2 29 l-1.2 -1"
      stroke={MULBERRY}
      strokeWidth="0.7"
      strokeLinecap="round"
    />
  </>
);

// A ball of mulberry yarn on two needles, with a little knitted heart on them.
export const knitting = (
  <>
    <path d="M10 54 L46 12 M20 58 L52 18" stroke={SILVER_DEEP} strokeWidth="2" strokeLinecap="round" />
    <circle cx="46" cy="12" r="2.4" fill={HONEY} stroke={BEAK_DEEP} strokeWidth="0.8" />
    <circle cx="52" cy="18" r="2.4" fill={HONEY} stroke={BEAK_DEEP} strokeWidth="0.8" />
    <circle cx="24" cy="40" r="16" fill={MULBERRY} stroke={MULBERRY_DEEP} strokeWidth="1.4" />
    <path
      d="M10 36 C16 30 30 28 38 34 M9.6 42 C18 36 32 36 39.6 42 M14 52 C20 44 30 42 36 48 M18 26 C24 32 26 44 22 55"
      stroke={MULBERRY_LIGHT}
      strokeWidth="1.1"
      fill="none"
      opacity="0.8"
    />
    <path d="M38 36 C44 38 46 44 50 46" stroke={MULBERRY} strokeWidth="1.4" fill="none" />
    <path d={heartPath(48, 40, 8)} fill={SEA} stroke={SEA_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <path
      d="M42 38.4 l1.6 1.6 l1.6 -1.6 l1.6 1.6 l1.6 -1.6 l1.6 1.6 l1.6 -1.6 M44 42.4 l1.6 1.6 l1.6 -1.6 l1.6 1.6 l1.6 -1.6"
      stroke={SEA_DEEP}
      strokeWidth="0.6"
      fill="none"
    />
  </>
);

// An old portrait in an oval silver frame: the two of them, young, side by side, with a bow on top.
export const portrait = (
  <>
    <ellipse cx="32" cy="35" rx="19" ry="24" fill={SILVER} stroke={SILVER_DEEP} strokeWidth="1.4" />
    <ellipse cx="32" cy="35" rx="14.6" ry="19.4" fill={LINEN} stroke={SILVER_DEEP} strokeWidth="0.9" />
    <path d="M18.6 41 C22 38 42 38 45.4 41 C45 46 40 53 32 54.4 C24 53 19 46 18.6 41 Z" fill={SEA_LIGHT} />
    <ellipse cx="25.6" cy="38" rx="6" ry="9.4" fill={FEATHER} />
    <ellipse cx="27" cy="40" rx="3.4" ry="6.6" fill={WHITE} />
    <path d="M30.4 33 L33.6 34.2 L30.4 35.4 Z" fill={BEAK} />
    <circle cx="28" cy="32.4" r="0.9" fill={WHITE} />
    <ellipse cx="38.4" cy="37" rx="6.4" ry="10.4" fill={FEATHER} />
    <ellipse cx="37" cy="39" rx="3.6" ry="7.4" fill={WHITE} />
    <path d="M33.6 31.6 L30.4 32.8 L33.6 34 Z" fill={BEAK} />
    <circle cx="36" cy="31" r="0.9" fill={WHITE} />
    <path d={heartPath(32, 23, 2.6)} fill={ROSE} />
    <path
      d="M32 11 C26 5 20 8 23 12 C25 14 30 13 32 11 C34 13 39 14 41 12 C44 8 38 5 32 11 Z"
      fill={MULBERRY}
      stroke={MULBERRY_DEEP}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <circle cx="32" cy="11" r="2" fill={MULBERRY_DEEP} />
  </>
);

// A silver heart locket on its chain, with a swirl on its face.
export const locket = (
  <>
    <path d="M10 6 C14 20 24 22 32 22 C40 22 50 20 54 6" stroke={SILVER_DEEP} strokeWidth="1.4" strokeDasharray="1.6 1" fill="none" />
    <circle cx="32" cy="22.6" r="2.4" fill="none" stroke={SILVER_DEEP} strokeWidth="1.2" />
    <path d={heartPath(32, 39, 17)} fill={SILVER} stroke={SILVER_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <path
      d="M26 36 C26 31 33 31 33 36 C33 40 28 40 28 37 C28 35 31 35 31 37"
      stroke={SILVER_DEEP}
      strokeWidth="1.1"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M34 42 C38 42 40 39 40 36" stroke={SILVER_DEEP} strokeWidth="1.1" fill="none" strokeLinecap="round" />
    {glint(44, 31, 3.6, WHITE)}
  </>
);

// Two old seahorses float down face to face, their tails curled round each other. She wears her spectacles. Each
// fin flutters about its edge on the back: the left one's right edge, the right one's left edge.
const seahorse = (side: 1 | -1, fill: string, edge: string, light: string) => {
  const at = (d: string) => mirrored(d, side);
  return (
    <>
      <path
        className={side === 1 ? "an-fin" : "an-fin an-fin-right"}
        d={at("M17.6 24.4 C13 23.4 10.6 27 11.6 30.6 C12.4 33.4 15.6 34 17.8 32.4 Z")}
        fill={light}
        stroke={edge}
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
      <g className="an-tail">
        {limb(at("M22.6 36 C26.6 41 23.6 47 23.6 50.4 C23.6 55.6 30.4 58 35 54.4 C37.4 52.4 35.6 49.2 33.4 50.4"), 3.4, fill, edge)}
      </g>
      <path
        className="an-seahorse-body"
        d={at("M23 15.4 C16.6 19.6 15.4 28 18.2 33.4 C20 37 24.4 38.4 26.6 36 C29 33.4 28 28.6 26 25.6 C24.6 23.4 25.8 20.6 27 19 Z")}
        fill={fill}
        stroke={edge}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path
        d={at("M19.6 26 C21.6 25.4 23.6 25.6 24.8 26.6 M19.4 30 C21.4 29.4 23.6 29.6 25.6 30.8 M20.6 34 C22 33.6 23.6 33.8 24.8 34.6")}
        stroke={light}
        strokeWidth="1"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d={at("M25.4 14.4 L31.6 14.4 C33 14.4 33 17 31.6 17 L26 17.6 Z")}
        fill={fill}
        stroke={edge}
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <circle cx={side === 1 ? 22.6 : 41.4} cy="15.4" r="5" fill={fill} stroke={edge} strokeWidth="1" />
      <path
        d={at("M20 10.8 L20.6 7.6 L22.4 10 L23.6 7.2 L24.6 10.6")}
        fill={light}
        stroke={edge}
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
      {eye(side === 1 ? 24 : 40, 14.4, 1.3)}
    </>
  );
};
export const seahorses = (
  <>
    {moves}
    {seahorse(-1, SEA, SEA_DEEP, SEA_LIGHT)}
    {seahorse(1, ROSE, ROSE_DEEP, ROSE_LIGHT)}
    {lens(24.2, 14.6, 2.6, 19.6, 13.6)}
    <path d={heartPath(32, 8, 3.6)} fill={MULBERRY} stroke={MULBERRY_DEEP} strokeWidth="0.7" strokeLinejoin="round" />
  </>
);

// He and his cap and his spectacles, by himself, for the maker's line.
export const littleGrandpa = (
  <>
    <path
      d="M32 10 C46 10 52 24 52 38 C52 52 46 60 32 60 C18 60 12 52 12 38 C12 24 18 10 32 10 Z"
      fill={FEATHER}
      stroke={FEATHER_DEEP}
      strokeWidth="1.2"
    />
    <path d="M32 22 C42 22 46 32 46 42 C46 52 40 58 32 58 C24 58 18 52 18 42 C18 32 22 22 32 22 Z" fill={WHITE} />
    <path
      d="M14 16 C14 8 22 4 32 4 C42 4 50 8 50 16 L56 18 C57 19 56 20.4 54.6 20.4 H14 C12.6 20.4 12.4 18.6 14 16 Z"
      fill={TWEED}
      stroke={TWEED_DEEP}
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
    <path d="M18 12 H44 M17 16 H48" stroke={TWEED_DEEP} strokeWidth="0.6" strokeDasharray="1.2 1" />
    <circle cx="24.4" cy="29" r="5.2" fill={WHITE} fillOpacity="0.3" stroke={SILVER_DEEP} strokeWidth="1.2" />
    <circle cx="39.6" cy="29" r="5.2" fill={WHITE} fillOpacity="0.3" stroke={SILVER_DEEP} strokeWidth="1.2" />
    <path d="M29.6 28.4 Q32 27 34.4 28.4" stroke={SILVER_DEEP} strokeWidth="1.2" fill="none" />
    <circle cx="24.4" cy="29.4" r="2" fill={INK} />
    <circle cx="39.6" cy="29.4" r="2" fill={INK} />
    <circle cx="25.2" cy="28.6" r="0.8" fill={WHITE} />
    <circle cx="40.4" cy="28.6" r="0.8" fill={WHITE} />
    <path
      d="M19 23 C21.4 21.4 26 21.4 28.4 23 M35.6 23 C38 21.4 42.6 21.4 45 23"
      stroke={WHITE}
      strokeWidth="2"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M28.4 35 L35.6 35 L32 40 Z" fill={BEAK} stroke={BEAK_DEEP} strokeWidth="0.8" strokeLinejoin="round" />
    <path d="M32 46 L26.6 43 V49 Z M32 46 L37.4 43 V49 Z" fill={MULBERRY} stroke={MULBERRY_DEEP} strokeWidth="0.8" strokeLinejoin="round" />
    <circle cx="32" cy="46" r="1.4" fill={MULBERRY_DEEP} />
    <ellipse cx="19" cy="37" rx="2.4" ry="1.4" fill={CHEEK} />
    <ellipse cx="45" cy="37" rx="2.4" ry="1.4" fill={CHEEK} />
  </>
);

// A slice of the cake, with the forever candle in it, for the maker's line.
export const littleCake = (
  <>
    <path d="M8 34 L36 24 L56 32 V52 L8 58 Z" fill={SEA} stroke={SEA_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M8 46 L56 42 V46 L8 50 Z" fill={MULBERRY_LIGHT} />
    <path
      d="M8 34 L36 24 L56 32 C56 37 52 37 51 34 C49 39 44 39 43 35 C40 40 34 40 32 36 C29 41 22 41 20 37 C17 41 11 41 8 37 Z"
      fill={ICING}
      stroke={SEA_DEEP}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    {rosette(46, 30.4, 3.6, MULBERRY, MULBERRY_DEEP, MULBERRY_LIGHT)}
    <g transform="translate(-2 3)">
      {wax(
        "M32 26.6 C29.4 22.6 23.4 22.6 23.4 26.6 C23.4 30.6 29.4 30.6 32 26.6 C34.6 22.6 40.6 22.6 40.6 26.6 C40.6 30.6 34.6 30.6 32 26.6 Z",
        SILVER_LIGHT,
        SILVER_DEEP,
      )}
      {flame(27.2, 21.6, false)}
      {flame(36.8, 21.6, true)}
    </g>
  </>
);

// ---- The eight small ones: little hearts, petals, and glints ----

const smallHeart = (key: string, fill: string, tilt: number) => (
  <path key={key} d={heartPath(32, 30, 22)} fill={fill} transform={`rotate(${tilt} 32 32)`} />
);
export const small: ReactNode[] = [
  smallHeart("a", MULBERRY, -12),
  <g key="b">{petal(30, 56, 44, 20)}</g>,
  smallHeart("c", SEA, 14),
  <g key="d">{glint(32, 32, 28, SILVER)}</g>,
  smallHeart("e", ROSE, -6),
  <g key="f">{petal(34, 56, 44, -22, MULBERRY_LIGHT, MULBERRY)}</g>,
  <g key="g">{glint(32, 32, 28, HONEY)}</g>,
  smallHeart("h", SILVER, 10),
];
