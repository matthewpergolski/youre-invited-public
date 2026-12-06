import type { ReactNode } from "react";
import { eye, eyes, glint, heartPath } from "../../drawing";

// Two lovebirds carry a heart on ribbons. Hearts, petals, candy hearts, and little notes fall, a hedgehog sends hugs,
// and the heart-shaped box of chocolates in the corner tips its lid now and then: a chocolate hops up, and a heart
// floats out.

const RED = "#e0284f";
const RED_DEEP = "#a8183a";
const RED_DARK = "#7d1029";
const PINK = "#ff9fb4";
const PINK_DEEP = "#e2738d";
const BLUSH = "#ffd3dc";
const BLUSH_DEEP = "#f0a6b6";
const CREAM = "#fff8f0";
const CREAM_EDGE = "#d9b9a8";
const CHOC = "#6b3a2a";
const CHOC_DEEP = "#43221a";
const CHOC_LIGHT = "#a1634a";
const GOLD = "#e8c070";
const GOLD_DEEP = "#b08a3e";
const GOLD_LIGHT = "#f8e5b5";
const GREEN = "#7ccf6f";
const GREEN_DEEP = "#3f9348";
const LEAF = "#5fae63";
const PEACH = "#ffb48e";
const PEACH_DEEP = "#f0846a";
const BLUE = "#86cdee";
const BLUE_DEEP = "#3f8fb8";
const BEAK_PALE = "#f6dfb4";
const BEAK_CORAL = "#ff8a6a";
const BEAR = "#c08355";
const BEAR_DEEP = "#8a5434";
const BEAR_LIGHT = "#f3d6b4";
const SPINES = "#94684c";
const SPINES_DEEP = "#5e3e2c";
const MINT = "#bfeedd";
const LEMON = "#fff1a8";
const INK = "#2f1a22";
const WHITE = "#ffffff";

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, and each loop ends as it starts. The box's
// moves share one turn of 12 s: past half of it, its lid tips open on its right end, a chocolate hops up and lands
// back in its cup, a heart floats out, and the lid comes down again.
const moves = (
  <style>{`@media (prefers-reduced-motion: no-preference) {
.val-wing { transform-box: view-box; transform-origin: 0px -5px; animation: val-flap 0.55s ease-in-out infinite }
.val-wing-late { animation-delay: -0.22s }
.val-glow { transform-box: fill-box; transform-origin: 50% 50%; animation: val-glow 1.2s ease-out infinite }
.val-trail { transform-box: fill-box; transform-origin: 50% 50%; animation: val-trail 1.8s ease-out infinite }
.val-trail-2 { animation-delay: -0.6s }
.val-trail-3 { animation-delay: -1.2s }
.val-lid { transform-box: view-box; transform-origin: 55.76px 33.94px; animation: val-lid 12s ease-in-out infinite }
.val-hop { animation: val-hop 12s ease-in-out infinite }
.val-shine { animation: val-shine 12s ease-out infinite }
.val-rise { transform-box: view-box; transform-origin: 13px 36px; animation: val-rise 12s ease-out infinite }
.val-sparkle { transform-box: fill-box; transform-origin: 50% 50%; animation: val-sparkle 1.6s ease-in-out infinite }
}
@keyframes val-flap { 0%, 100% { transform: none } 50% { transform: scaleY(-0.5) } }
@keyframes val-glow { 0%, 100% { opacity: 0; transform: scale(0.94) } 25% { opacity: 0.85; transform: scale(1) } 90% { opacity: 0; transform: scale(1.2) } }
@keyframes val-trail { 0%, 100% { opacity: 0; transform: none } 15% { opacity: 1; transform: none } 90% { opacity: 0; transform: translate(-14px, -9px) scale(0.6) } }
@keyframes val-lid { 0%, 48% { transform: none } 53% { transform: rotate(29deg) } 56% { transform: rotate(24deg) } 58%, 66% { transform: rotate(26deg) } 71% { transform: none } 73% { transform: rotate(3deg) } 75%, 100% { transform: none } }
@keyframes val-hop { 0%, 54% { transform: none } 58.5%, 59.5% { transform: translateY(-9px) } 63.5% { transform: none } 65% { transform: translateY(-2.5px) } 66.5%, 100% { transform: none } }
@keyframes val-shine { 0%, 53% { opacity: 0 } 57% { opacity: 1 } 67%, 100% { opacity: 0 } }
@keyframes val-rise { 0%, 57%, 100% { opacity: 0; transform: scale(0.4) } 61% { opacity: 1; transform: translate(-1px, -4px) scale(1) } 71% { opacity: 1; transform: translate(-3px, -14px) scale(1) } 77% { opacity: 0; transform: translate(-4px, -18px) scale(1.1) } 78% { opacity: 0; transform: scale(0.4) } }
@keyframes val-sparkle { 0%, 100% { transform: scale(0.7); opacity: 0.6 } 50% { transform: scale(1.15); opacity: 1 } }`}</style>
);

