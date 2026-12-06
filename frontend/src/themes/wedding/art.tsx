import type { ReactNode } from "react";
import { eyes, glint } from "../../drawing";

// Two white doves carry a ribbon to the wedding. Petals, rings, and rice fall, a little mouse brings the rings, and the
// cake in the corner rocks its gold rings now and then, and lets a heart float up.

const IVORY = "#fffaf0";
const IVORY_DEEP = "#e9dcc2";
const IVORY_EDGE = "#c9b48c";
const BLUSH = "#f6cdd4";
const BLUSH_DEEP = "#e3a1b0";
const ROSE = "#d97f96";
const ROSE_DEEP = "#b65a74";
const SAGE = "#a9c3ad";
const SAGE_DEEP = "#6f9278";
const SAGE_DARK = "#4c6e57";
const GOLD = "#dcb46a";
const GOLD_DEEP = "#a9823a";
const GOLD_LIGHT = "#f6e3b4";
const DOVE = "#fefdfb";
const DOVE_SHADE = "#e4e7ee";
const DOVE_EDGE = "#a3abbb";
const BEAK = "#e9a49f";
const FEET = "#e88f98";
const MOUSE = "#cdbfb3";
const MOUSE_DEEP = "#9d8c80";
const GEM = "#eef6fb";
const GEM_EDGE = "#93acbd";
const INK = "#2c2a33";
const WHITE = "#ffffff";

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, and each loop ends as it starts. The cake's
// moves share one turn of 10 s: at a little past half of it, its gold rings rock, a glint flashes, and a heart floats up.
const moves = (
  <style>{`@media (prefers-reduced-motion: no-preference) {
.wed-wing { transform-box: view-box; transform-origin: 0px -5px; animation: wed-flap 0.6s ease-in-out infinite }
.wed-wing-late { animation-delay: -0.25s }
.wed-swag { transform-box: view-box; transform-origin: 205px 56px; animation: wed-sway 1.8s ease-in-out infinite }
.wed-bow { animation: wed-bob 1.8s ease-in-out infinite }
.wed-topper { transform-box: view-box; transform-origin: 32px 20.4px; animation: wed-rock 10s linear infinite }
.wed-rays { animation: wed-rays 10s ease-out infinite }
.wed-rise { transform-box: view-box; transform-origin: 32px 8px; animation: wed-rise 10s ease-out infinite }
.wed-sparkle { transform-box: fill-box; transform-origin: 50% 50%; animation: wed-sparkle 1.6s ease-in-out infinite }
}
@keyframes wed-flap { 0%, 100% { transform: none } 50% { transform: scaleY(-0.55) } }
@keyframes wed-sway { 0%, 100% { transform: none } 50% { transform: scaleY(0.82) } }
@keyframes wed-bob { 0%, 100% { transform: none } 50% { transform: translateY(-4.3px) } }
@keyframes wed-rock { 0%, 54% { transform: none } 56% { transform: rotate(-10deg) } 58.5% { transform: rotate(9deg) } 61% { transform: rotate(-6deg) } 63.5% { transform: rotate(4deg) } 66% { transform: rotate(-2deg) } 68%, 100% { transform: none } }
@keyframes wed-rays { 0%, 55% { opacity: 0 } 57% { opacity: 1 } 66%, 100% { opacity: 0 } }
@keyframes wed-rise { 0%, 56%, 100% { opacity: 0; transform: scale(0.4) } 60% { opacity: 1; transform: translateY(-1px) scale(1) } 72% { opacity: 1; transform: translateY(-4px) scale(1) } 78% { opacity: 0; transform: translateY(-5px) scale(1.1) } 79% { opacity: 0; transform: scale(0.4) } }
@keyframes wed-sparkle { 0%, 100% { transform: scale(0.7); opacity: 0.6 } 50% { transform: scale(1.15); opacity: 1 } }`}</style>
);

const heartPath = (x: number, y: number, r: number) =>
  `M${x} ${y + r * 0.9} C${x - r * 1.5} ${y - r * 0.1} ${x - r * 0.9} ${y - r * 1.2} ${x} ${y - r * 0.45} C${x + r * 0.9} ${y - r * 1.2} ${x + r * 1.5} ${y - r * 0.1} ${x} ${y + r * 0.9} Z`;

