import type { ReactNode } from "react";
import { eyes, glint, heartPath } from "../../drawing";

// A frog in a green hat floats across in a rainbow balloon. Shamrocks and gold coins fall, a ladybug finds a lucky
// clover, and the pot of gold in the corner, where the rainbow ends, flips a coin into the air now and then.

const LEAF_LIGHT = "#a5dc7f";
const LEAF = "#5cb85c";
const LEAF_DEEP = "#2e7d32";
const LEAF_DARK = "#1b5e20";
const GOLD = "#f4c430";
const GOLD_DEEP = "#b07d0c";
const GOLD_LIGHT = "#fff2a8";
const POT = "#30363b";
const POT_EDGE = "#5d6870";
const POT_SHINE = "#8a959e";
const RAINBOW = ["#e8483f", "#f59a2f", "#f7d43c", "#53b54f", "#3d8fd8", "#8b5cc9"];
const CLOUD = "#ffffff";
const CLOUD_EDGE = "#b8c4d0";
const FROG = "#7fcb5b";
const FROG_DEEP = "#3d8b39";
const FROG_BELLY = "#e4f5c6";
const CHEEK = "#f6a3a3";
const HAT = "#1f7a44";
const HAT_DEEP = "#0e4a28";
const WICKER = "#d29a5b";
const WICKER_DEEP = "#8c5a2a";
const ROPE = "#7a5532";
const LADYBUG = "#e53935";
const INK = "#2c2a33";
const WHITE = "#ffffff";

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, and each loop ends as it starts. The pot's
// moves share one turn of 10 s: a little past half of it, the coin on top of the heap hops up, spins, and lands where it
// stood, and gold rays flash at its height.
const moves = (
  <style>{`@media (prefers-reduced-motion: no-preference) {
.sp-basket { transform-box: view-box; transform-origin: 60px 65px; animation: sp-sway 3.6s ease-in-out infinite }
.sp-wave { transform-box: view-box; transform-origin: 66px 92px; animation: sp-wave 0.9s ease-in-out infinite }
.sp-hop { transform-box: view-box; transform-origin: 44px 31px; animation: sp-hop 10s infinite }
.sp-spin { transform-box: view-box; transform-origin: 44px 27px; animation: sp-spin 10s linear infinite }
.sp-rays { animation: sp-rays 10s ease-out infinite }
.sp-sparkle { transform-box: fill-box; transform-origin: 50% 50%; animation: sp-sparkle 1.6s ease-in-out infinite }
.sp-sparkle-late { animation-delay: -0.8s }
}
@keyframes sp-sway { 0%, 100% { transform: none } 25% { transform: rotate(4deg) } 75% { transform: rotate(-4deg) } }
@keyframes sp-wave { 0%, 100% { transform: none } 50% { transform: rotate(-22deg) } }
@keyframes sp-hop { 0%, 54%, 62%, 66%, 100% { transform: none; animation-timing-function: ease-out } 58% { transform: translateY(-19px); animation-timing-function: ease-in } 64% { transform: translateY(-3px); animation-timing-function: ease-in } }
@keyframes sp-spin { 0%, 54% { transform: none } 56% { transform: scaleX(-1) } 58% { transform: none } 60% { transform: scaleX(-1) } 62%, 100% { transform: none } }
@keyframes sp-rays { 0%, 56% { opacity: 0 } 58% { opacity: 1 } 64%, 100% { opacity: 0 } }
@keyframes sp-sparkle { 0%, 100% { transform: scale(0.7); opacity: 0.6 } 50% { transform: scale(1.15); opacity: 1 } }`}</style>
);

// ---- Shapes the look draws more than once ----

// A shamrock about (x, y): three heart leaves, their points at its middle, and a curled stem. `r` is a leaf's size.
const shamrock = (x: number, y: number, r: number, fill = LEAF, edge = LEAF_DEEP, tilt = 0) => (
  <g transform={`translate(${x} ${y}) rotate(${tilt})`}>
    <path
      d={`M0 ${r * 0.3} C${r * 0.2} ${r * 1.2} ${r * 0.1} ${r * 1.9} ${-r * 0.5} ${r * 2.4}`}
      stroke={edge}
      strokeWidth={r * 0.32}
      fill="none"
      strokeLinecap="round"
    />
    {[0, 120, 240].map((turn) => (
      <path
        key={turn}
        d={heartPath(0, -r * 0.92, r)}
        transform={`rotate(${turn})`}
        fill={fill}
        stroke={edge}
        strokeWidth={Math.max(0.6, r * 0.12)}
        strokeLinejoin="round"
      />
    ))}
    {[0, 120, 240].map((turn) => (
      <path
        key={turn}
        d={`M0 0 L0 ${-r * 1.2}`}
        transform={`rotate(${turn})`}
        stroke={edge}
        strokeWidth={Math.max(0.4, r * 0.07)}
        opacity="0.55"
      />
    ))}
  </g>
);