const heart = (x: number, y: number, r: number, fill: string, edge: string, width = 1.6) => (
  <path d={heartPath(x, y, r)} fill={fill} stroke={edge} strokeWidth={width} strokeLinejoin="round" />
);
// The light on a heart's left lobe.
const shine = (x: number, y: number, r: number, width = 2.4) => (
  <path
    d={`M${x - r * 0.78} ${y - r * 0.12} C${x - r * 0.8} ${y - r * 0.5} ${x - r * 0.55} ${y - r * 0.72} ${x - r * 0.28} ${y - r * 0.66}`}
    stroke={WHITE}
    strokeWidth={width}
    fill="none"
    strokeLinecap="round"
    opacity="0.75"
  />
);

// ---- What falls ----

export const redHeart = (
  <>
    {heart(32, 34, 26, RED, RED_DEEP, 1.8)}
    {shine(32, 34, 26, 3)}
  </>
);

// A felt heart, stitched round its edge.
export const feltHeart = (
  <>
    {heart(32, 34, 26, PINK, PINK_DEEP, 1.8)}
    <path d={heartPath(32, 34.6, 21)} fill="none" stroke={WHITE} strokeWidth="1.6" strokeDasharray="3 2.4" strokeLinecap="round" />
  </>
);

// A rose petal, cupped, with its curled rim.
const petal = (fill: string, edge: string, tilt: number) => (
  <g transform={`rotate(${tilt} 32 32) translate(32 32) scale(0.86 1) translate(-32 -32)`}>
    <path
      d="M32 60 C27 56 15 45 13 31 C11 19 20 9 32 9 C44 9 53 18 51 30 C49 44 38 55 32 60 Z"
      fill={fill}
      stroke={edge}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path d="M14 24 C18 12 44 9 51 22 C44 16 22 15 14 24 Z" fill={WHITE} opacity="0.45" />
    <path d="M32 58 C29 50 28 40 30 30" stroke={edge} strokeWidth="1.1" fill="none" strokeLinecap="round" opacity="0.55" />
    <path d="M29 58 C31 53 34 53 35 57 C34 59 31 60 29 58 Z" fill={edge} opacity="0.6" />
  </g>
);
export const petalRed = petal(RED, RED_DEEP, -20);
export const petalPink = petal(PINK, PINK_DEEP, 28);
export const petalBlush = petal(BLUSH, BLUSH_DEEP, 8);

// A candy heart with two or three letters pressed into it.
const candyHeart = (fill: string, edge: string, says: string, tilt: number) => (
  <g transform={`rotate(${tilt} 32 32)`}>
    {heart(32, 34, 26, fill, edge, 1.8)}
    <path d={heartPath(32, 34.6, 22)} fill="none" stroke={WHITE} strokeWidth="1.4" opacity="0.6" />
    <text
      x="32"
      y="38.5"
      textAnchor="middle"
      fill={RED_DEEP}
      fontFamily="system-ui, sans-serif"
      fontSize={says.length > 2 ? 14 : 16}
      fontWeight="900"
      letterSpacing="0.5"
    >
      {says}
    </text>
  </g>
);
export const candyHug = candyHeart(MINT, "#7cc3a9", "HUG", -12);
export const candyXo = candyHeart(LEMON, "#d8c35e", "XO", 10);