// A rose seen from above: five outer petals, a cup, and its curl. `r` is its reach.
const rose = (x: number, y: number, r: number, petal: string, deep: string) => (
  <g>
    {[0, 1, 2, 3, 4].map((nth) => {
      const angle = (nth * 2 * Math.PI) / 5 - Math.PI / 2;
      return (
        <circle
          key={nth}
          cx={(x + r * 0.5 * Math.cos(angle)).toFixed(2)}
          cy={(y + r * 0.5 * Math.sin(angle)).toFixed(2)}
          r={(r * 0.52).toFixed(2)}
          fill={petal}
          stroke={deep}
          strokeWidth={Math.max(0.5, r * 0.07).toFixed(2)}
        />
      );
    })}
    <circle cx={x} cy={y} r={(r * 0.52).toFixed(2)} fill={petal} stroke={deep} strokeWidth={Math.max(0.5, r * 0.07).toFixed(2)} />
    <path
      d={`M${x - r * 0.28} ${y + r * 0.05} C${x - r * 0.28} ${y - r * 0.32} ${x + r * 0.3} ${y - r * 0.32} ${x + r * 0.3} ${y + r * 0.02} C${x + r * 0.3} ${y + r * 0.26} ${x - r * 0.06} ${y + r * 0.3} ${x - r * 0.06} ${y + r * 0.06}`}
      stroke={deep}
      strokeWidth={Math.max(0.6, r * 0.09).toFixed(2)}
      fill="none"
      strokeLinecap="round"
    />
  </g>
);

// A pointed leaf from (x, y), pointing at `angle` degrees, `size` long.
const leaf = (x: number, y: number, angle: number, size: number, fill = SAGE, edge = SAGE_DEEP) => (
  <path
    d={`M0 0 C${size * 0.3} ${-size * 0.32} ${size * 0.72} ${-size * 0.3} ${size} 0 C${size * 0.72} ${size * 0.3} ${size * 0.3} ${size * 0.32} 0 0 Z`}
    fill={fill}
    stroke={edge}
    strokeWidth="0.8"
    transform={`translate(${x} ${y}) rotate(${angle})`}
  />
);

// ---- What falls ----

const petal = (fill: string, edge: string, tilt: number) => (
  <g transform={`rotate(${tilt} 32 32)`}>
    <path
      d="M32 9 C36 6 44 7 49 13 C56 22 54 38 46 48 C41 54 35 58 32 58 C29 58 23 54 18 48 C10 38 8 22 15 13 C20 7 28 6 32 9 Z"
      fill={fill}
      stroke={edge}
      strokeWidth="1.6"
    />
    <path d="M32 14 C30 26 30 40 32 52" stroke={edge} strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.6" />
    <path d="M21 20 C18 26 18 33 20 38" stroke={WHITE} strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.55" />
  </g>
);
export const petalBlush = petal(BLUSH, BLUSH_DEEP, -24);
export const petalRose = petal(ROSE, ROSE_DEEP, 30);
export const petalIvory = petal(IVORY, IVORY_EDGE, 12);

// Two gold bands, one through the other, and a diamond on the second.
export const goldRings = (
  <>
    <circle cx="24" cy="38" r="13" fill="none" stroke={GOLD_DEEP} strokeWidth="6" />
    <circle cx="24" cy="38" r="13" fill="none" stroke={GOLD} strokeWidth="4" />
    <circle cx="40" cy="34" r="13" fill="none" stroke={GOLD_DEEP} strokeWidth="6" />
    <circle cx="40" cy="34" r="13" fill="none" stroke={GOLD} strokeWidth="4" />
    {/* The first band passes in front of the second here, so they hold each other. */}
    <path d="M35.2 45.2 A13 13 0 0 0 36.9 38.4" fill="none" stroke={GOLD_DEEP} strokeWidth="6" />
    <path d="M35.2 45.2 A13 13 0 0 0 36.9 38.4" fill="none" stroke={GOLD} strokeWidth="4" />
    <path d="M14 30 A12 12 0 0 1 20 26" stroke={GOLD_LIGHT} strokeWidth="1.6" fill="none" strokeLinecap="round" />
    <path d="M30 24 A12 12 0 0 1 36 21.5" stroke={GOLD_LIGHT} strokeWidth="1.6" fill="none" strokeLinecap="round" />
    <path d="M33 15 L36 10 H44 L47 15 L40 23 Z" fill={GEM} stroke={GEM_EDGE} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M33 15 H47 M36 10 L38.6 15 L40 23 M44 10 L41.4 15 L40 23" stroke={GEM_EDGE} strokeWidth="0.8" fill="none" />
    <g className="wed-sparkle">{glint(52, 9, 5)}</g>
  </>
);

