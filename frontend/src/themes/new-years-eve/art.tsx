import type { ReactNode } from "react";
import { glint } from "../../drawing";

// A penguin stays up for midnight. He rides in on the cork, his little one is not sure it can last, and the clock in
// the corner says a minute to midnight until, now and then, it strikes twelve.

const GOLD = "#f2c14e";
const GOLD_DEEP = "#cf9520";
const GOLD_LIGHT = "#ffe7a3";
const SILVER = "#dfe4f2";
const SILVER_DEEP = "#98a2c6";
const PINK = "#ff5c9d";
const PINK_DEEP = "#d8357a";
const TEAL = "#2fc3d6";
const VIOLET = "#8b6cff";
const PLUM = "#4a3a8c";
const MIDNIGHT = "#1c2558";
const WHITE = "#fffdf7";
const CREAM = "#fff7e4";
const INK = "#151a3a";
const PENGUIN = "#2d3566";
const PENGUIN_RIM = "#5a65a6";
const CHICK = "#aab3cf";
const CHICK_DEEP = "#7d87ab";
const BEAK = "#ffa42e";
const FEET = "#ff8a1f";
const BLUSH = "#ff9db4";
const CORK = "#dfb27a";
const CORK_DEEP = "#b07a43";

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, so a person who asked for less motion sees
// the clock at a minute to midnight. The clock's moves share one turn of 14 s: midnight strikes at two thirds of it.
const moves = (
  <style>{`@media (prefers-reduced-motion: no-preference) {
.nye-minute { transform-box: view-box; transform-origin: 32px 36px; animation: nye-minute 14s linear infinite }
.nye-hour { transform-box: view-box; transform-origin: 32px 36px; animation: nye-hour 14s linear infinite }
.nye-clock { transform-box: view-box; transform-origin: 32px 60px; animation: nye-ring 14s linear infinite }
.nye-hammer { transform-box: view-box; transform-origin: 32px 15px; animation: nye-hammer 14s linear infinite }
.nye-burst { transform-box: view-box; transform-origin: 32px 36px; animation: nye-burst 14s ease-out infinite }
.nye-fizz { animation: nye-fizz 0.9s ease-in-out infinite alternate }
.nye-twinkle { transform-box: fill-box; transform-origin: 50% 50%; animation: nye-twinkle 0.6s ease-in-out infinite alternate }
}
@keyframes nye-minute { 0%, 66% { transform: none } 67.2% { transform: rotate(7.5deg) } 68%, 100% { transform: rotate(6deg) } }
@keyframes nye-hour { 0%, 66% { transform: none } 68%, 100% { transform: rotate(0.5deg) } }
@keyframes nye-ring { 0%, 68% { transform: none } 69.4% { transform: rotate(-6deg) } 70.8% { transform: rotate(6deg) } 72.2% { transform: rotate(-6deg) }
  73.6% { transform: rotate(6deg) } 75% { transform: rotate(-5deg) } 76.4% { transform: rotate(4deg) } 77.8% { transform: rotate(-2deg) } 79.2%, 100% { transform: none } }
@keyframes nye-hammer { 0%, 68% { transform: none } 69.4%, 72.2%, 75% { transform: rotate(-30deg) } 70.8%, 73.6%, 76.4% { transform: rotate(30deg) } 78%, 100% { transform: none } }
@keyframes nye-burst { 0%, 68% { opacity: 0; transform: scale(0.7) } 69.5% { opacity: 1; transform: scale(0.85) } 80%, 100% { opacity: 0; transform: scale(1.15) } }
@keyframes nye-fizz { from { opacity: 0.35 } to { opacity: 0.95 } }
@keyframes nye-twinkle { from { transform: scale(0.75) rotate(-8deg) } to { transform: scale(1.1) rotate(8deg) } }`}</style>
);

// A ring of points: a star, and a sparkle's burst.
const points = (cx: number, cy: number, r: number, count: number, inner: number) =>
  `${Array.from({ length: count * 2 }, (_, nth) => {
    const reach = nth % 2 ? inner : 1;
    const angle = (nth * Math.PI) / count - Math.PI / 2;
    return `${nth ? "L" : "M"}${(cx + r * reach * Math.cos(angle)).toFixed(1)} ${(cy + r * reach * Math.sin(angle)).toFixed(1)}`;
  }).join(" ")}Z`;

