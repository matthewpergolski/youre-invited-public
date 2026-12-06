import type { ReactNode } from "react";
import { eye, eyes, glint, heartPath } from "../../drawing";

// A snail carries its whole house across the page: a little cottage with a lit window, a door with a wreath, and a
// chimney that puffs. Once in each pass the door opens and a heart floats out. Keys, house plants, moving boxes, and
// cosy things fall, and a mouse peeks out of a box. In the corner, a potted plant sits on a moving box, and now and
// then a paw comes out of the box's handle hole and bats the trailing leaf. Beside "Thank you", a cat sits in a box.

const BRICK = "#c4603f";
const BRICK_DEEP = "#6e2c1c";
const BRICK_LIGHT = "#f2c2ad";
const SAGE = "#8fb08a";
const SAGE_DEEP = "#3d5e42";
const SAGE_LIGHT = "#d6e6cf";
const LEAF = "#5f9a5a";
const LEAF_DEEP = "#2f5a32";
const HONEY = "#f2b544";
const HONEY_DEEP = "#8a5a10";
const HONEY_LIGHT = "#fde7b0";
const LINEN = "#fff4e2";
const BOARD = "#d7a46a";
const BOARD_DEEP = "#7d5428";
const BOARD_LIGHT = "#ecc792";
const BOARD_SIDE = "#c48f55";
const TAPE = "#f0dca8";
const LABEL = "#fffaf0";
const SNAIL = "#ecc39a";
const SNAIL_DEEP = "#8c5a3a";
const SNAIL_SOLE = "#d6a273";
const GINGER = "#eb9a52";
const GINGER_DEEP = "#9a5420";
const GINGER_LIGHT = "#fbe0c2";
const COIR = "#d9a35f";
const COIR_DEEP = "#7a4f1f";
const MOUSE = "#b8aeb0";
const MOUSE_DEEP = "#5d5357";
const SMOKE = "#efe6da";
const PINK = "#f4a6a0";
const MARKER = "#4a2a12";
const INK = "#2c2a33";
const WHITE = "#ffffff";

const r = (n: number) => +n.toFixed(2);

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, and each loop ends as it starts. A part
// turns about a point on itself: in the drawing's own units only where no group above it moves or is placed, and
// otherwise by its own box (`fill-box`).
// - The snail walks (the page's waddle). Its eye stalks sway about their roots on its head, the ripples along its foot
//   come and go from its tail to its head, and the chimney puffs. Once in each pass the door swings open on its hinge
//   and a heart floats out and up. That move runs with the pass (`.go`, the page's 9 s `strut` in styles.css), so its
//   9 s must stay the pass's.
// - The corner: the plant's leaves sway about their stems. Once in each 8 s, a paw comes out of the box's handle hole
//   and bats the trailing leaf, and the vine swings on its root at the pot.
// - Beside "Thank you": the cat blinks, flicks its tail, and twitches an ear.
// - Falling: the cocoa steams, and the lamp glows.
const moves = (
  <style>{`.hw-heart, .hw-paw { opacity: 0 }
@media (prefers-reduced-motion: no-preference) {
.hw-stalk-far { transform-box: view-box; transform-origin: 103.5px 44.5px; animation: hw-stalk 2.4s ease-in-out infinite alternate }
.hw-stalk-near { transform-box: view-box; transform-origin: 109.5px 44px; animation: hw-stalk 2s ease-in-out -0.8s infinite alternate-reverse }
.hw-ripple { animation: hw-ripple 1.5s ease-in-out infinite }
.hw-ripple-2 { animation-delay: -1.2s }
.hw-ripple-3 { animation-delay: -0.9s }
.hw-ripple-4 { animation-delay: -0.6s }
.hw-ripple-5 { animation-delay: -0.3s }
.hw-puff { transform-box: fill-box; transform-origin: 50% 50%; animation: hw-puff 3.3s ease-out infinite }
.hw-puff-2 { animation-delay: -1.1s }
.hw-puff-3 { animation-delay: -2.2s }
.hw-door { transform-box: fill-box; transform-origin: 0% 50% }
.go .hw-door { animation: hw-door 9s ease-in-out both }
.hw-heart { transform-box: fill-box; transform-origin: 50% 50% }
.go .hw-heart { animation: hw-heart 9s ease-out both }
.hw-leaf-a { transform-box: view-box; transform-origin: 29px 22.5px; animation: hw-leaf 4s ease-in-out infinite alternate }
.hw-leaf-b { transform-box: view-box; transform-origin: 30.5px 22px; animation: hw-leaf 4s ease-in-out -1s infinite alternate-reverse }
.hw-leaf-c { transform-box: view-box; transform-origin: 32px 22.5px; animation: hw-leaf 2s ease-in-out -0.5s infinite alternate }
.hw-vine { transform-box: view-box; transform-origin: 37px 24px; animation: hw-vine 8s ease-in-out infinite }
.hw-paw { transform-box: view-box; transform-origin: 52.4px 44.6px; animation: hw-paw 8s ease-in-out infinite }
.hw-ear { transform-box: fill-box; transform-origin: 50% 84%; animation: hw-ear 4s ease-in-out infinite }
.hw-tail { transform-box: fill-box; transform-origin: 0% 100%; animation: hw-tail 2.4s ease-in-out infinite alternate }
.hw-blink { transform-box: fill-box; transform-origin: 50% 50%; animation: hw-blink 5s ease-in-out infinite }
.hw-steam { animation: hw-steam 2.6s ease-in-out infinite }
.hw-steam-late { animation-delay: -1.3s }
.hw-glow { animation: hw-glow 3s ease-in-out infinite }
}
@keyframes hw-stalk { from { transform: rotate(-6deg) } to { transform: rotate(5deg) } }
@keyframes hw-ripple { 0%, 100% { opacity: 0.25 } 30% { opacity: 1 } }
@keyframes hw-puff { 0% { transform: translate(0px, 0px) scale(0.5); opacity: 0 } 25% { transform: translate(-1.5px, -4px) scale(0.85); opacity: 0.95 } 100% { transform: translate(-6px, -12px) scale(1.45); opacity: 0 } }
@keyframes hw-door { 0%, 38%, 56%, 100% { transform: none } 42%, 51% { transform: scaleX(0.16) } }
@keyframes hw-heart { 0%, 42% { transform: translate(0px, 0px) scale(0.4); opacity: 0 } 45% { transform: translate(0px, -5px) scale(0.8); opacity: 1 } 53% { transform: translate(6px, -28px) scale(1.15); opacity: 1 } 57%, 100% { transform: translate(8px, -35px) scale(1.25); opacity: 0 } }
@keyframes hw-leaf { from { transform: rotate(-3deg) } to { transform: rotate(3deg) } }
@keyframes hw-vine { 0%, 62%, 77%, 100% { transform: none } 65% { transform: rotate(-13deg) } 69% { transform: rotate(7deg) } 73% { transform: rotate(-3deg) } }
@keyframes hw-paw { 0%, 54%, 76%, 100% { transform: scale(0.3); opacity: 0 } 58% { transform: none; opacity: 1 } 62% { transform: rotate(-40deg); opacity: 1 } 65% { transform: rotate(6deg); opacity: 1 } 71% { transform: none; opacity: 1 } }
@keyframes hw-ear { 0%, 70%, 79%, 100% { transform: none } 73% { transform: rotate(-14deg) } 76% { transform: rotate(5deg) } }
@keyframes hw-tail { from { transform: rotate(-6deg) } to { transform: rotate(8deg) } }
@keyframes hw-blink { 0%, 40%, 44%, 100% { transform: none } 42% { transform: scaleY(0.1) } }
@keyframes hw-steam { 0%, 100% { transform: translateY(0px); opacity: 0.3 } 50% { transform: translateY(-3px); opacity: 0.9 } }
@keyframes hw-glow { 0%, 100% { opacity: 0.55 } 50% { opacity: 0.95 } }`}</style>
);