// Rice: a handful of grains, each with a rim, so it reads on an ivory card.
const GRAINS: [x: number, y: number, tilt: number][] = [
  [16, 14, 30],
  [31, 10, -20],
  [47, 16, 60],
  [22, 27, -50],
  [39, 26, 15],
  [54, 32, -35],
  [11, 40, 75],
  [27, 42, 25],
  [44, 45, -60],
  [18, 55, 10],
  [35, 57, 40],
  [52, 52, 0],
];
export const rice = (
  <>
    {GRAINS.map(([x, y, tilt]) => (
      <ellipse
        key={`${x} ${y}`}
        cx={x}
        cy={y}
        rx="3.8"
        ry="1.8"
        fill="#fbf3e0"
        stroke="#a88d5c"
        strokeWidth="1.2"
        transform={`rotate(${tilt} ${x} ${y})`}
      />
    ))}
  </>
);

export const ivoryRose = (
  <>
    <path d="M30 42 C28 50 26 56 22 62" stroke={SAGE_DEEP} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    {leaf(28, 48, 200, 16)}
    {leaf(27, 52, -20, 14)}
    {rose(32, 27, 20, IVORY, IVORY_EDGE)}
    <path d="M24 16 C27 14 31 13 34 14" stroke={WHITE} strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.8" />
  </>
);

export const blushRose = (
  <>
    {leaf(30, 38, 140, 18)}
    {leaf(34, 38, 40, 18)}
    {rose(32, 30, 18, BLUSH, BLUSH_DEEP)}
  </>
);

const EUCALYPTUS: [x: number, y: number, r: number, side: 1 | -1][] = [
  [18, 52, 6.4, -1],
  [23, 45, 6.2, 1],
  [28, 38, 5.8, -1],
  [33.6, 31, 5.4, 1],
  [39, 24.6, 5, -1],
  [44.4, 18, 4.4, 1],
  [49, 12, 3.8, -1],
];
export const eucalyptus = (
  <>
    <path d="M14 60 C22 46 32 32 52 8" stroke={SAGE_DARK} strokeWidth="1.8" fill="none" strokeLinecap="round" />
    {EUCALYPTUS.map(([x, y, r, side], nth) => (
      <g key={`${x} ${y}`}>
        <path d={`M${x} ${y} L${x + side * r * 0.8} ${y + side * r * 0.6}`} stroke={SAGE_DARK} strokeWidth="1.1" />
        <circle
          cx={x + side * r * 1.25}
          cy={y + side * r * 0.95}
          r={r}
          fill={nth % 2 ? SAGE : "#bcd2bf"}
          stroke={SAGE_DEEP}
          strokeWidth="1"
        />
        <path
          d={`M${x + side * r * 0.5} ${y + side * r * 0.4} L${x + side * r * 2} ${y + side * r * 1.5}`}
          stroke={SAGE_DEEP}
          strokeWidth="0.6"
          opacity="0.7"
        />
      </g>
    ))}
  </>
);