// Not the shared eyes: their light is this look's own warm white.
const eyes = (left: number, right: number, y: number, r = 2.3) => (
  <>
    <circle cx={left} cy={y} r={r} fill={INK} />
    <circle cx={right} cy={y} r={r} fill={INK} />
    <circle cx={left + r / 3} cy={y - r / 3} r={r / 2.6} fill={WHITE} />
    <circle cx={right + r / 3} cy={y - r / 3} r={r / 2.6} fill={WHITE} />
  </>
);

const bits = (pieces: [x: number, y: number, tilt: number, colour: string, round?: boolean][]) => (
  <>
    {pieces.map(([x, y, tilt, colour, round]) =>
      round ? (
        <circle key={`${x} ${y}`} cx={x} cy={y} r="1.6" fill={colour} />
      ) : (
        <rect
          key={`${x} ${y}`}
          x={x - 2.2}
          y={y - 1}
          width="4.4"
          height="2"
          rx="0.6"
          fill={colour}
          transform={`rotate(${tilt} ${x} ${y})`}
        />
      ),
    )}
  </>
);

// ---- What falls ----

const curl = (colour: string, edge: string) => {
  const d = "M8 10 C20 3 27 17 19 24 C11 31 19 43 31 37 C43 31 47 45 39 51 C33 56 41 62 54 57";
  return (
    <>
      <path d={d} stroke={edge} strokeWidth="6.4" fill="none" strokeLinecap="round" />
      <path d={d} stroke={colour} strokeWidth="4.2" fill="none" strokeLinecap="round" />
    </>
  );
};
export const streamerGold = curl(GOLD, GOLD_DEEP);
export const streamerPink = curl(PINK, PINK_DEEP);

const aStar = (fill: string, edge: string) => (
  <>
    <path d={points(32, 34, 27, 5, 0.46)} fill={fill} stroke={edge} strokeWidth="2" strokeLinejoin="round" />
    <path d="M24 26 L29 19" stroke={WHITE} strokeWidth="2.4" strokeLinecap="round" opacity="0.7" />
    {glint(54, 10, 5, WHITE)}
  </>
);
export const goldStar = aStar(GOLD, GOLD_DEEP);
export const silverStar = aStar(SILVER, SILVER_DEEP);

export const topHat = (
  <>
    <path d="M17 17 Q32 12 47 17 L44 47 Q32 50 20 47 Z" fill={PLUM} stroke={SILVER_DEEP} strokeWidth="1.2" />
    <path d="M19.6 38 Q32 41 44.6 38 L44 46 Q32 49 20.2 46 Z" fill={GOLD} />
    <path d={points(32, 42.6, 4.2, 5, 0.45)} fill={PINK} />
    <path d="M22 21 L23.6 36" stroke={WHITE} strokeWidth="2" strokeLinecap="round" opacity="0.35" />
    <ellipse cx="32" cy="51" rx="25" ry="6" fill={PLUM} stroke={SILVER_DEEP} strokeWidth="1.2" />
    <ellipse cx="32" cy="49.6" rx="15" ry="2.4" fill={MIDNIGHT} />
    {glint(52, 14, 4.5, GOLD_LIGHT)}
  </>
);

// A party horn, from its mouthpiece at (0, 0) to its bell on the right.
const horn = (
  <>
    <path d="M0 -1.4 L15 -3 Q19.5 -4 22 -7.4 L22 7.4 Q19.5 4 15 3 L0 1.4 Z" fill={PINK} />
    <path d="M6 -2 L6 2 M11.5 -2.6 L11.5 2.6 M16.5 -3.4 L16.5 3.4" stroke={GOLD} strokeWidth="1.8" />
    <ellipse cx="22" cy="0" rx="1.8" ry="7.4" fill={GOLD} />
    <path
      d="M23 -6.6 l3.4 -2 M23.6 -3.2 l3.8 -0.8 M23.8 0 h4 M23.6 3.2 l3.8 0.8 M23 6.6 l3.4 2"
      stroke={TEAL}
      strokeWidth="1.3"
      strokeLinecap="round"
    />
    <rect x="-2.6" y="-1.8" width="3.2" height="3.6" rx="1" fill={VIOLET} />
  </>
);
export const partyHorn = (
  <g transform="translate(10 44) rotate(-28) scale(1.75)">
    {horn}
    <g stroke={PINK} strokeWidth="1.2" strokeLinecap="round">
      <path d="M31 -9 l3 -3 M33 0 h4 M31 9 l3 3" />
    </g>
  </g>
);