// A four-leaf clover: the lucky one.
const clover = (x: number, y: number, r: number, tilt = 0) => (
  <g transform={`translate(${x} ${y}) rotate(${tilt})`}>
    <path
      d={`M0 ${r * 0.3} C${r * 0.4} ${r * 1.3} ${r * 0.2} ${r * 2} ${-r * 0.4} ${r * 2.5}`}
      stroke={LEAF_DARK}
      strokeWidth={r * 0.3}
      fill="none"
      strokeLinecap="round"
    />
    {[45, 135, 225, 315].map((turn) => (
      <path
        key={turn}
        d={heartPath(0, -r * 0.92, r)}
        transform={`rotate(${turn})`}
        fill={LEAF}
        stroke={LEAF_DARK}
        strokeWidth={Math.max(0.6, r * 0.12)}
        strokeLinejoin="round"
      />
    ))}
    <circle r={r * 0.22} fill={LEAF_LIGHT} />
  </g>
);

// A gold coin face on, with a shamrock struck on it.
const coin = (x: number, y: number, r: number) => (
  <g>
    <circle cx={x} cy={y} r={r} fill={GOLD} stroke={GOLD_DEEP} strokeWidth={Math.max(0.8, r * 0.1)} />
    <circle cx={x} cy={y} r={r * 0.74} fill="none" stroke={GOLD_DEEP} strokeWidth={Math.max(0.5, r * 0.05)} opacity="0.7" />
    {shamrock(x, y - r * 0.08, r * 0.24, GOLD_DEEP, GOLD_DEEP)}
    <path
      d={`M${x - r * 0.62} ${y - r * 0.2} A${r * 0.66} ${r * 0.66} 0 0 1 ${x - r * 0.12} ${y - r * 0.64}`}
      stroke={GOLD_LIGHT}
      strokeWidth={Math.max(0.6, r * 0.1)}
      fill="none"
      strokeLinecap="round"
    />
  </g>
);

// A puffy cloud, its flat foot from (x - w/2) to (x + w/2) at y.
const cloud = (x: number, y: number, w: number) => (
  <path
    d={`M${x - w / 2} ${y} C${x - w * 0.62} ${y - w * 0.26} ${x - w * 0.3} ${y - w * 0.36} ${x - w * 0.18} ${y - w * 0.22} C${x - w * 0.12} ${y - w * 0.54} ${x + w * 0.3} ${y - w * 0.52} ${x + w * 0.24} ${y - w * 0.2} C${x + w * 0.44} ${y - w * 0.3} ${x + w * 0.62} ${y - w * 0.1} ${x + w / 2} ${y} Z`}
    fill={CLOUD}
    stroke={CLOUD_EDGE}
    strokeWidth="1.2"
    strokeLinejoin="round"
  />
);