// ---- Shapes the look draws more than once ----

// A limb or a stem: a round-ended stroke with an outline, from `d`.
const limb = (d: string, width: number, fill: string, edge: string) => (
  <>
    <path d={d} stroke={edge} strokeWidth={width + 1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} stroke={fill} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </>
);

// A line of words, `length` wide about x.
const words = (text: string, x: number, y: number, size: number, length: number, fill: string) => (
  <text
    x={x}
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

// A leaf from its stem's end (x, y), pointing `deg` (0 is right, 90 down), `len` long and `w` wide at its widest.
// `slits`: a monstera's cuts, drawn as veins from the middle rib.
const leaf = (x: number, y: number, deg: number, len: number, w: number, fill = LEAF, edge = LEAF_DEEP, slits = 0) => {
  const a = (deg * Math.PI) / 180;
  const [ux, uy] = [Math.cos(a), Math.sin(a)];
  const at = (along: number, side: number) => `${r(x + ux * along * len - uy * side * w)} ${r(y + uy * along * len + ux * side * w)}`;
  const cuts = Array.from({ length: slits }, (_, nth) => {
    const t = 0.3 + (nth * 0.45) / Math.max(slits, 1);
    return `M${at(t, 0.05)} L${at(t + 0.1, 0.62)} M${at(t, -0.05)} L${at(t + 0.1, -0.62)}`;
  }).join(" ");
  return (
    <>
      <path
        d={`M${at(0, 0)} C${at(0.15, 0.95)} ${at(0.7, 0.8)} ${at(1, 0)} C${at(0.7, -0.8)} ${at(0.15, -0.95)} ${at(0, 0)} Z`}
        fill={fill}
        stroke={edge}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path d={`M${at(0.04, 0)} L${at(0.86, 0)} ${cuts}`} stroke={edge} strokeWidth="0.8" fill="none" strokeLinecap="round" />
    </>
  );
};

// A moving box seen from a little above and to the left: its front from (x, y), `w` by `h`, and `d` deep.
const box = (x: number, y: number, w: number, h: number, d: number, extra?: ReactNode) => {
  const up = d * 0.6;
  return (
    <>
      <path
        d={`M${x + w} ${y} L${x + w + d} ${y - up} V${y + h - up} L${x + w} ${y + h} Z`}
        fill={BOARD_SIDE}
        stroke={BOARD_DEEP}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path
        d={`M${x} ${y} L${x + d} ${y - up} H${x + w + d} L${x + w} ${y} Z`}
        fill={BOARD_LIGHT}
        stroke={BOARD_DEEP}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <rect x={x} y={y} width={w} height={h} fill={BOARD} stroke={BOARD_DEEP} strokeWidth="1" strokeLinejoin="round" />
      <path
        d={`M${x + w * 0.42} ${y} L${x + w * 0.42 + d} ${y - up} H${x + w * 0.58 + d} L${x + w * 0.58} ${y} Z`}
        fill={TAPE}
        stroke={BOARD_DEEP}
        strokeWidth="0.6"
        strokeLinejoin="round"
      />
      <rect x={x + w * 0.42} y={y} width={w * 0.16} height={h * 0.26} fill={TAPE} stroke={BOARD_DEEP} strokeWidth="0.6" />
      {extra}
    </>
  );
};

// A brass house key, its bow a heart about (x, y), pointing `deg`, `s` 1 about 40 long.
const key = (x: number, y: number, deg: number, s: number) => (
  <g transform={`translate(${x} ${y}) rotate(${deg}) scale(${s})`}>
    <path d="M8 -2.4 H36 V2.4 H8 Z" fill={HONEY} stroke={HONEY_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M26 2.4 V7 H29 V4.6 H31 V8 H34 V2.4" fill={HONEY} stroke={HONEY_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path d={heartPath(0, -1.2, 9)} transform="rotate(-90 0 0)" fill={HONEY} stroke={HONEY_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <circle cx="-1.4" cy="0" r="2.6" fill={HONEY_LIGHT} stroke={HONEY_DEEP} strokeWidth="1" />
  </g>
);

// ---- The snail and its house: the crosser ----

// The crosser's box; the snail's sole is on the ground at y 77.
export const SNAIL_BOX = "0 0 120 80";

// Where a part of the snail is drawn: its own units (the crosser's), placed at `s` and moved by (`ox`, `oy`).
type Place = { s: number; x: (n: number) => number; y: (n: number) => number; at: (x: number, y: number) => string };
const placed = (s: number, ox: number, oy: number): Place => {
  const x = (n: number) => r(ox + n * s);
  const y = (n: number) => r(oy + n * s);
  return { s, x, y, at: (px, py) => `${x(px)} ${y(py)}` };
};
const AS_DRAWN = placed(1, 0, 0);

// An eye stalk from its root on the head to its eye, the eye looking ahead.
const stalk = (p: Place, root: [number, number], tip: [number, number], className?: string) => (
  <g className={className}>
    {limb(`M${p.at(...root)} L${p.at(...tip)}`, 2.4 * p.s, SNAIL, SNAIL_DEEP)}
    <circle cx={p.x(tip[0])} cy={p.y(tip[1])} r={2.8 * p.s} fill={SNAIL} stroke={SNAIL_DEEP} strokeWidth={0.9 * p.s} />
    {eye(p.x(tip[0] + 0.7), p.y(tip[1]), 1.5 * p.s)}
  </g>
);

// The door on its hinge at x 53, with its wreath and its knob.
const door = (p: Place, className?: string) => (
  <g className={className}>
    <path
      d={`M${p.at(53, 69.5)} V${p.y(56.5)} A${4.5 * p.s} ${4.5 * p.s} 0 0 1 ${p.at(62, 56.5)} V${p.y(69.5)} Z`}
      fill={SAGE}
      stroke={SAGE_DEEP}
      strokeWidth={0.9 * p.s}
      strokeLinejoin="round"
    />
    <circle cx={p.x(57.5)} cy={p.y(58.6)} r={2.3 * p.s} fill="none" stroke={LEAF_DEEP} strokeWidth={1.5 * p.s} />
    <circle cx={p.x(57.5)} cy={p.y(58.6)} r={2.3 * p.s} fill="none" stroke={LEAF} strokeWidth={0.8 * p.s} />
    <path
      d={`M${p.at(56.3, 61.6)} L${p.at(57.5, 60.7)} L${p.at(58.7, 61.6)}`}
      stroke={BRICK}
      strokeWidth={0.9 * p.s}
      fill="none"
      strokeLinecap="round"
    />
    <circle cx={p.x(60.3)} cy={p.y(64)} r={0.75 * p.s} fill={HONEY} stroke={HONEY_DEEP} strokeWidth={0.4 * p.s} />
  </g>
);

const heartOut = (p: Place, className?: string) => (
  <path
    className={className}
    d={heartPath(p.x(57.5), p.y(63), 2.8 * p.s)}
    fill={BRICK}
    stroke={BRICK_DEEP}
    strokeWidth={0.8 * p.s}
    strokeLinejoin="round"
  />
);

// The far eye stalk is behind the head, the near one in front of it.
const FAR_STALK: [[number, number], [number, number]] = [
  [103.5, 44.5],
  [99.6, 28.6],
];
const NEAR_STALK: [[number, number], [number, number]] = [
  [109.5, 44],
  [112.6, 28.2],
];

// The snail's body and its house, in the crosser's units, with nothing that moves about a point of its own.
// `ripples`, `puffs`: the class names that set them going (none in a still picture).
const snailAndHouse = (ripples: boolean, puffs: boolean) => (
  <>
    <path
      className="hw-body"
      d="M6 77 C9 73 18 70 30 69.5 L88 69.5 C94 69.5 97 64 97.5 56 C98 47 102.5 42.5 108 43 C114 43.5 117.6 49 117 57 C116.5 66 112.5 74 106 77 Z"
      fill={SNAIL}
      stroke={SNAIL_DEEP}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path d="M9 77 C13 75.2 20 74.4 30 74.2 L101 74.2 C103.4 74.6 105 75.6 105.8 77 Z" fill={SNAIL_SOLE} />
    {[22, 36, 50, 64, 78].map((x, nth) => (
      <path
        key={x}
        className={ripples ? `hw-ripple hw-ripple-${nth + 1}` : undefined}
        d={`M${x} 70.8 q2.2 1.5 0 3`}
        stroke={SNAIL_DEEP}
        strokeWidth="1"
        fill="none"
        strokeLinecap="round"
      />
    ))}
    <path d="M108.6 56 Q111.6 59.4 114.8 56" stroke={INK} strokeWidth="1.1" fill="none" strokeLinecap="round" />
    <circle cx="114.4" cy="52.6" r="1.8" fill={PINK} />
    {/* The chimney, behind the roof, and its smoke. */}
    {[1, 2, 3].map((nth) => (
      <circle
        key={nth}
        className={puffs ? `hw-puff hw-puff-${nth}` : undefined}
        cx="70"
        cy="18.4"
        r="2.4"
        fill={SMOKE}
        stroke="#b9ab9a"
        strokeWidth="0.6"
        opacity={puffs ? undefined : 0.8 - nth * 0.2}
        transform={puffs ? undefined : `translate(${-nth * 2.2} ${-nth * 4.4})`}
      />
    ))}
    <rect x="66.6" y="23.6" width="6.8" height="14" fill={BRICK} stroke={BRICK_DEEP} strokeWidth="0.9" />
    <rect
      className="hw-chimney-cap"
      x="65.6"
      y="21.6"
      width="8.8"
      height="2.6"
      rx="0.6"
      fill={BRICK_LIGHT}
      stroke={BRICK_DEEP}
      strokeWidth="0.9"
    />
    {/* The walls, sitting on its back. */}
    <rect
      className="hw-walls"
      x="34"
      y="44"
      width="46"
      height="25.5"
      fill={LINEN}
      stroke={BRICK_DEEP}
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
    <path d="M28.6 46.6 L57 20.6 L85.4 46.6 Z" fill={BRICK} stroke={BRICK_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M37 40 H77 M44.6 33.4 H69.4 M51.6 27 H62.4" stroke={BRICK_DEEP} strokeWidth="0.8" strokeLinecap="round" />
    {/* A round window in the gable, with a spiral in it: the shell it had. */}
    <circle cx="57" cy="36.4" r="3.6" fill={HONEY_LIGHT} stroke={BRICK_DEEP} strokeWidth="0.9" />
    <path
      d="M57.4 36.4 a0.6 0.6 0 1 0 -0.9 0.3 a1.5 1.5 0 1 0 2.3 -1.4 a2.4 2.4 0 1 0 -3.4 3"
      stroke={HONEY_DEEP}
      strokeWidth="0.6"
      fill="none"
      strokeLinecap="round"
    />
    {[38.4, 67.4].map((x) => (
      <g key={x}>
        <rect x={x} y="50" width="9" height="8.6" rx="0.8" fill={HONEY} stroke={BRICK_DEEP} strokeWidth="0.9" />
        <path d={`M${x + 4.5} 50.4 V58.2 M${x + 0.4} 54.3 H${x + 8.6}`} stroke={BRICK_DEEP} strokeWidth="0.8" />
      </g>
    ))}
    {/* A flower box under the left window, and the doorbell beside the door. */}
    <rect x="37.4" y="58.6" width="11" height="2.8" rx="0.6" fill={BRICK} stroke={BRICK_DEEP} strokeWidth="0.7" />
    <circle cx="40" cy="57.9" r="1.1" fill={PINK} stroke={BRICK_DEEP} strokeWidth="0.4" />
    <circle cx="43" cy="57.6" r="1.1" fill={HONEY_LIGHT} stroke={HONEY_DEEP} strokeWidth="0.4" />
    <circle cx="46" cy="57.9" r="1.1" fill={PINK} stroke={BRICK_DEEP} strokeWidth="0.4" />
    <circle cx="64.6" cy="61" r="0.9" fill={HONEY} stroke={HONEY_DEEP} strokeWidth="0.5" />
    {/* The doorway's warm light, seen when the door is open. */}
    <path
      className="hw-doorway"
      d="M53 69.5 V56.5 A4.5 4.5 0 0 1 62 56.5 V69.5 Z"
      fill={HONEY_LIGHT}
      stroke={SAGE_DEEP}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
  </>
);

export const snail = (
  <>
    {moves}
    {stalk(AS_DRAWN, ...FAR_STALK, "hw-stalk-far")}
    {snailAndHouse(true, true)}
    {door(AS_DRAWN, "hw-door")}
    {stalk(AS_DRAWN, ...NEAR_STALK, "hw-stalk-near")}
    {heartOut(AS_DRAWN, "hw-heart")}
  </>
);

// ---- The plant on a moving box, in the corner ----

export const plantOnBox = (
  <>
    {moves}
    {box(
      4,
      38,
      42,
      24,
      14,
      <>
        <rect className="hw-label" x="9" y="46.4" width="34" height="11.4" rx="1.2" fill={LABEL} stroke={BOARD_DEEP} strokeWidth="0.7" />
        {words("FRAGILE", 26, 54.8, 7.4, 27, BRICK_DEEP)}
      </>,
    )}
    {/* The handle hole in the side. The paw that comes out of it is drawn last, in front of the leaf it bats. */}
    <ellipse className="hw-hole" cx="53" cy="44" rx="4" ry="2.4" transform="rotate(-30 53 44)" fill="#3a2414" />
    {/* The pot, standing on the box's top. */}
    <path d="M22.6 25.4 H37.4 L35.4 35.6 Q30 37 24.6 35.6 Z" fill={BRICK} stroke={BRICK_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <g className="hw-leaf-a">
      {limb("M29 22.5 Q24 18 19.4 15.6", 0.9, LEAF, LEAF_DEEP)}
      {leaf(19.4, 15.6, 205, 14, 6.4, LEAF, LEAF_DEEP, 2)}
    </g>
    <g className="hw-leaf-c">
      {limb("M32 22.5 Q37 18.4 41 15.4", 0.9, LEAF, LEAF_DEEP)}
      {leaf(41, 15.4, -30, 13, 6, LEAF, LEAF_DEEP, 2)}
    </g>
    <g className="hw-leaf-b">
      {limb("M30.5 22 Q30.6 17 31 13.6", 0.9, LEAF, LEAF_DEEP)}
      {leaf(31, 13.6, -88, 12.4, 6.2, SAGE, LEAF_DEEP, 2)}
    </g>
    <rect x="21.4" y="22.2" width="17.2" height="3.6" rx="0.8" fill={BRICK} stroke={BRICK_DEEP} strokeWidth="1" />
    <g className="hw-vine">
      <path d="M37 24 C44 24 51 27 54.6 35.4" stroke={LEAF_DEEP} strokeWidth="1" fill="none" strokeLinecap="round" />
      {leaf(45.4, 25.4, -60, 5.4, 3.2)}
      <g className="hw-end-leaf">{leaf(54.6, 35.4, 80, 6.6, 3.8)}</g>
    </g>
    <g className="hw-paw">
      {limb("M52.4 44.6 L56.6 39.6", 3.6, GINGER, GINGER_DEEP)}
      <circle cx="57.4" cy="38.6" r="3.2" fill={GINGER} stroke={GINGER_DEEP} strokeWidth="0.9" />
      <path d="M56.3 36 l0.4 1.2 M58.65 36.2 l-0.15 1.2 M60 38.05 l-1.1 0.7" stroke={GINGER_DEEP} strokeWidth="0.6" strokeLinecap="round" />
      <circle cx="57" cy="39.3" r="1.1" fill={PINK} />
    </g>
  </>
);

// ---- The cat in a box, beside "Thank you" ----

// A ginger cat sitting in an open box, its paws on the front edge. `label`: what is written on the box.
const catInBox = (label?: ReactNode) => (
  <>
    <path d="M14 36.4 L19.4 27.6 H44.6 L50 36.4 Z" fill={BOARD_SIDE} stroke={BOARD_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <g className="hw-tail">{limb("M51 47 C58 46 60.4 40 57.4 35 C55.6 32 56.8 29.6 59.2 30.4", 3.2, GINGER, GINGER_DEEP)}</g>
    <g className="hw-ear">
      <path d="M22.6 23 L23 10.6 L31 19 Z" fill={GINGER} stroke={GINGER_DEEP} strokeWidth="1" strokeLinejoin="round" />
      <path d="M24.4 20 L24.6 13.8 L28.6 18.2 Z" fill={PINK} />
    </g>
    <g className="hw-ear">
      <path d="M41.4 23 L41 10.6 L33 19 Z" fill={GINGER} stroke={GINGER_DEEP} strokeWidth="1" strokeLinejoin="round" />
      <path d="M39.6 20 L39.4 13.8 L35.4 18.2 Z" fill={PINK} />
    </g>
    <ellipse className="hw-head" cx="32" cy="27" rx="12" ry="10.6" fill={GINGER} stroke={GINGER_DEEP} strokeWidth="1.1" />
    <path d="M29 17 L29.6 20.4 M32 16.6 V20.4 M35 17 L34.4 20.4" stroke={GINGER_DEEP} strokeWidth="1.1" strokeLinecap="round" />
    <ellipse cx="32" cy="31.4" rx="6.2" ry="4.4" fill={GINGER_LIGHT} />
    <g className="hw-blink">{eyes(27.2, 36.8, 26, 2)}</g>
    <path d="M30.8 29.6 H33.2 L32 31 Z" fill={PINK} stroke={GINGER_DEEP} strokeWidth="0.5" strokeLinejoin="round" />
    <path
      d="M32 31 V32 M32 32 Q30.6 33.6 29.4 32.6 M32 32 Q33.4 33.6 34.6 32.6"
      stroke={INK}
      strokeWidth="0.8"
      fill="none"
      strokeLinecap="round"
    />
    <path
      d="M26.4 30.6 L19.6 29.4 M26.4 32.2 L19.8 33.2 M37.6 30.6 L44.4 29.4 M37.6 32.2 L44.2 33.2"
      stroke={GINGER_DEEP}
      strokeWidth="0.6"
      strokeLinecap="round"
    />
    <path d="M12 36.4 L3.6 30.4 L9.4 27.8 L16.6 33.6 Z" fill={BOARD_LIGHT} stroke={BOARD_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <path d="M52 36.4 L60.4 30.4 L54.6 27.8 L47.4 33.6 Z" fill={BOARD_LIGHT} stroke={BOARD_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <rect
      className="hw-box-front"
      x="12"
      y="36.4"
      width="40"
      height="25.6"
      fill={BOARD}
      stroke={BOARD_DEEP}
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
    <rect x="29" y="36.4" width="6" height="7" fill={TAPE} stroke={BOARD_DEEP} strokeWidth="0.6" />
    {label}
    <ellipse cx="25" cy="37" rx="3.6" ry="2.4" fill={GINGER} stroke={GINGER_DEEP} strokeWidth="0.9" />
    <ellipse cx="39" cy="37" rx="3.6" ry="2.4" fill={GINGER} stroke={GINGER_DEEP} strokeWidth="0.9" />
    <path d="M24 36.2 v1.4 M26 36.2 v1.4 M38 36.2 v1.4 M40 36.2 v1.4" stroke={GINGER_DEEP} strokeWidth="0.5" strokeLinecap="round" />
  </>
);

// "MINE", written on the box in marker.
export const catThanks = (
  <>
    {moves}
    {catInBox(words("MINE", 32, 55.4, 8.6, 22, MARKER))}
  </>
);

// After a reply: the cat in its box sits behind a doormat that says what the reply means.
const doormat = (top: string, topLength: number, bottom: string, bottomLength: number) => (
  <>
    {moves}
    <g transform="translate(9 -3) scale(0.72)">{catInBox()}</g>
    <rect className="hw-mat" x="3" y="40" width="58" height="22.4" rx="3" fill={COIR} stroke={COIR_DEEP} strokeWidth="1.1" />
    <rect className="hw-mat-edge" x="5.6" y="42.2" width="52.8" height="18.6" rx="2" fill="none" stroke={COIR_DEEP} strokeWidth="0.9" />
    {words(top, 32, 50, 7.6, topLength, MARKER)}
    {words(bottom, 32, 57.8, 7.6, bottomLength, BRICK_DEEP)}
  </>
);
export const comeOnIn = doormat("COME ON", 36, "IN!", 14);
export const visitSoon = doormat("VISIT", 24, "SOON!", 28);

// ---- The link's picture and the email's: the snail at its new doorstep ----

// The snail a little over half size. Its moving parts are drawn in the picture's own units, and the group that holds
// them is placed by no transform of its own, so each turns about a point given in them (index.tsx): the whole snail
// about the tip of its tail on the ground, the stalks on their roots, the door on its hinge, and the heart that the
// chimney puffed about its middle.
const PICTURE = placed(0.54, 0, 15.4);
export const doorstep = (
  <>
    <path d="M0 57.6 Q32 55.6 64 57.6 V64 H0 Z" fill={SAGE_LIGHT} stroke={SAGE_DEEP} strokeWidth="0.8" />
    <path className="hw-pic-heart" d={heartPath(37.8, 12, 4.4)} fill={BRICK} stroke={BRICK_DEEP} strokeWidth="0.8" strokeLinejoin="round" />
    <g className="hw-pic-snail">
      {stalk(PICTURE, ...FAR_STALK, "hw-pic-stalk-far")}
      <g transform="translate(0 15.4) scale(0.54)">{snailAndHouse(false, false)}</g>
      {door(PICTURE, "hw-pic-door")}
      {stalk(PICTURE, ...NEAR_STALK, "hw-pic-stalk-near")}
    </g>
  </>
);

// ---- What falls ----

export const brassKey = key(18, 34, -30, 1.15);

export const keyRing = (
  <>
    <circle cx="20" cy="18" r="9" fill="none" stroke={MOUSE_DEEP} strokeWidth="3" />
    <circle cx="20" cy="18" r="9" fill="none" stroke="#d9d4cf" strokeWidth="1.6" />
    {key(22, 26, 62, 0.86)}
    {key(27, 22, 22, 0.8)}
    <path
      d="M12 23 L8 34 Q7.4 36 9.4 36.8 L17 39.6 Q19 40.4 19.6 38.4 L22.4 28 Z"
      fill={SAGE}
      stroke={SAGE_DEEP}
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
    <circle cx="15.4" cy="27" r="1.2" fill={LINEN} stroke={SAGE_DEEP} strokeWidth="0.6" />
    <path d={heartPath(14.6, 33, 2.6)} fill={BRICK} />
  </>
);

export const kitchenBox = box(
  6,
  24,
  40,
  32,
  14,
  <>
    <rect x="10" y="40" width="32" height="10.6" rx="1" fill={LABEL} stroke={BOARD_DEEP} strokeWidth="0.7" />
    {words("KITCHEN", 26, 48, 6.8, 26, LEAF_DEEP)}
  </>,
);

// A box marked with "this way up" arrows, tumbling.
export const upBox = (
  <g transform="rotate(14 32 34)">
    {box(
      8,
      26,
      38,
      28,
      12,
      <path
        d="M17 47 V38.6 M14 41.4 L17 38 L20 41.4 M27 47 V38.6 M24 41.4 L27 38 L30 41.4"
        stroke={MARKER}
        strokeWidth="1.8"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />,
    )}
  </g>
);

export const monstera = (
  <>
    {limb("M40 58 Q36 46 34 38", 1.4, LEAF, LEAF_DEEP)}
    {leaf(34, 38, -118, 30, 15, LEAF, LEAF_DEEP, 3)}
  </>
);

export const pothos = (
  <>
    <path d="M10 10 C18 22 30 28 40 44 C44 50 48 54 54 56" stroke={LEAF_DEEP} strokeWidth="1.4" fill="none" strokeLinecap="round" />
    {leaf(16, 18, 160, 9, 5.4)}
    {leaf(26, 27, -40, 10, 6, SAGE)}
    {leaf(36, 38, 170, 9.6, 5.8)}
    {leaf(44, 49, -30, 9, 5.4, SAGE)}
    {leaf(54, 56, 60, 6.4, 4)}
  </>
);

export const cocoa = (
  <>
    <g className="hw-steam">
      <path d="M24 22 q-3 -4 0 -8 q3 -4 0 -8" stroke={SMOKE} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M24 22 q-3 -4 0 -8 q3 -4 0 -8" stroke="#b9ab9a" strokeWidth="0.6" fill="none" strokeLinecap="round" />
    </g>
    <g className="hw-steam hw-steam-late">
      <path d="M34 22 q-3 -4 0 -8 q3 -4 0 -8" stroke={SMOKE} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M34 22 q-3 -4 0 -8 q3 -4 0 -8" stroke="#b9ab9a" strokeWidth="0.6" fill="none" strokeLinecap="round" />
    </g>
    <path d="M44 32 q10 0 10 9 q0 9 -10 9" stroke={BRICK_DEEP} strokeWidth="6.4" fill="none" strokeLinecap="round" />
    <path d="M44 32 q10 0 10 9 q0 9 -10 9" stroke={BRICK} strokeWidth="4" fill="none" strokeLinecap="round" />
    <path d="M14 24 H46 V48 Q46 58 36 58 H24 Q14 58 14 48 Z" fill={BRICK} stroke={BRICK_DEEP} strokeWidth="1.3" strokeLinejoin="round" />
    <ellipse cx="30" cy="24" rx="16" ry="3.6" fill="#7a4a2c" stroke={BRICK_DEEP} strokeWidth="1.3" />
    <ellipse cx="25" cy="23.4" rx="3.4" ry="1.6" fill={LINEN} />
    <ellipse cx="33" cy="24.4" rx="2.8" ry="1.3" fill={LINEN} />
    <path d={heartPath(30, 40, 5)} fill={LINEN} />
  </>
);

export const lamp = (
  <>
    <circle className="hw-glow" cx="32" cy="22" r="20" fill={HONEY_LIGHT} />
    <path d="M20 10 H44 L50 32 H14 Z" fill={SAGE} stroke={SAGE_DEEP} strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M18 16 H46 M16 24 H48" stroke={SAGE_LIGHT} strokeWidth="1" />
    <path d="M28 32 H36 L37.4 54 H26.6 Z" fill={HONEY} stroke={HONEY_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <ellipse cx="32" cy="56" rx="12" ry="3.6" fill={BRICK} stroke={BRICK_DEEP} strokeWidth="1.2" />
  </>
);

// A picture frame with a child's drawing of a house in it.
export const homeDrawing = (
  <g transform="rotate(-6 32 32)">
    <rect x="8" y="10" width="48" height="44" rx="2" fill={BOARD} stroke={BOARD_DEEP} strokeWidth="1.3" />
    <rect x="13" y="15" width="38" height="34" fill={WHITE} stroke={BOARD_DEEP} strokeWidth="0.9" />
    <path d="M17 46 H47" stroke={LEAF} strokeWidth="1.6" strokeLinecap="round" />
    <path
      d="M22 46 V33 H38 V46 M20 34 L30 25 L40 34"
      stroke={BRICK}
      strokeWidth="1.6"
      fill="none"
      strokeLinejoin="round"
      strokeLinecap="round"
    />
    <path d="M28 46 V39.4 H32 V46" stroke={SAGE_DEEP} strokeWidth="1.4" fill="none" strokeLinejoin="round" />
    <circle cx="44.6" cy="21" r="3" fill={HONEY} />
  </g>
);

export const cushion = (
  <>
    <path
      d="M10 14 Q32 20 54 14 Q48 32 54 50 Q32 44 10 50 Q16 32 10 14 Z"
      fill={SAGE_LIGHT}
      stroke={SAGE_DEEP}
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    <path d={heartPath(32, 31, 8)} fill={BRICK} stroke={BRICK_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <circle cx="10" cy="14" r="1.8" fill={SAGE_DEEP} />
    <circle cx="54" cy="14" r="1.8" fill={SAGE_DEEP} />
    <circle cx="10" cy="50" r="1.8" fill={SAGE_DEEP} />
    <circle cx="54" cy="50" r="1.8" fill={SAGE_DEEP} />
  </>
);

// A loaf of bread: a house-warming gift.
export const loaf = (
  <g transform="rotate(-12 32 34)">
    <path
      d="M8 44 Q6 26 22 22 Q32 18 42 22 Q58 26 56 44 Q56 48 52 48 H12 Q8 48 8 44 Z"
      fill="#e3a65e"
      stroke={BOARD_DEEP}
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    <path d="M18 30 q4 -4 8 -2 M28 27 q4 -4 8 -2 M38 29 q4 -4 8 -2" stroke="#f6d6a2" strokeWidth="2" fill="none" strokeLinecap="round" />
  </g>
);

export const kettle = (
  <>
    <path d="M20 24 Q26 12 32 12 Q38 12 44 24" stroke={INK} strokeWidth="2.2" fill="none" strokeLinecap="round" />
    <path d="M14 56 Q10 34 24 26 H40 Q54 34 50 56 Z" fill={SAGE} stroke={SAGE_DEEP} strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M50 40 L60 30 L61 33 L52 46 Z" fill={SAGE} stroke={SAGE_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <ellipse cx="32" cy="25.6" rx="9" ry="2.4" fill={SAGE_LIGHT} stroke={SAGE_DEEP} strokeWidth="1" />
    <circle cx="32" cy="22.4" r="2" fill={INK} />
    <path d="M16 50 H48" stroke={SAGE_DEEP} strokeWidth="1" />
    <path d={heartPath(32, 40, 4)} fill={LINEN} />
  </>
);

// A mouse peeks out of a box, its paws on the edge: it says "Mind if I move in?"
export const mouseInBox = (
  <>
    <path d="M14 30 L18 24 H46 L50 30 Z" fill={BOARD_SIDE} stroke={BOARD_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <circle cx="24.6" cy="14" r="5.4" fill={MOUSE} stroke={MOUSE_DEEP} strokeWidth="1" />
    <circle cx="39.4" cy="14" r="5.4" fill={MOUSE} stroke={MOUSE_DEEP} strokeWidth="1" />
    <circle cx="24.6" cy="14" r="3" fill={PINK} />
    <circle cx="39.4" cy="14" r="3" fill={PINK} />
    <ellipse cx="32" cy="23" rx="9" ry="8" fill={MOUSE} stroke={MOUSE_DEEP} strokeWidth="1" />
    {eyes(28.6, 35.4, 21.6, 1.6)}
    <circle cx="32" cy="26" r="1.4" fill={PINK} stroke={MOUSE_DEEP} strokeWidth="0.5" />
    <path
      d="M27 26 L21 25 M27 27.4 L21.4 28.6 M37 26 L43 25 M37 27.4 L42.6 28.6"
      stroke={MOUSE_DEEP}
      strokeWidth="0.5"
      strokeLinecap="round"
    />
    <rect x="12" y="30" width="40" height="26" fill={BOARD} stroke={BOARD_DEEP} strokeWidth="1.1" />
    <rect x="29" y="30" width="6" height="6.4" fill={TAPE} stroke={BOARD_DEEP} strokeWidth="0.6" />
    <ellipse cx="26.6" cy="30.6" rx="2.6" ry="1.8" fill={MOUSE} stroke={MOUSE_DEEP} strokeWidth="0.8" />
    <ellipse cx="37.4" cy="30.6" rx="2.6" ry="1.8" fill={MOUSE} stroke={MOUSE_DEEP} strokeWidth="0.8" />
    <path d="M52 50 C58 50 60 44 56 40" stroke={MOUSE_DEEP} strokeWidth="1.2" fill="none" strokeLinecap="round" />
  </>
);

// ---- The two by the maker's line ----

const LITTLE = placed(0.52, 1, 20);
export const littleSnail = (
  <>
    {stalk(LITTLE, ...FAR_STALK)}
    <g transform="translate(1 20) scale(0.52)">{snailAndHouse(false, false)}</g>
    {door(LITTLE)}
    {stalk(LITTLE, ...NEAR_STALK)}
  </>
);

export const littleCat = (
  <>
    {moves}
    {catInBox()}
  </>
);

// ---- The small things that fall ----

export const small: ReactNode[] = [
  <g key="a">{key(14, 34, -20, 1.1)}</g>,
  <g key="b">{leaf(10, 54, -50, 50, 18, LEAF, LEAF_DEEP)}</g>,
  <g key="c">
    <path d={heartPath(32, 30, 22)} fill={BRICK} stroke={BRICK_DEEP} strokeWidth="2" strokeLinejoin="round" />
  </g>,
  <g key="d">{box(8, 26, 34, 30, 14)}</g>,
  <g key="e">
    <path d="M10 56 V30 L32 10 L54 30 V56 Z" fill={LINEN} stroke={BRICK_DEEP} strokeWidth="2" strokeLinejoin="round" />
    <path d="M6 32 L32 8 L58 32" stroke={BRICK} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M27 56 V42 Q32 37 37 42 V56 Z" fill={SAGE} stroke={SAGE_DEEP} strokeWidth="1.4" />
  </g>,
  <g key="f">{leaf(14, 50, -45, 44, 22, SAGE, SAGE_DEEP)}</g>,
  <g key="g">
    <path d={heartPath(32, 30, 22)} fill={HONEY} stroke={HONEY_DEEP} strokeWidth="2" strokeLinejoin="round" />
  </g>,
  <g key="h">{glint(32, 32, 28, HONEY)}</g>,
];