export const confetti = bits([
  [14, 14, 30, GOLD],
  [30, 9, -20, PINK],
  [48, 16, 60, TEAL],
  [22, 28, -50, VIOLET],
  [40, 30, 15, GOLD, true],
  [55, 34, -35, PINK],
  [11, 42, 75, TEAL, true],
  [28, 46, 25, SILVER],
  [44, 50, -60, GOLD],
  [18, 57, 10, PINK, true],
  [36, 60, 40, VIOLET],
  [54, 54, 0, SILVER, true],
]);

// The ball turns its glints now and then: its facets are lines, so it reads at any size.
export const glitterBall = (
  <>
    <path d="M32 0 V16" stroke={SILVER_DEEP} strokeWidth="1.4" />
    <rect x="28.5" y="14" width="7" height="5" rx="1.2" fill={SILVER_DEEP} />
    <circle cx="32" cy="39" r="21" fill={SILVER} stroke={SILVER_DEEP} strokeWidth="1.4" />
    <path d="M25 22 h7 v6 h-7 Z M39 34 h7 v6 h-7 Z M18 40 h7 v6 h-7 Z M32 46 h7 v6 h-7 Z" fill={WHITE} />
    <path d="M32 28 h7 v6 h-7 Z M25 40 h7 v6 h-7 Z" fill={TEAL} opacity="0.55" />
    <path d="M39 22 h6 v6 h-6 Z M18 28 h7 v6 h-7 Z M39 46 h7 v6 h-7 Z" fill={PINK} opacity="0.5" />
    <g stroke={SILVER_DEEP} strokeWidth="1" fill="none">
      <path d="M13 28 H51 M11.4 34 H52.6 M11 40 H53 M11.6 46 H52.4 M14 52 H50 M18 22 H46" />
      <ellipse cx="32" cy="39" rx="7" ry="21" />
      <ellipse cx="32" cy="39" rx="14" ry="21" />
    </g>
    <g className="nye-twinkle">{glint(50, 22, 6, WHITE)}</g>
    {glint(14, 54, 3.5, GOLD_LIGHT)}
  </>
);

export const popper = (
  <>
    <path d="M8 58 L20 30 L36 46 Z" fill={VIOLET} />
    <path d="M11.4 50 L24.6 34.6 L29 39 L14 53.6 Z" fill={GOLD} />
    <path d="M18.4 34.6 L20 30 L36 46 L31.6 47.8 Z" fill={WHITE} opacity="0.3" />
    <path
      d="M30 36 C34 24 44 30 40 20 M34 40 C44 38 46 30 56 32 M27 33 C26 22 32 16 28 6"
      stroke={PINK}
      strokeWidth="2.4"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M36 42 C42 46 50 42 56 48" stroke={TEAL} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    {bits([
      [46, 12, 30, GOLD],
      [52, 22, -40, TEAL],
      [38, 10, 60, VIOLET, true],
      [58, 40, 20, GOLD, true],
      [20, 14, -20, GOLD],
      [48, 56, 45, PINK],
    ])}
  </>
);

// Sparks and a stick. The head twinkles.
export const sparkler = (
  <>
    <path d="M10 60 L36 26" stroke={SILVER_DEEP} strokeWidth="2.6" strokeLinecap="round" />
    <path d="M30 34 L36 26" stroke={INK} strokeWidth="3.4" strokeLinecap="round" opacity="0.55" />
    <g className="nye-twinkle">
      <path d={points(40, 21, 19, 12, 0.32)} fill={GOLD} />
      <path d={points(40, 21, 11, 8, 0.4)} fill={GOLD_LIGHT} />
      <circle cx="40" cy="21" r="3.6" fill={WHITE} />
    </g>
    {bits([
      [58, 8, 0, GOLD, true],
      [22, 8, 0, GOLD_LIGHT, true],
      [60, 30, 0, GOLD_LIGHT, true],
      [18, 26, 0, GOLD, true],
    ])}
  </>
);