// A satin bow, its knot at (x, y), `size` 1 for 64 wide.
const bow = (x: number, y: number, size: number, satin = BLUSH, edge = BLUSH_DEEP) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path d="M-2 2 L-12 24 L-7 22 L-5 27 L3 4 Z" fill={satin} stroke={edge} strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M2 2 L12 24 L7 22 L5 27 L-3 4 Z" fill={satin} stroke={edge} strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M0 0 C-8 -14 -24 -12 -22 0 C-20 10 -8 8 0 0 Z" fill={satin} stroke={edge} strokeWidth="1.4" />
    <path d="M0 0 C8 -14 24 -12 22 0 C20 10 8 8 0 0 Z" fill={satin} stroke={edge} strokeWidth="1.4" />
    <path d="M-5 -2 C-10 -7 -16 -7 -17 -2 M5 -2 C10 -7 16 -7 17 -2" stroke={edge} strokeWidth="1" fill="none" opacity="0.7" />
    <rect x="-4.4" y="-4.6" width="8.8" height="9.2" rx="3" fill={satin} stroke={edge} strokeWidth="1.4" />
  </g>
);
export const ribbonBow = bow(32, 26, 1.15);

export const loveLetter = (
  <g transform="rotate(-10 32 32)">
    <rect x="8" y="17" width="48" height="32" rx="3" fill={IVORY} stroke={IVORY_EDGE} strokeWidth="1.6" />
    <path d="M9 47 L26 32 M55 47 L38 32" stroke={IVORY_EDGE} strokeWidth="1.2" fill="none" />
    <path d="M9 18.5 L32 37 L55 18.5" fill={IVORY_DEEP} stroke={IVORY_EDGE} strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M8 21 H56" stroke={GOLD} strokeWidth="1.2" opacity="0.7" />
    <circle cx="32" cy="36" r="6.4" fill={ROSE} stroke={ROSE_DEEP} strokeWidth="1.2" />
    <path d={heartPath(32, 36.4, 3.2)} fill={BLUSH} />
  </g>
);

// A posy: three roses, leaves, and a bow around the stems.
export const bouquet = (
  <>
    <path d="M28 38 L25 58 M32 38 L32 60 M36 38 L39 58" stroke={SAGE_DARK} strokeWidth="2.2" strokeLinecap="round" />
    {leaf(22, 30, 200, 15)}
    {leaf(42, 30, -20, 15)}
    {leaf(26, 36, 150, 12)}
    {leaf(38, 36, 30, 12)}
    {rose(21, 24, 11, BLUSH, BLUSH_DEEP)}
    {rose(43, 24, 11, ROSE, ROSE_DEEP)}
    {rose(32, 17, 12, IVORY, IVORY_EDGE)}
    {rose(32, 32, 8.4, BLUSH, BLUSH_DEEP)}
    {bow(32, 46, 0.5, IVORY, IVORY_EDGE)}
  </>
);