// A heart lollipop, its swirl, and a bow on its stick.
export const lollipop = (
  <>
    <rect x="30.4" y="34" width="3.2" height="28" rx="1.6" fill={WHITE} stroke={CREAM_EDGE} strokeWidth="1" />
    {heart(32, 24, 19, RED, RED_DEEP, 1.6)}
    <path d={heartPath(32, 24.8, 13)} fill="none" stroke={PINK} strokeWidth="2.6" />
    <path d={heartPath(32, 25.4, 7)} fill="none" stroke={BLUSH} strokeWidth="2.4" />
    {shine(32, 24, 19, 2.2)}
    <path
      d="M32 44 C27 38 21 40 23 45 C25 49 30 46 32 44 Z M32 44 C37 38 43 40 41 45 C39 49 34 46 32 44 Z"
      fill={PINK}
      stroke={PINK_DEEP}
      strokeWidth="1"
    />
    <circle cx="32" cy="44" r="1.8" fill={PINK_DEEP} />
  </>
);

// A paper heart on a lace doily.
const SCALLOPS = 16;
export const doily = (
  <>
    <path
      d={`${Array.from({ length: SCALLOPS }, (_, nth) => {
        const from = (nth * 2 * Math.PI) / SCALLOPS;
        const to = ((nth + 1) * 2 * Math.PI) / SCALLOPS;
        const mid = (from + to) / 2;
        const [x1, y1] = [32 + 25 * Math.cos(from), 32 + 25 * Math.sin(from)];
        const [cx, cy] = [32 + 31 * Math.cos(mid), 32 + 31 * Math.sin(mid)];
        const [x2, y2] = [32 + 25 * Math.cos(to), 32 + 25 * Math.sin(to)];
        return `${nth ? "" : `M${x1.toFixed(2)} ${y1.toFixed(2)} `}Q${cx.toFixed(2)} ${cy.toFixed(2)} ${x2.toFixed(2)} ${y2.toFixed(2)}`;
      }).join(" ")} Z`}
      fill={WHITE}
      stroke={CREAM_EDGE}
      strokeWidth="1.2"
    />
    {Array.from({ length: SCALLOPS }, (_, nth) => {
      const at = ((nth + 0.5) * 2 * Math.PI) / SCALLOPS;
      return <circle key={at} cx={(32 + 24.5 * Math.cos(at)).toFixed(2)} cy={(32 + 24.5 * Math.sin(at)).toFixed(2)} r="1.5" fill={BLUSH} />;
    })}
    <circle cx="32" cy="32" r="20" fill="none" stroke={CREAM_EDGE} strokeWidth="0.8" strokeDasharray="1.4 1.8" />
    {heart(32, 33, 14, RED, RED_DEEP, 1.4)}
    {shine(32, 33, 14, 1.8)}
  </>
);

// A heart with an arrow through it: the arrow goes in behind the heart and comes out in front.
export const arrowHeart = (
  <>
    <path d="M7 51 L57 15" stroke={GOLD_DEEP} strokeWidth="2.6" strokeLinecap="round" />
    <path d="M7 51 L3 50 L5 55 Z M10 49 L6 47 L8 52 Z M13 47 L9 45 L11 50 Z" fill={PINK} stroke={PINK_DEEP} strokeWidth="0.8" />
    {heart(32, 35, 21, PINK, PINK_DEEP, 1.6)}
    {shine(32, 35, 21, 2.2)}
    <path d="M42 25.8 L55 16.4" stroke={GOLD_DEEP} strokeWidth="2.6" strokeLinecap="round" />
    <path d="M60 13 L51 14.2 L55.4 20.2 Z" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="1" strokeLinejoin="round" />
  </>
);

// A heart chocolate in a gold paper cup, with a pink line on it.
export const bonbon = (
  <>
    <path d="M10 38 L16 58 H48 L54 38 Z" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M17 40 L21 57 M24 40 L26.5 57 M32 40 V57 M40 40 L37.5 57 M47 40 L43 57" stroke={GOLD_DEEP} strokeWidth="1" opacity="0.7" />
    {heart(32, 30, 20, CHOC, CHOC_DEEP, 1.6)}
    <path
      d="M17 26 L22 30 L26 24 L31 30 L35 24 L40 30 L44 25 L47 28"
      stroke={PINK}
      strokeWidth="2"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M18 21 C19 17 22 15 25 15" stroke={CHOC_LIGHT} strokeWidth="2" fill="none" strokeLinecap="round" />
  </>
);