export const mask = (
  <>
    <path d="M47 24 C50 12 58 8 62 4 C60 12 58 20 52 26 Z" fill={VIOLET} />
    <path d="M50 24 C52 16 57 11 60 8" stroke={WHITE} strokeWidth="1" opacity="0.6" fill="none" />
    <path
      fillRule="evenodd"
      d="M4 30 C6 22 16 20 24 24 C28 26 30 28 32 28 C34 28 36 26 40 24 C48 20 58 22 60 30 C62 40 54 46 46 44 C40 42 36 38 32 38 C28 38 24 42 18 44 C10 46 2 40 4 30 Z M14 32 C16 28 22 28 25 32 C22 36 16 36 14 32 Z M39 32 C42 28 48 28 50 32 C48 36 42 36 39 32 Z"
      fill={GOLD}
      stroke={GOLD_DEEP}
      strokeWidth="1.4"
    />
    <path d="M8 32 C9 27 13 25 17 25 M47 25 C52 25 56 27 57 31" stroke={PINK} strokeWidth="1.8" fill="none" strokeLinecap="round" />
    {bits([
      [32, 33, 0, PINK, true],
      [10, 38, 0, TEAL, true],
      [54, 38, 0, TEAL, true],
    ])}
    <path d="M18 44 L12 62" stroke={SILVER_DEEP} strokeWidth="2.4" strokeLinecap="round" />
  </>
);

export const bowTie = (
  <>
    <path d="M30 32 L8 18 C4 24 4 40 8 46 Z M34 32 L56 18 C60 24 60 40 56 46 Z" fill={VIOLET} />
    <path d="M12 26 L12 38 M52 26 L52 38" stroke={PLUM} strokeWidth="1.6" strokeLinecap="round" />
    {bits([
      [16, 30, 0, GOLD, true],
      [20, 37, 0, GOLD, true],
      [11, 34, 0, GOLD, true],
      [48, 30, 0, GOLD, true],
      [44, 37, 0, GOLD, true],
      [53, 34, 0, GOLD, true],
    ])}
    <rect x="26" y="25" width="12" height="14" rx="3.4" fill={PINK_DEEP} />
  </>
);

// ---- The penguins ----

// A party hat, its foot at (0, 0), drawn 16 tall.
const partyHat = (stripe = GOLD) => (
  <>
    <path d="M-8 0 L0 -16 L8 0 Q0 2.6 -8 0 Z" fill={VIOLET} />
    <path d="M-5.6 -4.8 L-3.6 -9 L4.4 -6.6 L6 -3.2 Z" fill={stripe} />
    <path d="M-8 0 Q0 2.6 8 0 L7 -2.2 Q0 0.4 -7 -2.2 Z" fill={GOLD} />
    <circle cx="0" cy="-16.4" r="2.6" fill={PINK} />
  </>
);