// The ring bearer: a little mouse in a bow tie, with the rings on a pillow.
export const ringBearer = (
  <>
    <path d="M42 54 C52 56 58 50 56 42 C55 38 52 38 52 41" stroke={MOUSE_DEEP} strokeWidth="1.8" fill="none" strokeLinecap="round" />
    <ellipse cx="26" cy="60.5" rx="5" ry="2.2" fill={MOUSE_DEEP} />
    <ellipse cx="38" cy="60.5" rx="5" ry="2.2" fill={MOUSE_DEEP} />
    <path
      d="M32 33 C42 33 46 42 45 50 C44 57 39 60 32 60 C25 60 20 57 19 50 C18 42 22 33 32 33 Z"
      fill={MOUSE}
      stroke={MOUSE_DEEP}
      strokeWidth="1"
    />
    <circle cx="20" cy="12" r="7.6" fill={MOUSE} stroke={MOUSE_DEEP} strokeWidth="1" />
    <circle cx="44" cy="12" r="7.6" fill={MOUSE} stroke={MOUSE_DEEP} strokeWidth="1" />
    <circle cx="20.6" cy="12.6" r="4.6" fill={BLUSH} />
    <circle cx="43.4" cy="12.6" r="4.6" fill={BLUSH} />
    <path
      d="M32 11 C41 11 46 17 46 24 C46 31 40 35 32 35 C24 35 18 31 18 24 C18 17 23 11 32 11 Z"
      fill={MOUSE}
      stroke={MOUSE_DEEP}
      strokeWidth="1"
    />
    {eyes(27, 37, 23)}
    <ellipse cx="32" cy="28.6" rx="2" ry="1.6" fill={ROSE} />
    <ellipse cx="23.6" cy="28.4" rx="2.4" ry="1.4" fill={BLUSH_DEEP} opacity="0.7" />
    <ellipse cx="40.4" cy="28.4" rx="2.4" ry="1.4" fill={BLUSH_DEEP} opacity="0.7" />
    <path d="M27 29 L18 28 M27 30.6 L18.6 32 M37 29 L46 28 M37 30.6 L45.4 32" stroke={MOUSE_DEEP} strokeWidth="0.7" strokeLinecap="round" />
    <path d="M32 36.6 L26.4 33.6 L26.4 39.6 Z M32 36.6 L37.6 33.6 L37.6 39.6 Z" fill={SAGE_DEEP} />
    <circle cx="32" cy="36.6" r="1.6" fill={SAGE_DARK} />
    <path
      d="M17 45 C24 43 40 43 47 45 C48.6 48 48.6 51 47 54 C40 52.4 24 52.4 17 54 C15.4 51 15.4 48 17 45 Z"
      fill={BLUSH}
      stroke={ROSE_DEEP}
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
    <path d="M20 47 C28 45.4 36 45.4 44 47" stroke={WHITE} strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.6" />
    {[
      [16.4, 44.6],
      [47.6, 44.6],
      [16.4, 54.4],
      [47.6, 54.4],
    ].map(([x, y]) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r="1.5" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="0.5" />
    ))}
    <ellipse cx="28.4" cy="47" rx="4.4" ry="2.2" fill="none" stroke={GOLD} strokeWidth="1.8" />
    <ellipse cx="35.6" cy="47" rx="4.4" ry="2.2" fill="none" stroke={GOLD} strokeWidth="1.8" />
    <ellipse cx="20" cy="50" rx="3" ry="2.6" fill={MOUSE} stroke={MOUSE_DEEP} strokeWidth="0.8" />
    <ellipse cx="44" cy="50" rx="3" ry="2.6" fill={MOUSE} stroke={MOUSE_DEEP} strokeWidth="0.8" />
  </>
);

export const diamondRing = (
  <>
    <ellipse cx="32" cy="42" rx="15" ry="13" fill="none" stroke={GOLD_DEEP} strokeWidth="6" />
    <ellipse cx="32" cy="42" rx="15" ry="13" fill="none" stroke={GOLD} strokeWidth="4" />
    <path d="M20 37 A13 11 0 0 1 26 31" stroke={GOLD_LIGHT} strokeWidth="1.6" fill="none" strokeLinecap="round" />
    <path d="M27 28 L28.5 25 H35.5 L37 28 Z" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="1" />
    <path d="M22 18 L26.5 11 H37.5 L42 18 L32 29 Z" fill={GEM} stroke={GEM_EDGE} strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M22 18 H42 M26.5 11 L29.6 18 L32 29 M37.5 11 L34.4 18 L32 29" stroke={GEM_EDGE} strokeWidth="0.9" fill="none" />
    <path d="M27 13 L25 16.6" stroke={WHITE} strokeWidth="1.6" strokeLinecap="round" />
    <g className="wed-sparkle">{glint(48, 10, 5.6)}</g>
    {glint(14, 22, 3, GOLD_LIGHT)}
  </>
);

export const blushHeart = (
  <>
    <path d={heartPath(32, 31, 22)} fill={BLUSH} stroke={BLUSH_DEEP} strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M17 23 C18 19 21 17 25 17" stroke={WHITE} strokeWidth="2.6" fill="none" strokeLinecap="round" opacity="0.7" />
  </>
);

// ---- The doves ----