// A love note: a pink envelope, a card peeking out with a heart on it, and a heart seal.
export const loveNote = (
  <g transform="rotate(8 32 32)">
    <rect x="16" y="9" width="32" height="26" rx="1.6" fill={WHITE} stroke={CREAM_EDGE} strokeWidth="1.2" />
    {heart(32, 19, 6, RED, RED_DEEP, 1)}
    <path d="M22 28 H42 M24 31.6 H40" stroke={PINK_DEEP} strokeWidth="1" strokeLinecap="round" />
    <path d="M8 24 H56 V52 H8 Z" fill={PINK} stroke={PINK_DEEP} strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M8 52 L27 37 M56 52 L37 37" stroke={PINK_DEEP} strokeWidth="1.2" fill="none" />
    <path d="M8 24 L32 42 L56 24" fill={BLUSH} stroke={PINK_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    {heart(32, 40, 5.4, RED, RED_DEEP, 1)}
  </g>
);

// A rosebud on its stem.
export const rosebud = (
  <>
    <path d="M32 34 C31 44 29 52 26 61" stroke={LEAF} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    <path d="M30 46 C22 42 16 44 14 48 C20 51 26 50 30 46 Z" fill={LEAF} stroke={GREEN_DEEP} strokeWidth="1" />
    <path d="M30 52 C37 47 44 48 47 52 C41 56 35 56 30 52 Z" fill={LEAF} stroke={GREEN_DEEP} strokeWidth="1" />
    <path
      d="M24 30 C22 24 22 16 26 10 L32 16 L38 10 C42 16 42 24 40 30 C37 36 27 36 24 30 Z"
      fill={RED}
      stroke={RED_DEEP}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M26 12 C30 9 34 9 38 12 C36 17 34 20 32 22 C30 20 28 17 26 12 Z" fill={RED_DEEP} />
    <path d="M24 26 C28 30 36 30 40 26" stroke={RED_DEEP} strokeWidth="1.2" fill="none" strokeLinecap="round" />
    <path d="M25 33 L23 39 L29 35 Z M39 33 L41 39 L35 35 Z" fill={LEAF} stroke={GREEN_DEEP} strokeWidth="0.8" strokeLinejoin="round" />
  </>
);

// Three little hearts together.
export const tinyHearts = (
  <>
    {heart(20, 40, 12, PINK, PINK_DEEP, 1.4)}
    {heart(44, 42, 10, BLUSH, BLUSH_DEEP, 1.4)}
    {heart(33, 21, 13, RED, RED_DEEP, 1.4)}
    {shine(33, 21, 13, 1.8)}
    <g className="val-sparkle">{glint(52, 18, 4.6, GOLD_LIGHT)}</g>
  </>
);

// A little hedgehog, facing right, with a heart in its arms.
const SPIKES = 15;
export const hedgehog = (
  <>
    <path
      d={`${Array.from({ length: SPIKES * 2 + 1 }, (_, nth) => {
        const angle = Math.PI * (0.8 + (1.1 * nth) / (SPIKES * 2));
        const reach = nth % 2 ? 26 : 18;
        return `${nth ? "L" : "M"}${(30 + reach * Math.cos(angle)).toFixed(1)} ${(42 + reach * Math.sin(angle)).toFixed(1)}`;
      }).join(" ")} Z`}
      fill={SPINES}
      stroke={SPINES_DEEP}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <ellipse cx="31" cy="45" rx="18" ry="14" fill={SPINES} stroke={SPINES_DEEP} strokeWidth="1.2" />
    <path d="M16 36 L13 32 M21 30 L19 25 M28 27 L28 22 M35 27 L37 23" stroke={SPINES_DEEP} strokeWidth="1.2" strokeLinecap="round" />
    <path
      d="M34 30 C44 28 53 34 58 40 C57 43 54 45 50 46 C47 54 39 58 32 57 C27 52 27 40 34 30 Z"
      fill={BEAR_LIGHT}
      stroke={SPINES_DEEP}
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
    <circle cx="57.6" cy="40.6" r="2.4" fill={INK} />
    <circle cx="57" cy="39.8" r="0.7" fill={WHITE} />
    <circle cx="38" cy="30.6" r="3.4" fill={BEAR_LIGHT} stroke={SPINES_DEEP} strokeWidth="1" />
    <circle cx="38" cy="30.8" r="1.6" fill={BLUSH_DEEP} />
    {eye(46, 37, 1.9, INK)}
    <ellipse cx="45" cy="42.6" rx="2.6" ry="1.5" fill={BLUSH_DEEP} opacity="0.85" />
    <path d="M51 44.6 C52.4 46 54.4 46 55.6 44.6" stroke={INK} strokeWidth="1" fill="none" strokeLinecap="round" />
    <ellipse cx="24" cy="58.8" rx="4.4" ry="2.4" fill={BEAR_LIGHT} stroke={SPINES_DEEP} strokeWidth="1" />
    <ellipse cx="38" cy="59" rx="4.4" ry="2.4" fill={BEAR_LIGHT} stroke={SPINES_DEEP} strokeWidth="1" />
    {heart(39, 50, 7.4, RED, RED_DEEP, 1.2)}
    {shine(39, 50, 7.4, 1.4)}
    <ellipse cx="33.4" cy="50" rx="2.4" ry="2" fill={BEAR_LIGHT} stroke={SPINES_DEEP} strokeWidth="0.9" />
    <ellipse cx="45" cy="49.4" rx="2.4" ry="2" fill={BEAR_LIGHT} stroke={SPINES_DEEP} strokeWidth="0.9" />
  </>
);

// ---- The lovebirds ----

// One lovebird side on, flying right, its body about (0, 0): from its tail at x = -37 to its beak at x = 37. Its wing
// beats from the shoulder at (0, -5). It carries in its beak (`beak`), whose tip is at (36.5, -3), or in its feet
// (`feet`), at (8, 16).
type Plumage = { body: string; deep: string; face: string; faceDeep: string; beak: string; ring: boolean };
const PEACH_FACED: Plumage = { body: GREEN, deep: GREEN_DEEP, face: PEACH, faceDeep: PEACH_DEEP, beak: BEAK_PALE, ring: false };
const MASKED: Plumage = { body: BLUE, deep: BLUE_DEEP, face: CREAM, faceDeep: CREAM_EDGE, beak: BEAK_CORAL, ring: true };

const lovebird = ({ body, deep, face, faceDeep, beak, ring }: Plumage, carries: "beak" | "feet", late: boolean) => {
  const wing = late ? "val-wing val-wing-late" : "val-wing";
  return (
    <>
      <g className={wing}>
        <path
          d="M2 -6 C-2 -20 -10 -28 -22 -31 C-20 -26 -21 -22 -23 -20 C-28 -21 -32 -20 -34 -17 C-24 -11 -12 -6 0 -2 Z"
          fill={deep}
          stroke={deep}
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </g>
      <path
        d="M-19 2 L-36 -3 C-38.4 0 -38.4 4.6 -36 7.6 L-19 7.6 Z"
        fill={BLUE_DEEP}
        stroke={deep}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path d="M-24 3.4 L-35 1.4 M-24 6 L-35 6" stroke={WHITE} strokeWidth="0.6" opacity="0.5" />
      <path
        d="M-24 5 C-22 -6 -8 -11 6 -10 C10 -16 17 -19 23 -18 C29 -17 32 -12 32 -7 C32 0 26 6 18 9 C8 13 -6 13 -16 11 C-21 10 -24 8 -24 5 Z"
        fill={body}
        stroke={deep}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path d="M-14 8 C-4 11 8 10 16 6" stroke={WHITE} strokeWidth="1.6" fill="none" strokeLinecap="round" opacity="0.35" />
      <path
        d="M17 -18 C24 -19 31 -15 32 -8 C32 -3 29 1 25 3 C21 0 18 -5 16 -10 C15 -13 15 -16 17 -18 Z"
        fill={face}
        stroke={faceDeep}
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
      {ring && <circle cx="25" cy="-10" r="3.3" fill={WHITE} stroke={CREAM_EDGE} strokeWidth="0.5" />}
      <circle cx="25" cy="-10" r="1.9" fill={INK} />
      <circle cx="25.6" cy="-10.6" r="0.65" fill={WHITE} />
      <ellipse cx="22" cy="-4.6" rx="2" ry="1.2" fill={PINK_DEEP} opacity="0.7" />
      <path
        className={carries === "beak" ? "val-grip" : undefined}
        d="M30 -9 C34 -10 37 -7 36.5 -3.5 C36 -1.6 34 -1 32 -1.6 C31.5 -4 31 -6.5 30 -9 Z"
        fill={beak}
        stroke={GOLD_DEEP}
        strokeWidth="0.6"
        strokeLinejoin="round"
      />
      {carries === "feet" ? (
        <path className="val-grip" d="M4 10 L6 16.6 L10 16.6 L9 10 Z" fill={PINK_DEEP} />
      ) : (
        <path d="M3 10.4 L-3 13 L0 10 Z" fill={PINK_DEEP} />
      )}
      <g className={wing}>
        <path
          d="M4 -5 C0 -24 -10 -34 -26 -37 C-23 -32 -23 -28 -25 -25 C-31 -26 -37 -25 -41 -22 C-33 -16 -24 -11 -16 -9 C-21 -8 -24 -6 -26 -4 C-14 -1 -3 -1 6 -1 Z"
          fill={body}
          stroke={deep}
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <path d="M-4 -12 C-12 -20 -18 -26 -26 -31 M-8 -8 C-18 -13 -26 -18 -36 -22" stroke={deep} strokeWidth="0.7" fill="none" />
      </g>
    </>
  );
};

// The heart hangs on two ribbons: from the back bird's beak, at (110.7, 33.1), and from the front bird's feet, at
// (208, 40). Each ribbon ends inside a lobe of the heart, so the heart is held at both lobes.
const BACK = "M110.7 33.1 C120 40 132 45 146 48";
const FRONT = "M208 40 C197 44 184 47 170 48";
export const LOVEBIRDS_BOX = "0 0 300 90";
export const lovebirds = (
  <>
    {moves}
    <g className="val-trail">{heart(32, 30, 4, PINK, PINK_DEEP, 0.8)}</g>
    <g className="val-trail val-trail-2">{heart(18, 44, 3.4, RED, RED_DEEP, 0.8)}</g>
    <g className="val-trail val-trail-3">{heart(36, 52, 3, BLUSH, BLUSH_DEEP, 0.8)}</g>
    <g transform="translate(76 36) scale(0.95)">{lovebird(PEACH_FACED, "beak", true)}</g>
    {[BACK, FRONT].map((ribbon) => (
      <g key={ribbon}>
        <path className="val-ribbon" d={ribbon} stroke={RED_DEEP} strokeWidth="3.4" fill="none" strokeLinecap="round" />
        <path d={ribbon} stroke={PINK} strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </g>
    ))}
    <path className="val-glow" d={heartPath(158, 60, 26)} fill="none" stroke={PINK} strokeWidth="3" opacity="0" />
    <path className="val-held" d={heartPath(158, 60, 22)} fill={RED} stroke={RED_DEEP} strokeWidth="1.8" strokeLinejoin="round" />
    <path
      d={heartPath(158, 61, 17)}
      fill="none"
      stroke={PINK}
      strokeWidth="1.2"
      strokeDasharray="2.6 2.2"
      strokeLinecap="round"
      opacity="0.8"
    />
    {shine(158, 60, 22, 2.6)}
    <g transform="translate(200 24)">{lovebird(MASKED, "feet", false)}</g>
    <g className="val-sparkle">{glint(268, 52, 5, GOLD_LIGHT)}</g>
    {glint(250, 70, 3)}
    {glint(96, 66, 3.4, GOLD_LIGHT)}
  </>
);

// ---- Beside "Thank you": a teddy bear hugs a big heart. ----

export const bear = (
  <>
    <ellipse cx="21" cy="59" rx="6.6" ry="4.4" fill={BEAR} stroke={BEAR_DEEP} strokeWidth="1" />
    <ellipse cx="43" cy="59" rx="6.6" ry="4.4" fill={BEAR} stroke={BEAR_DEEP} strokeWidth="1" />
    <ellipse cx="21" cy="59.4" rx="3.8" ry="2.6" fill={BEAR_LIGHT} />
    <ellipse cx="43" cy="59.4" rx="3.8" ry="2.6" fill={BEAR_LIGHT} />
    <ellipse cx="32" cy="47" rx="15.4" ry="13" fill={BEAR} stroke={BEAR_DEEP} strokeWidth="1" />
    <g className="val-head">
      <circle cx="19" cy="10.4" r="6.4" fill={BEAR} stroke={BEAR_DEEP} strokeWidth="1" />
      <circle cx="45" cy="10.4" r="6.4" fill={BEAR} stroke={BEAR_DEEP} strokeWidth="1" />
      <circle cx="19.4" cy="10.8" r="3.4" fill={BLUSH_DEEP} />
      <circle cx="44.6" cy="10.8" r="3.4" fill={BLUSH_DEEP} />
      <circle cx="32" cy="21.6" r="14.2" fill={BEAR} stroke={BEAR_DEEP} strokeWidth="1" />
      <path
        d="M45 6.6 C41 3 38 6 41.4 8.6 C38 11 41 14.4 45 10.6 Z M45 6.6 C49 3 52 6 48.6 8.6 C52 11 49 14.4 45 10.6 Z"
        fill={PINK}
        stroke={PINK_DEEP}
        strokeWidth="0.8"
      />
      <circle cx="45" cy="8.6" r="1.5" fill={PINK_DEEP} />
      <ellipse cx="32" cy="27" rx="7.2" ry="5.4" fill={BEAR_LIGHT} />
      <ellipse cx="32" cy="24.6" rx="2.7" ry="2" fill={INK} />
      <path d="M32 26.4 V28.2 M28.8 28.6 C30.4 30.4 33.6 30.4 35.2 28.6" stroke={INK} strokeWidth="1" fill="none" strokeLinecap="round" />
      {eyes(26.4, 37.6, 19.2, 1.8, INK)}
      <ellipse cx="22.4" cy="25" rx="2.4" ry="1.5" fill={PINK_DEEP} opacity="0.6" />
      <ellipse cx="41.6" cy="25" rx="2.4" ry="1.5" fill={PINK_DEEP} opacity="0.6" />
    </g>
    <g className="val-heart">
      {heart(32, 46, 12.6, RED, RED_DEEP, 1.3)}
      {shine(32, 46, 12.6, 1.8)}
    </g>
    <ellipse cx="20.4" cy="46" rx="4.2" ry="5.2" fill={BEAR} stroke={BEAR_DEEP} strokeWidth="1" transform="rotate(-18 20.4 46)" />
    <ellipse cx="43.6" cy="46" rx="4.2" ry="5.2" fill={BEAR} stroke={BEAR_DEEP} strokeWidth="1" transform="rotate(18 43.6 46)" />
  </>
);

// ---- The box of chocolates in the corner, heart shaped, seen from above at a slant. ----

// A heart laid down at height `y`: the box's floor is at 47, its rim at 38, and the lid's top at 33.
const flat = (y: number, r: number) => heartPath(32, y, r, 0.5);
const layers = (from: number, to: number, r: number, fill: string) => (
  <>
    {Array.from({ length: Math.round((from - to) * 2) }, (_, nth) => {
      const y = from - nth / 2;
      return <path key={y} d={flat(y, r)} fill={fill} />;
    })}
  </>
);

// A chocolate in its cup, with its bottom under the box's front rim.
const chocolate = (x: number, y: number, fill: string, edge: string, topping?: ReactNode) => (
  <g>
    <path
      d={`M${x - 4.4} ${y + 1} L${x - 3.4} ${y + 4.6} H${x + 3.4} L${x + 4.4} ${y + 1} Z`}
      fill={GOLD}
      stroke={GOLD_DEEP}
      strokeWidth="0.6"
    />
    <circle cx={x} cy={y} r="3.4" fill={fill} stroke={edge} strokeWidth="0.7" />
    <path
      d={`M${x - 2} ${y - 1.4} C${x - 1.4} ${y - 2.4} ${x - 0.4} ${y - 2.8} ${x + 0.6} ${y - 2.7}`}
      stroke={WHITE}
      strokeWidth="0.8"
      fill="none"
      strokeLinecap="round"
      opacity="0.5"
    />
    {topping}
  </g>
);

export const chocolates = (
  <>
    {moves}
    <defs>
      <clipPath id="val-tray">
        <path d={flat(38, 24)} />
        <rect x="0" y="0" width="64" height="35" />
      </clipPath>
    </defs>
    <ellipse cx="32" cy="58.4" rx="24" ry="3.4" fill={RED_DARK} opacity="0.35" />
    {layers(47, 38.5, 25.5, RED_DARK)}
    <path d={flat(47, 25.5)} fill="none" stroke={RED_DARK} strokeWidth="0.8" />
    <path d="M10 41.6 C18 50 46 50 54 41.6" stroke={GOLD} strokeWidth="1" fill="none" opacity="0.8" />
    <path className="val-rim" d={flat(38, 25.5)} fill={RED_DEEP} />
    <path d={flat(38, 24)} fill={CHOC_DEEP} />
    <g clipPath="url(#val-tray)">
      {chocolate(30, 37.6, CHOC, CHOC_DEEP)}
      {chocolate(
        42.6,
        40.4,
        CHOC_LIGHT,
        CHOC,
        <path d="M40 40 L41.4 39 L42.6 40 L43.8 39 L45.2 40" stroke={CREAM} strokeWidth="0.7" fill="none" />,
      )}
      {chocolate(26, 44.2, PINK, PINK_DEEP)}
      {chocolate(37.6, 45.2, CHOC, CHOC_DEEP, <circle cx="37.6" cy="45.2" r="1" fill={GOLD} />)}
      <g className="val-hop">
        <path d="M13.2 42.2 L14.2 46 H20.8 L21.8 42.2 Z" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="0.6" />
        <path className="val-hopper" d={heartPath(17.5, 40.2, 3.8)} fill={RED} stroke={RED_DEEP} strokeWidth="0.7" />
        <path
          d="M14.6 39.1 C14.8 38.1 15.4 37.5 16.2 37.4"
          stroke={WHITE}
          strokeWidth="0.7"
          fill="none"
          strokeLinecap="round"
          opacity="0.7"
        />
      </g>
    </g>
    <g className="val-lid">
      {layers(38, 33.5, 26, RED_DEEP)}
      <path className="val-lid-edge" d={flat(38, 26)} fill="none" stroke={RED_DARK} strokeWidth="0.6" />
      <path d={flat(33, 26)} fill={RED} stroke={RED_DEEP} strokeWidth="0.8" />
      <path d={flat(33.4, 22.6)} fill="none" stroke={GOLD} strokeWidth="0.8" strokeDasharray="1.2 1.4" />
      <path d="M13 29.4 C14 26.6 17.6 25 21.4 25.2" stroke={WHITE} strokeWidth="1.4" fill="none" strokeLinecap="round" opacity="0.55" />
      <path d="M32 27.8 V44.6" stroke={GOLD} strokeWidth="2" />
      <path d="M32 43.6 V48.8" stroke={GOLD_DEEP} strokeWidth="2" />
      <path
        d="M32 31 C27 25 20 27 22.4 31.6 C24.4 35 29.4 33 32 31 Z M32 31 C37 25 44 27 41.6 31.6 C39.6 35 34.6 33 32 31 Z"
        fill={GOLD}
        stroke={GOLD_DEEP}
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
      <path
        d="M31 31.6 L28 38 L30.4 37.4 L31 39.6 Z M33 31.6 L36 38 L33.6 37.4 L33 39.6 Z"
        fill={GOLD}
        stroke={GOLD_DEEP}
        strokeWidth="0.6"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="31" r="1.9" fill={GOLD_LIGHT} stroke={GOLD_DEEP} strokeWidth="0.6" />
    </g>
    <g className="val-shine" opacity="0">
      {glint(12, 18, 3, GOLD_LIGHT)}
      {glint(31, 12, 2.4, GOLD_LIGHT)}
      {glint(6, 30, 2, WHITE)}
    </g>
    <g className="val-rise" opacity="0">
      {heart(13, 32, 3.6, PINK, RED_DEEP, 0.7)}
    </g>
  </>
);

// ---- The eight small ones: hearts, with a petal and a candy dot among them. ----

const smallHeart = (key: string, fill: string, tilt: number) => (
  <path key={key} d={heartPath(32, 33, 24)} fill={fill} transform={`rotate(${tilt} 32 32)`} />
);
export const small: ReactNode[] = [
  smallHeart("a", RED, -14),
  smallHeart("b", PINK, 12),
  <path
    key="c"
    d="M32 10 C44 11 52 22 51 34 C50 46 42 54 32 56 C22 54 14 46 13 34 C12 22 20 11 32 10 Z"
    fill={BLUSH_DEEP}
    transform="rotate(30 32 32)"
  />,
  smallHeart("d", BLUSH, -24),
  smallHeart("e", MINT, -8),
  smallHeart("f", RED_DEEP, 20),
  <path
    key="g"
    d="M32 10 C44 11 52 22 51 34 C50 46 42 54 32 56 C22 54 14 46 13 34 C12 22 20 11 32 10 Z"
    fill={PINK}
    transform="rotate(-40 32 32)"
  />,
  smallHeart("h", PINK_DEEP, 4),
];