// Facing you, with its party horn: beside "Thank you", in the welcome, and in the link's picture.
export const penguinWithHorn = (
  <>
    <ellipse cx="23.5" cy="60.4" rx="6" ry="2.6" fill={FEET} />
    <ellipse cx="38.5" cy="60.4" rx="6" ry="2.6" fill={FEET} />
    <path
      d="M31 14 C44 14 50 28 50 42 C50 54 42 61 31 61 C20 61 12 54 12 42 C12 28 18 14 31 14 Z"
      fill={PENGUIN}
      stroke={PENGUIN_RIM}
      strokeWidth="1"
    />
    <path d="M16.6 31 C17.4 23 22.4 16.6 29 15.4" stroke={PENGUIN_RIM} strokeWidth="1.6" fill="none" strokeLinecap="round" />
    <path d="M14 33 C8 30 4 25 5 19 C9 21 13 25 16.6 29.4 Z" fill={PENGUIN} stroke={PENGUIN_RIM} strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M31 31 C40 31 44 39 44 47 C44 54.6 38 58.6 31 58.6 C24 58.6 18 54.6 18 47 C18 39 22 31 31 31 Z" fill={WHITE} />
    <path
      d="M31 24.6 C29 19.6 21.4 19.4 20.4 25.6 C19.6 31.6 25 35.4 31 36.4 C37 35.4 42.4 31.6 41.6 25.6 C40.6 19.4 33 19.6 31 24.6 Z"
      fill={WHITE}
    />
    {eyes(25.8, 36.2, 26)}
    <ellipse cx="22.4" cy="32" rx="2.6" ry="1.6" fill={BLUSH} />
    <ellipse cx="39.6" cy="32" rx="2.6" ry="1.6" fill={BLUSH} />
    <g transform="translate(17 17.4) rotate(-16)">{partyHat()}</g>
    <g className="nye-horn">
      <path d="M28.4 31.6 L31 30 L33.6 31.6 L31 34.2 Z" fill={BEAK} />
      <g transform="translate(33.4 32.2) rotate(-22)">{horn}</g>
      <path
        d="M48.6 43 C51 36.6 47.6 29.6 42.4 26.4 C40.6 30 41.8 36 45.4 42 Z"
        fill={PENGUIN}
        stroke={PENGUIN_RIM}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
    </g>
    <g className="nye-toot" stroke={PINK} strokeWidth="1.8" strokeLinecap="round">
      <path d="M57 13 L59.6 9.8 M60 20.4 L63.4 19.8 M59 27.4 L62 29.6" />
    </g>
  </>
);

// The little one, in its grey fluff, trying to stay up.
export const sleepyChick = (
  <>
    <ellipse cx="25" cy="60" rx="5" ry="2.2" fill={FEET} />
    <ellipse cx="39" cy="60" rx="5" ry="2.2" fill={FEET} />
    <path
      d="M32 18 C40 17 47 23 48 31 C51 33 50 37 48.6 38 C51 41 50 46 48 47 C49 52 45 58 38 59 C35 61 29 61 26 59 C19 58 15 52 16 47 C14 46 13 41 15.4 38 C14 37 13 33 16 31 C17 23 24 17 32 18 Z"
      fill={CHICK}
    />
    <path d="M19 44 C17 49 18 52 21 55 M45 44 C47 49 46 52 43 55" stroke={CHICK_DEEP} strokeWidth="1.4" fill="none" strokeLinecap="round" />
    <path
      d="M32 28.4 C30.4 24.6 23.6 24.4 22.8 29.4 C22 34.4 27 37.6 32 38.4 C37 37.6 42 34.4 41.2 29.4 C40.4 24.4 33.6 24.6 32 28.4 Z"
      fill={WHITE}
    />
    <path d="M24.6 31 Q27.2 33.2 29.8 31 M34.2 31 Q36.8 33.2 39.4 31" stroke={INK} strokeWidth="1.6" fill="none" strokeLinecap="round" />
    <ellipse cx="32" cy="36" rx="2.2" ry="1.7" fill={BEAK} />
    <ellipse cx="25" cy="35.4" rx="2.2" ry="1.3" fill={BLUSH} />
    <ellipse cx="39" cy="35.4" rx="2.2" ry="1.3" fill={BLUSH} />
    <g transform="translate(39 21) rotate(28)">{partyHat(PINK)}</g>
  </>
);

// Side on, facing right, as it rides: on a 64 grid. The cork hides it below y = 52, and its flipper and foot go over the
// cork.
const ridingPenguin = (
  <>
    <path d="M22 26 Q10 20 2 26 Q9 27 13 31 Q6 33 2 38 Q12 36 22 31 Z" fill={PINK} />
    <path d="M18 60 C12 46 14 27 29 20.6 C40 16 49 22 51 32 C53 43 50 53 45 60 Z" fill={PENGUIN} stroke={PENGUIN_RIM} strokeWidth="1" />
    <path d="M18.6 44 C17.4 34 21 25 29 21.4" stroke={PENGUIN_RIM} strokeWidth="1.6" fill="none" strokeLinecap="round" />
    <path d="M39 26 C47 26 51 36 50.4 44 C49.8 52 46 57.4 40 59.6 C41.6 50 41.6 41 37.4 33 C36 29.4 37 27 39 26 Z" fill={WHITE} />
    <ellipse cx="42.4" cy="28.6" rx="5.4" ry="4.4" fill={WHITE} />
    <circle cx="43.6" cy="28.4" r="2.3" fill={INK} />
    <circle cx="44.4" cy="27.6" r="0.9" fill={WHITE} />
    <path d="M49.4 30 L57.4 32.4 L49.4 34.6 Z" fill={BEAK} />
    <ellipse cx="45.4" cy="34.4" rx="2.4" ry="1.5" fill={BLUSH} />
    <path d="M27 23.8 Q36 28 44 23.4 L44.4 26.6 Q35 31 26 27 Z" fill={PINK} />
    <g transform="translate(37 22) rotate(-24)">{partyHat()}</g>
  </>
);