// One dove side on, flying right, its body about (0, 0): from its tail at x = -46 to its beak at x = 35. Its wing beats
// from the shoulder at (0, -5). It carries in its beak (`beak`) or in its feet (`feet`): the grip is at the tip of its
// beak, (35, -7), or at its feet, (6, 15).
const flyingDove = (carries: "beak" | "feet", late: boolean) => {
  const wing = late ? "wed-wing wed-wing-late" : "wed-wing";
  return (
    <>
      <g className={wing}>
        <path
          d="M0 -5 C-4 -20 -10 -30 -22 -34 C-20 -28 -22 -24 -24 -22 C-28 -24 -34 -23 -36 -20 C-26 -14 -14 -8 -2 -2 Z"
          fill={DOVE_SHADE}
          stroke={DOVE_EDGE}
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </g>
      <path
        d="M-22 1 C-30 -4 -39 -7 -45 -5 C-48 -2 -48 1 -46 3 C-48 5 -48 9 -45 11 C-39 12 -30 10 -22 7 Z"
        fill={DOVE}
        stroke={DOVE_EDGE}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path d="M-28 2 C-34 0 -40 -1 -44 -1 M-28 5 C-34 6 -40 7 -44 8" stroke={DOVE_EDGE} strokeWidth="0.7" fill="none" />
      <path
        d="M-27 4 C-20 -5 -6 -9 8 -8 C14 -10 18 -13 22 -13 C28 -13 31 -10 31 -7 L26 -4 C24 4 14 10 0 10 C-12 10 -21 8 -27 4 Z"
        fill={DOVE}
        stroke={DOVE_EDGE}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path className={carries === "beak" ? "wed-grip" : undefined} d="M28.4 -9.4 L35 -7 L28.4 -5 Z" fill={BEAK} />
      <circle cx="23.6" cy="-9.6" r="1.6" fill={INK} />
      <circle cx="24.1" cy="-10.1" r="0.55" fill={WHITE} />
      <ellipse cx="22" cy="-5.6" rx="1.8" ry="1.1" fill={BLUSH} />
      {carries === "feet" ? (
        <path className="wed-grip" d="M2 9 L4.5 16.4 L8.5 16.4 L7 9 Z" fill={FEET} />
      ) : (
        <path d="M2 9.4 L-4 12 L-1 9 Z" fill={FEET} />
      )}
      <g className={wing}>
        <path
          d="M2 -4 C-2 -24 -12 -36 -30 -40 C-26 -34 -26 -29 -28 -26 C-34 -28 -40 -27 -44 -24 C-36 -18 -26 -12 -18 -10 C-24 -9 -28 -7 -30 -5 C-18 -2 -6 -1 4 -1 Z"
          fill={DOVE}
          stroke={DOVE_EDGE}
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <path d="M-6 -12 C-14 -20 -20 -26 -28 -30 M-10 -8 C-20 -13 -28 -18 -38 -22" stroke={DOVE_EDGE} strokeWidth="0.7" fill="none" />
      </g>
    </>
  );
};

// The ribbon hangs from the back dove's beak, at (172, 56), to the front dove's feet, at (238, 56). Both grips are at
// one height, so the swag sways about the line between them and its ends stay where the doves hold it.
const SWAG = "M172 56 C180 74 195 80 205 80 C215 80 230 74 238 56";
export const DOVES_BOX = "0 0 300 90";
export const doves = (
  <>
    {moves}
    <g transform="translate(140 62.6) scale(0.95)">{flyingDove("beak", true)}</g>
    <g className="wed-swag">
      <path className="wed-ribbon" d={SWAG} stroke={ROSE_DEEP} strokeWidth="4.6" fill="none" strokeLinecap="round" />
      <path d={SWAG} stroke={ROSE} strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M182 66 C190 74 197 77 205 77" stroke={BLUSH} strokeWidth="1" fill="none" strokeLinecap="round" opacity="0.8" />
    </g>
    <g className="wed-bow">{bow(205, 80, 0.36, BLUSH, ROSE_DEEP)}</g>
    <g transform="translate(232 41)">{flyingDove("feet", false)}</g>
    <g className="wed-sparkle">{glint(276, 20, 5, GOLD_LIGHT)}</g>
    {glint(286, 38, 3)}
    {glint(90, 30, 3.4, GOLD_LIGHT)}
  </>
);