// A soft round hat, green, with a gold band and a shamrock tucked in it. Its brim's middle is at (x, y).
const hat = (x: number, y: number, size: number, tilt: number) => (
  <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${size})`}>
    <ellipse cx="0" cy="0" rx="12" ry="3" fill={HAT} stroke={HAT_DEEP} strokeWidth="1" />
    <path d="M-8 -0.5 C-8.5 -6 -6 -11 0 -11 C6 -11 8.5 -6 8 -0.5 C4 0.8 -4 0.8 -8 -0.5 Z" fill={HAT} stroke={HAT_DEEP} strokeWidth="1" />
    <path d="M-8.1 -2.4 C-4 -1.2 4 -1.2 8.1 -2.4 L8.2 -4.4 C4 -3.2 -4 -3.2 -8.2 -4.4 Z" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="0.5" />
    <path d="M-4 -9 C-2.6 -10 -1 -10.3 0.6 -10.2" stroke={WHITE} strokeWidth="0.9" fill="none" strokeLinecap="round" opacity="0.45" />
    {shamrock(5.2, -6.2, 1.9, LEAF_LIGHT, LEAF_DARK, 20)}
  </g>
);

// ---- What falls ----

export const shamrockGreen = shamrock(32, 28, 13, LEAF, LEAF_DEEP, -12);
export const shamrockLight = shamrock(32, 28, 12, LEAF_LIGHT, LEAF_DEEP, 18);
export const shamrockDeep = shamrock(32, 28, 12.5, "#3a9a45", LEAF_DARK, 6);

export const goldCoin = (
  <>
    {coin(32, 32, 22)}
    <g className="sp-sparkle">{glint(52, 10, 5)}</g>
  </>
);

// Three coins, as they tumble.
export const coins = (
  <>
    <g transform="rotate(-20 20 40)">
      <ellipse cx="20" cy="40" rx="13" ry="7" fill={GOLD_DEEP} />
      <ellipse cx="20" cy="38" rx="13" ry="7" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="1.2" />
      <ellipse cx="20" cy="38" rx="9" ry="4.6" fill="none" stroke={GOLD_DEEP} strokeWidth="0.8" opacity="0.7" />
    </g>
    {coin(42, 24, 13)}
    <g transform="rotate(25 44 50)">
      <rect x="31" y="47" width="26" height="6" rx="3" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="1.2" />
      <path d="M35 47 V53 M39 47 V53 M43 47 V53 M47 47 V53 M51 47 V53" stroke={GOLD_DEEP} strokeWidth="0.7" />
    </g>
  </>
);

export const fourLeaf = (
  <>
    {clover(32, 26, 11, -14)}
    <g className="sp-sparkle">{glint(52, 12, 5, GOLD_LIGHT)}</g>
    {glint(12, 14, 3, WHITE)}
  </>
);

// A gold horseshoe, its ends up, so the luck stays in.
export const horseshoe = (
  <>
    <path d="M17 12 C14 30 16 50 32 54 C48 50 50 30 47 12" stroke={GOLD_DEEP} strokeWidth="13" fill="none" strokeLinecap="round" />
    <path d="M17 12 C14 30 16 50 32 54 C48 50 50 30 47 12" stroke={GOLD} strokeWidth="10" fill="none" strokeLinecap="round" />
    <path d="M14.6 18 C13.6 30 15.6 42 22 48" stroke={GOLD_LIGHT} strokeWidth="2" fill="none" strokeLinecap="round" />
    {[
      [16.6, 16],
      [16.4, 28],
      [19.6, 40],
      [47.4, 16],
      [47.6, 28],
      [44.4, 40],
    ].map(([x, y]) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r="1.6" fill={GOLD_DEEP} />
    ))}
    <g className="sp-sparkle">{glint(56, 10, 4.6)}</g>
  </>
);

// A little rainbow between two clouds.
export const rainbow = (
  <>
    {RAINBOW.map((band, nth) => (
      <path
        key={band}
        d={`M${10 + nth * 2.6} 46 A${22 - nth * 2.6} ${22 - nth * 2.6} 0 0 1 ${54 - nth * 2.6} 46`}
        stroke={band}
        strokeWidth="2.8"
        fill="none"
      />
    ))}
    {cloud(14, 50, 22)}
    {cloud(50, 50, 22)}
  </>
);

export const greenHat = <>{hat(32, 44, 2.1, -8)}</>;

// A rosette of green ribbon, with a shamrock in the middle and two tails.
export const rosette = (
  <>
    <path d="M27 38 L20 60 L25 57 L28 61 L32 40 Z" fill={LEAF_DEEP} stroke={LEAF_DARK} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M37 38 L44 60 L39 57 L36 61 L32 40 Z" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    {Array.from({ length: 12 }, (_, nth) => nth * 30).map((turn) => (
      <ellipse
        key={turn}
        cx="32"
        cy="13"
        rx="5.6"
        ry="9"
        fill={turn % 60 ? LEAF : LEAF_DEEP}
        stroke={LEAF_DARK}
        strokeWidth="0.8"
        transform={`rotate(${turn} 32 27)`}
      />
    ))}
    <circle cx="32" cy="27" r="10" fill={WHITE} stroke={LEAF_DARK} strokeWidth="1.2" />
    {shamrock(32, 26, 4.2, LEAF, LEAF_DEEP)}
  </>
);

// A ladybug on a clover leaf: she found a lucky one.
export const ladybug = (
  <>
    {clover(30, 36, 11, 8)}
    <g transform="rotate(-18 33 26)">
      <ellipse cx="33" cy="16.6" rx="5.4" ry="4.4" fill={INK} />
      <path
        d="M30 13.4 C28.6 9 26 8 24.4 8.6 M36 13.4 C37.4 9 40 8 41.6 8.6"
        stroke={INK}
        strokeWidth="1.1"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx="24.4" cy="8.6" r="1.3" fill={INK} />
      <circle cx="41.6" cy="8.6" r="1.3" fill={INK} />
      <ellipse cx="33" cy="28" rx="11" ry="12" fill={LADYBUG} stroke={INK} strokeWidth="1.4" />
      <path d="M33 16 V40" stroke={INK} strokeWidth="1.4" />
      {[
        [27.6, 23],
        [38.4, 23],
        [26.6, 31],
        [39.4, 31],
        [30, 37],
        [36, 37],
      ].map(([x, y]) => (
        <circle key={`${x} ${y}`} cx={x} cy={y} r="2" fill={INK} />
      ))}
      <path d="M26 20 C27 18 29 17 30.6 17" stroke={WHITE} strokeWidth="1.4" fill="none" strokeLinecap="round" opacity="0.6" />
      {eyes(31, 35, 15.8, 1.1, WHITE)}
    </g>
  </>
);

export const sparkles = (
  <>
    <g className="sp-sparkle">{glint(24, 24, 14, GOLD)}</g>
    <g className="sp-sparkle sp-sparkle-late">{glint(46, 42, 9, GOLD_LIGHT)}</g>
    {glint(48, 16, 4, GOLD)}
    {glint(18, 48, 4, GOLD_LIGHT)}
  </>
);

// ---- The frog ----

// The frog's face, about (x, y): wide, with its eyes on top. `r` 1 is the size beside "Thank you".
const frogFace = (x: number, y: number, r: number) => (
  <g transform={`translate(${x} ${y}) scale(${r})`}>
    <circle cx="-10.5" cy="-7" r="6.4" fill={FROG} stroke={FROG_DEEP} strokeWidth="1" />
    <circle cx="10.5" cy="-7" r="6.4" fill={FROG} stroke={FROG_DEEP} strokeWidth="1" />
    <ellipse cx="0" cy="2" rx="18" ry="10.4" fill={FROG} stroke={FROG_DEEP} strokeWidth="1" />
    <circle cx="-10.5" cy="-7" r="4.4" fill={WHITE} />
    <circle cx="10.5" cy="-7" r="4.4" fill={WHITE} />
    {eyes(-10, 10, -6.6, 2.5)}
    <path d="M-10 4.6 Q0 11.4 10 4.6" stroke={FROG_DEEP} strokeWidth="1.4" fill="none" strokeLinecap="round" />
    <ellipse cx="-14" cy="3.6" rx="2.8" ry="1.7" fill={CHEEK} opacity="0.85" />
    <ellipse cx="14" cy="3.6" rx="2.8" ry="1.7" fill={CHEEK} opacity="0.85" />
    <circle cx="-2" cy="-0.6" r="0.6" fill={FROG_DEEP} />
    <circle cx="2" cy="-0.6" r="0.6" fill={FROG_DEEP} />
  </g>
);

// A foot with three round toes, its heel at (x, y), its toes to the side `side`.
const foot = (x: number, y: number, side: 1 | -1) => (
  <g>
    <path
      d={`M${x} ${y} C${x + side * 4} ${y - 2} ${x + side * 9} ${y - 1} ${x + side * 11} ${y + 1}`}
      stroke={FROG}
      strokeWidth="4"
      fill="none"
      strokeLinecap="round"
    />
    {[-1.6, 0.8, 3].map((dy, nth) => (
      <circle key={dy} cx={x + side * (11 + nth * 0.4)} cy={y + dy - 0.6} r="1.7" fill={FROG} stroke={FROG_DEEP} strokeWidth="0.7" />
    ))}
  </g>
);

// Beside "Thank you", in the welcome, and in the link's picture: the frog sits on a little mound of gold, in its green
// hat, and holds up a four-leaf clover.
export const frog = (
  <>
    <ellipse cx="32" cy="61" rx="22" ry="2.6" fill={GOLD_DEEP} opacity="0.35" />
    {coin(9, 56.6, 4.6)}
    {coin(56, 57, 4.4)}
    {foot(24, 58.4, -1)}
    {foot(40, 58.4, 1)}
    <path d="M14 58 C12 46 20 36 32 36 C44 36 52 46 50 58 C44 61 20 61 14 58 Z" fill={FROG} stroke={FROG_DEEP} strokeWidth="1" />
    <path d="M22 57 C21 49 25 43 32 43 C39 43 43 49 42 57 C38 59 26 59 22 57 Z" fill={FROG_BELLY} />
    <path d="M19 48 C21 52 25 53 28 52" stroke={FROG} strokeWidth="4" fill="none" strokeLinecap="round" />
    <path d="M19 48 C21 52 25 53 28 52" stroke={FROG_DEEP} strokeWidth="0.8" fill="none" strokeLinecap="round" opacity="0.6" />
    <path d="M45 49 C49 46 51 42 51 38" stroke={FROG} strokeWidth="4.2" fill="none" strokeLinecap="round" />
    {clover(52.6, 27, 4.6, 12)}
    <circle cx="51" cy="37.6" r="2.4" fill={FROG} stroke={FROG_DEEP} strokeWidth="0.7" />
    {frogFace(32, 30, 1)}
    {hat(31, 18.4, 0.95, -10)}
  </>
);

// ---- The balloon: a rainbow, from its crown to its mouth, and the frog in the basket. ----

const CROWN = [60, 4];
const WIDEST = 34;
const MOUTH = 7;
// One seam of the balloon, from its crown down to its mouth, a share `t` (-1 to 1) of the way from the middle to its
// left or right edge.
const seam = (t: number) =>
  [
    [CROWN[0] + t * WIDEST * 0.6, CROWN[1]],
    [60 + t * WIDEST, 14],
    [60 + t * WIDEST, 34],
    [60 + t * WIDEST, 50],
    [60 + t * MOUTH * 2.2, 58],
    [60 + t * MOUTH, 64],
  ].map(([x, y]) => `${+x.toFixed(2)} ${y}`);
const gore = (from: number, to: number) => {
  const [a1, a2, a3, a4, a5, a6] = seam(from);
  const [b1, b2, b3, b4, b5, b6] = seam(to);
  return `M${CROWN.join(" ")} C${a1} ${a2} ${a3} C${a4} ${a5} ${a6} L${b6} C${b5} ${b4} ${b3} C${b2} ${b1} ${CROWN.join(" ")} Z`;
};

export const BALLOON_BOX = "0 0 120 120";
export const balloon = (
  <>
    {moves}
    {RAINBOW.map((band, nth) => (
      <path key={band} d={gore(-1 + nth / 3, -1 + (nth + 1) / 3)} fill={band} stroke="#00000033" strokeWidth="0.6" strokeLinejoin="round" />
    ))}
    <path d={gore(-1, 1)} fill="none" stroke="#5a3b1e" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M38 22 C40 14 46 9 53 7" stroke={WHITE} strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.5" />
    <rect className="sp-skirt" x="52" y="63" width="16" height="4" rx="1" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="0.8" />
    <g className="sp-basket">
      <path className="sp-rope" d="M53.5 65 L47 93" stroke={ROPE} strokeWidth="1.2" />
      <path className="sp-rope" d="M66.5 65 L73 93" stroke={ROPE} strokeWidth="1.2" />
      <path d="M57 66 L55 93 M63 66 L65 93" stroke={ROPE} strokeWidth="0.8" opacity="0.7" />
      {frogFace(60, 88, 0.5)}
      {hat(59.6, 80.6, 0.5, -8)}
      <g className="sp-wave">
        <path d="M66 92 C70 90 72 86 72.6 82" stroke={FROG} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        {shamrock(73.4, 77, 2.6, LEAF, LEAF_DARK, 12)}
      </g>
      {coin(50.6, 91, 3.2)}
      {coin(69.4, 91.4, 3)}
      <rect className="sp-rim" x="45" y="92" width="30" height="4" rx="1.5" fill={WICKER_DEEP} />
      <path d="M46.5 96 L49 112 L71 112 L73.5 96 Z" fill={WICKER} stroke={WICKER_DEEP} strokeWidth="1" strokeLinejoin="round" />
      <path
        d="M47.4 101 H72.6 M48.2 106 H71.8 M53 96 L54 112 M60 96 V112 M67 96 L66 112"
        stroke={WICKER_DEEP}
        strokeWidth="0.7"
        opacity="0.8"
      />
    </g>
    <g className="sp-sparkle">{glint(100, 18, 4.6, GOLD_LIGHT)}</g>
    <g className="sp-sparkle sp-sparkle-late">{glint(16, 40, 3.6, GOLD_LIGHT)}</g>
    {glint(104, 50, 2.6)}
  </>
);

// ---- The pot of gold in the corner, where the rainbow ends ----

// The rainbow comes down into a cloud on the left, and its other foot ends in the gold. Each band's left leg runs on
// down to `foot`, where the cloud, drawn over it, covers the band's whole end.
const ARC = { x: 28, y: 44, outer: 26, foot: 53 };
export const pot = (
  <>
    {moves}
    {RAINBOW.map((band, nth) => {
      const r = ARC.outer - nth * 2.2;
      return (
        <path
          key={band}
          className="sp-band"
          d={`M${ARC.x - r} ${ARC.foot} V${ARC.y} A${r} ${r} 0 0 1 ${ARC.x + r} ${ARC.y}`}
          stroke={band}
          strokeWidth="2.4"
          fill="none"
        />
      );
    })}
    <g className="sp-cloud">{cloud(11, 55, 20)}</g>
    <g className="sp-rays" opacity="0" stroke={GOLD} strokeWidth="1.5" strokeLinecap="round">
      <path d="M37 8 L34.6 6 M36 13 H32.6 M51 8 L53.4 6 M52 13 H55.4 M40 3 L39 0.8 M48 3 L49 0.8" />
    </g>
    {/* The coin stands on the top of the heap: it hops up, spins, and lands back where it stood. */}
    <g className="sp-hop">
      <g className="sp-spin">
        <circle className="sp-coin" cx="44" cy="27" r="4" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="1" />
        {shamrock(44, 26.6, 1.1, GOLD_DEEP, GOLD_DEEP)}
        <path d="M41.6 25.6 A2.6 2.6 0 0 1 43.4 24" stroke={GOLD_LIGHT} strokeWidth="0.8" fill="none" strokeLinecap="round" />
      </g>
    </g>
    <path className="sp-heap" d="M30.5 41 C33 35 38 31.4 44 31 C50 31.4 55 35 57.5 41 Z" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="0.9" />
    {[
      [35, 38.6, 3],
      [40.6, 35.6, 3.2],
      [47.6, 35.6, 3.2],
      [53, 38.6, 3],
      [44, 39.4, 3.2],
    ].map(([x, y, r]) => (
      <ellipse key={`${x} ${y}`} cx={x} cy={y} rx={r} ry={r * 0.6} fill={GOLD} stroke={GOLD_DEEP} strokeWidth="0.7" />
    ))}
    <ellipse cx="34" cy="61.4" rx="3" ry="1.8" fill={POT_EDGE} />
    <ellipse cx="54" cy="61.4" rx="3" ry="1.8" fill={POT_EDGE} />
    <path d="M30 42 C27 52 32 60.6 44 60.6 C56 60.6 61 52 58 42 Z" fill={POT} stroke={POT_EDGE} strokeWidth="1" strokeLinejoin="round" />
    <path d="M33 46 C32.4 51 34 55 37 57" stroke={POT_SHINE} strokeWidth="2" fill="none" strokeLinecap="round" />
    <rect x="28" y="39.4" width="32" height="4.6" rx="2.3" fill={POT} stroke={POT_EDGE} strokeWidth="1" />
    <path d="M31 40.8 H48" stroke={POT_SHINE} strokeWidth="1" strokeLinecap="round" />
    <g className="sp-sparkle">{glint(55, 31, 3.2, GOLD_LIGHT)}</g>
    <g className="sp-sparkle sp-sparkle-late">{glint(31.6, 33.6, 2.6, WHITE)}</g>
  </>
);

// ---- The eight small ones: shamrocks, with a coin as the fourth and a heart as the eighth. ----

const smallShamrock = (key: string, fill: string, tilt: number) => (
  <g key={key} transform={`rotate(${tilt} 32 32)`}>
    {[0, 120, 240].map((turn) => (
      <path key={turn} d={heartPath(32, 18, 14)} fill={fill} transform={`rotate(${turn} 32 32)`} />
    ))}
  </g>
);
export const small: ReactNode[] = [
  smallShamrock("a", LEAF, -20),
  smallShamrock("b", LEAF_LIGHT, 30),
  smallShamrock("c", LEAF_DEEP, 0),
  <circle key="d" cx="32" cy="32" r="20" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="4" />,
  smallShamrock("e", LEAF, 50),
  smallShamrock("f", LEAF_LIGHT, -40),
  <ellipse key="g" cx="32" cy="32" rx="22" ry="10" fill={GOLD} transform="rotate(-25 32 32)" />,
  <path key="h" d={heartPath(32, 30, 24)} fill={LEAF} />,
];