// The cork, its foot at the left and its cap at the right: it shot off the bottle, and the penguin went with it.
const CORK_SPECKS = [
  [176, 67],
  [184, 75],
  [192, 66],
  [200, 74],
  [206, 68],
  [218, 75],
  [225, 66],
  [231, 77],
];
const cork = (
  <>
    <path d="M168 62.4 L212 61 L212 81 L168 79.6 Z" fill={CORK} />
    <ellipse cx="168" cy="71" rx="3.6" ry="8.6" fill={CORK_DEEP} />
    <path d="M210 57.6 L222 57 C234 57 239 64 239 71 C239 78 234 85 222 85 L210 84.4 Z" fill={CORK} stroke={CORK_DEEP} strokeWidth="1.2" />
    <path d="M210.4 57.6 V84.4" stroke={CORK_DEEP} strokeWidth="1.6" />
    <ellipse cx="237.8" cy="71" rx="1.6" ry="7.4" fill={GOLD} />
    <path d="M216 61 C225 60 232 63 235 67" stroke={WHITE} strokeWidth="1.6" fill="none" strokeLinecap="round" opacity="0.5" />
    {CORK_SPECKS.map(([x, y]) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r="1.1" fill={CORK_DEEP} />
    ))}
  </>
);

export const CORK_RIDE_BOX = "0 0 300 90";
export const corkRide = (
  <>
    {moves}
    <path d="M166 66 C140 56 120 72 94 60 C70 49 56 60 30 48" stroke={GOLD_DEEP} strokeWidth="4.6" fill="none" strokeLinecap="round" />
    <path d="M166 66 C140 56 120 72 94 60 C70 49 56 60 30 48" stroke={GOLD} strokeWidth="3" fill="none" strokeLinecap="round" />
    <path d="M166 77 C142 87 126 73 104 83 C84 90 72 79 50 84" stroke={PINK_DEEP} strokeWidth="4.6" fill="none" strokeLinecap="round" />
    <path d="M166 77 C142 87 126 73 104 83 C84 90 72 79 50 84" stroke={PINK} strokeWidth="3" fill="none" strokeLinecap="round" />
    <g className="nye-fizz" fill={WHITE}>
      <circle cx="156" cy="71" r="5" />
      <circle cx="143" cy="64" r="3.6" />
      <circle cx="134" cy="76" r="3" />
      <circle cx="121" cy="68" r="2.4" />
      <circle cx="109" cy="74" r="2" />
      <circle cx="97" cy="67" r="1.6" />
      <circle cx="84" cy="72" r="1.2" />
    </g>
    {bits([
      [146, 50, 30, TEAL],
      [116, 52, -40, VIOLET],
      [86, 40, 60, GOLD],
      [128, 87, 20, TEAL, true],
      [76, 62, -20, PINK],
      [60, 70, 0, GOLD, true],
    ])}
    <g transform="translate(167 2.6) scale(1.12)">{ridingPenguin}</g>
    {cork}
    <path
      d="M198 50 C205 53 211 58 214 64 C207 65.4 200 61 196 55.4 Z"
      fill={PENGUIN}
      stroke={PENGUIN_RIM}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M194 79 C196 84 201 87 205 86 C204 83 200 80 197 78 Z" fill={FEET} />
    {glint(258, 64, 5, GOLD_LIGHT)}
    {glint(250, 79, 3, WHITE)}
  </>
);

// ---- The clock in the corner: a minute to midnight. Now and then it strikes twelve and rings. ----