// One dove sitting on the branch, facing right, its feet at (20, 53). The pair is this one and its mirror, beak to beak.
const sittingDove = (
  <g className="wed-lean">
    <path
      d="M10 44 C6 48 3 51 2 55 C4 56.4 6 57 8 56.6 C9 55 11 53 12.6 51.6 Z"
      fill={DOVE}
      stroke={DOVE_EDGE}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path
      d="M8 46 C6 36 12 30 20 29 C21 24 23.6 20 27.4 20 C30.6 20 32 22.6 32 25.6 L30.6 28 C32 34 31 42 26 48 C21 53 12 52 8 46 Z"
      fill={DOVE}
      stroke={DOVE_EDGE}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M29.4 26.2 L32 27.8 L29.6 29.4 Z" fill={BEAK} />
    {eyes(27.2, 27.2, 24.2, 1.5)}
    <ellipse cx="25.6" cy="28" rx="1.8" ry="1.1" fill={BLUSH} />
    <path
      d="M11 38 C14 32 22 31 27 36 C28 41 24 47 18 49 C14 50 10 49 8 46 C8 43 9 40 11 38 Z"
      fill={DOVE_SHADE}
      stroke={DOVE_EDGE}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M14 40 C18 38 22 39 24 41 M12 44 C16 43 20 44 22 46" stroke={DOVE_EDGE} strokeWidth="0.7" fill="none" />
    <path d="M18 50 L17 54 M22 50 L22 54" stroke={FEET} strokeWidth="1.8" strokeLinecap="round" />
  </g>
);

// Beside "Thank you", in the welcome, and in the link's picture: two doves on a sprig, beak to beak, and a heart.
export const twoDoves = (
  <>
    <path d="M2 55 C16 52 34 53 62 56" stroke={SAGE_DARK} strokeWidth="2" fill="none" strokeLinecap="round" />
    {leaf(10, 54, 160, 9)}
    {leaf(50, 55, 20, 9)}
    {leaf(32, 54, 70, 7)}
    {leaf(56, 55.6, -40, 7)}
    {sittingDove}
    <g transform="translate(64 0) scale(-1 1)">{sittingDove}</g>
    <g className="wed-heart">
      <path d={heartPath(32, 12, 6.4)} fill={ROSE} stroke={ROSE_DEEP} strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M27 8.6 C28 7.4 29.4 7 30.6 7.2" stroke={WHITE} strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.7" />
    </g>
  </>
);

// ---- The cake in the corner: three tiers, roses down its side, and two gold rings on top. ----

const scallops = (from: number, to: number, y: number, colour: string) => {
  const count = Math.round((to - from) / 4);
  const step = (to - from) / count;
  return (
    <path
      d={`M${from} ${y} ${Array.from({ length: count }, () => `q${(step / 2).toFixed(2)} 2.6 ${step.toFixed(2)} 0`).join(" ")}`}
      stroke={colour}
      strokeWidth="1.3"
      fill="none"
      strokeLinecap="round"
    />
  );
};
const pearls = (from: number, to: number, y: number) => (
  <>
    {Array.from({ length: Math.round((to - from) / 3.2) + 1 }, (_, nth) => {
      const x = from + nth * 3.2;
      return x <= to ? <circle key={x} cx={x.toFixed(1)} cy={y} r="0.75" fill={IVORY_EDGE} /> : null;
    })}
  </>
);
const tier = (left: number, right: number, top: number, bottom: number) => (
  <>
    <rect x={left} y={top} width={right - left} height={bottom - top} rx="1.2" fill={IVORY} stroke={IVORY_EDGE} strokeWidth="1" />
    <rect x={right - 5} y={top + 1} width="4" height={bottom - top - 2} fill={IVORY_DEEP} opacity="0.55" />
    <rect x={left + 2} y={top + 2} width="2.2" height={bottom - top - 4} rx="1" fill={WHITE} opacity="0.9" />
  </>
);

export const cake = (
  <>
    {moves}
    <path d="M27 62 L37 62 L39 64 L25 64 Z" fill={GOLD_DEEP} />
    <ellipse cx="32" cy="60.6" rx="27" ry="2.4" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="1" />
    {tier(10, 54, 44, 60)}
    {scallops(10, 54, 44.6, SAGE_DEEP)}
    {pearls(11.6, 52.4, 57.6)}
    {tier(16, 48, 31.4, 44)}
    <rect x="16" y="38.6" width="32" height="2.8" fill={BLUSH} />
    <path d="M16 41.4 H48" stroke={BLUSH_DEEP} strokeWidth="0.6" />
    {scallops(16, 48, 32, SAGE_DEEP)}
    <rect className="wed-top-tier" x="22" y="20.4" width="20" height="11" rx="1.2" fill={IVORY} stroke={IVORY_EDGE} strokeWidth="1" />
    <rect x="37" y="21.4" width="4" height="9" fill={IVORY_DEEP} opacity="0.55" />
    {scallops(22, 42, 21, SAGE_DEEP)}
    {pearls(23.6, 40.4, 29.2)}
    {leaf(25, 23, 200, 7)}
    {leaf(26, 25, 120, 6)}
    {rose(26.6, 22.6, 4, BLUSH, BLUSH_DEEP)}
    {leaf(44, 34, -30, 7)}
    {leaf(44, 37, 60, 6)}
    {rose(44.6, 33.6, 4.6, ROSE, ROSE_DEEP)}
    {rose(48.2, 38.6, 3.4, IVORY, IVORY_EDGE)}
    {leaf(51, 47, -20, 8)}
    {leaf(50, 50, 70, 7)}
    {rose(51, 47.4, 5, BLUSH, BLUSH_DEEP)}
    {rose(54.6, 52.4, 3.4, ROSE, ROSE_DEEP)}
    {leaf(14, 58, 200, 6)}
    {rose(13, 56, 3.2, IVORY, IVORY_EDGE)}
    <g className="wed-rays" opacity="0" stroke={GOLD} strokeWidth="1.6" strokeLinecap="round">
      <path d="M21 9 L18 7 M20 15 H16.4 M43 9 L46 7 M44 15 H47.6 M24 3.6 L22.6 1.4 M40 3.6 L41.4 1.4" />
    </g>
    <g className="wed-rise" opacity="0">
      <path d={heartPath(32, 6.6, 2.8)} fill={ROSE} stroke={ROSE_DEEP} strokeWidth="0.6" />
    </g>
    {/* The rings stand on the top tier, so they rock about their foot and never leave the cake. */}
    <g className="wed-topper">
      <circle cx="29.2" cy="15.4" r="4.4" fill="none" stroke={GOLD_DEEP} strokeWidth="2.2" />
      <circle cx="29.2" cy="15.4" r="4.4" fill="none" stroke={GOLD} strokeWidth="1.3" />
      <circle cx="34.8" cy="15.4" r="4.4" fill="none" stroke={GOLD_DEEP} strokeWidth="2.2" />
      <circle cx="34.8" cy="15.4" r="4.4" fill="none" stroke={GOLD} strokeWidth="1.3" />
      <path d="M33.6 11.2 A4.4 4.4 0 0 1 33.6 19.6" fill="none" stroke={GOLD} strokeWidth="1.3" />
      <path d="M33.4 10.6 L34.8 8.6 L36.2 10.6 L34.8 12 Z" fill={GEM} stroke={GEM_EDGE} strokeWidth="0.5" />
    </g>
  </>
);

// ---- The eight small ones: petals, with a gold ring as the fourth and a heart as the eighth. ----

const smallPetal = (key: string, fill: string, tilt: number) => (
  <path
    key={key}
    d="M32 12 C40 8 50 18 48 32 C46 44 38 52 32 54 C26 52 18 44 16 32 C14 18 24 8 32 12 Z"
    fill={fill}
    transform={`rotate(${tilt} 32 32)`}
  />
);
export const small: ReactNode[] = [
  smallPetal("a", BLUSH, -30),
  smallPetal("b", IVORY_DEEP, 20),
  smallPetal("c", ROSE, 60),
  <circle key="d" cx="32" cy="32" r="18" fill="none" stroke={GOLD} strokeWidth="7" />,
  smallPetal("e", SAGE, -60),
  smallPetal("f", BLUSH_DEEP, 40),
  <ellipse key="g" cx="32" cy="32" rx="20" ry="9" fill={IVORY_DEEP} transform="rotate(-30 32 32)" />,
  <path key="h" d={heartPath(32, 30, 24)} fill={BLUSH} />,
];