const TICKS = Array.from({ length: 12 }, (_, nth) => nth).filter((nth) => nth !== 0);
export const clock = (
  <>
    {moves}
    <path d="M20 55 L15 62 M44 55 L49 62" stroke={GOLD_DEEP} strokeWidth="3.6" strokeLinecap="round" />
    <g className="nye-clock">
      <g className="nye-burst" opacity="0" stroke={GOLD} strokeWidth="2.6" strokeLinecap="round">
        <path d="M53.4 23.6 L57.6 21.2 M55.6 36 H61 M53.4 48.4 L57.6 50.8 M10.6 23.6 L6.4 21.2 M8.4 36 H3 M10.6 48.4 L6.4 50.8" />
        <path d="M50 12 l2 -3 M14 12 l-2 -3" stroke={PINK} />
      </g>
      <g transform="translate(17 16.6) rotate(-38)">
        <path d="M-9 4 C-9 -6.6 9 -6.6 9 4 Z" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="1.2" />
        <path d="M-5 -0.6 C-4 -3 -2 -4 0 -4.2" stroke={WHITE} strokeWidth="1.4" fill="none" strokeLinecap="round" opacity="0.6" />
      </g>
      <g transform="translate(47 16.6) rotate(38)">
        <path d="M-9 4 C-9 -6.6 9 -6.6 9 4 Z" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="1.2" />
      </g>
      <g className="nye-hammer">
        <path d="M32 16 V7.6" stroke={GOLD_DEEP} strokeWidth="1.8" />
        <circle cx="32" cy="6.4" r="2.6" fill={GOLD_DEEP} />
      </g>
      <circle cx="32" cy="36" r="21.6" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="1.4" />
      <circle cx="32" cy="36" r="17.6" fill={CREAM} />
      <path d="M17.4 30 A15.6 15.6 0 0 1 28 21" stroke={WHITE} strokeWidth="2" fill="none" strokeLinecap="round" />
      {TICKS.map((nth) => (
        <path
          key={nth}
          d={nth % 3 ? "M32 21.4 V23.6" : "M32 21.2 V25"}
          stroke={MIDNIGHT}
          strokeWidth={nth % 3 ? 1.3 : 2}
          strokeLinecap="round"
          transform={`rotate(${nth * 30} 32 36)`}
        />
      ))}
      <path className="nye-twelve" d={points(32, 22.8, 2.8, 5, 0.45)} fill={PINK_DEEP} />
      <g transform="rotate(-0.5 32 36)">
        <path className="nye-hour" d="M32 37.6 V27.4" stroke={MIDNIGHT} strokeWidth="2.8" strokeLinecap="round" />
      </g>
      <g transform="rotate(-6 32 36)">
        <g className="nye-minute">
          <path d="M32 38.6 V24" stroke={MIDNIGHT} strokeWidth="1.8" strokeLinecap="round" />
          <circle className="nye-minute-tip" cx="32" cy="24" r="0.6" fill={MIDNIGHT} />
        </g>
      </g>
      <circle className="nye-hub" cx="32" cy="36" r="2.2" fill={PINK_DEEP} />
    </g>
  </>
);

// ---- The eight small ones: confetti, with a star as the fourth and the eighth, the largest. ----

export const small: ReactNode[] = [
  <rect key="a" x="18" y="24" width="28" height="15" rx="2" fill={GOLD} transform="rotate(-24 32 32)" />,
  <circle key="b" cx="32" cy="32" r="15" fill={PINK} />,
  <path key="c" d="M8 40 Q16 16 24 34 T40 30 T56 22" stroke={TEAL} strokeWidth="9" fill="none" strokeLinecap="round" />,
  <path key="d" d={points(32, 34, 28, 5, 0.46)} fill={GOLD} />,
  <rect key="e" x="20" y="14" width="24" height="36" rx="2" fill={VIOLET} transform="rotate(30 32 32)" />,
  <circle key="f" cx="32" cy="32" r="15" fill={SILVER} />,
  <path
    key="g"
    d="M14 46 C6 30 22 14 36 22 C46 28 40 42 30 38 C24 35 28 28 33 30"
    stroke={PINK}
    strokeWidth="7"
    fill="none"
    strokeLinecap="round"
  />,
  <path key="h" d={points(32, 34, 28, 5, 0.46)} fill={SILVER} />,
];
