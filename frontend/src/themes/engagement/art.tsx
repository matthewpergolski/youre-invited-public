import type { ReactNode } from "react";
import { eye, eyes, glint, heartPath } from "../../drawing";

// A puppy trots across with the ring box in its mouth and three balloons tied to its collar, and now and then the box
// pops open to show the ring. Sparkles, bubbles, rings, and lemon slices fall, and an otter pup floats down blowing
// bubbles. In the corner, two glasses of pink lemonade fizz, lift, and clink. Beside "Thank you", two otters hold hands.

const LEMON = "#f7d955";
const LEMON_DEEP = "#a8820c";
const LEMON_LIGHT = "#fff3b0";
const PERI = "#8b90f2";
const PERI_DEEP = "#3f44a8";
const PERI_LIGHT = "#cfd2fc";
const PINK = "#ff8fb1";
const PINK_DEEP = "#c4436f";
const PINK_LIGHT = "#ffd3e0";
const MINT = "#9fe0c4";
const MINT_DEEP = "#3f9c78";
const PUP = "#fff4e2";
const PUP_DEEP = "#8a5a2b";
const PATCH = "#eaa95e";
const OTTER = "#94603d";
const OTTER_DEEP = "#4f2f1a";
const OTTER_LIGHT = "#efd9bd";
const GLASS = "#f2f5ff";
const GLASS_EDGE = "#5d63c4";
const WATER = "#b9c4ff";
const WATER_DEEP = "#5b66c9";
const PAPER = "#fffdf4";
const CHEEK = "#f6a2b5";
const INK = "#2c2a33";
const WHITE = "#ffffff";

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, and each loop ends as it starts. A part
// turns about a point on itself, given in the drawing's own units: no part that turns sits in a moved group.
// - The puppy trots: its feet lift in pairs, front with the far back, and each comes down where it was, so two are
//   always on the ground. It bobs on each step, its tail wags about its root, and its ear flops about where it hangs.
//   The balloons sway about the knot on its collar. Once in each pass, while the box is in the middle of the screen
//   on a phone or a computer, the lid turns up about its hinge, the ring shines, and the lid shuts. That move runs
//   with the pass (`.go`, the page's 9 s `strut` in styles.css), so its 9 s must stay the pass's.
// - The corner: bubbles rise in each glass. Once in each 6 s, the glasses lift, tip toward each other about their
//   feet, and clink twice, rim to rim, with a burst of sparkles, then set down where they were.
// - A falling bubble wobbles, and the sparkles twinkle.
const moves = (
  <style>{`@media (prefers-reduced-motion: no-preference) {
.en-step { transform-box: view-box; animation: en-step 0.8s ease-in-out infinite }
.en-step-late { animation-delay: -0.4s }
.en-bob { transform-box: view-box; animation: en-bob 0.4s ease-in-out infinite }
.en-tail { transform-box: view-box; transform-origin: 71px 43px; animation: en-tail 0.4s ease-in-out infinite }
.en-ear { transform-box: view-box; transform-origin: 115px 21px; animation: en-ear 0.8s ease-in-out infinite }
.en-balloons { transform-box: view-box; transform-origin: 109px 39px; animation: en-balloons 3.2s ease-in-out infinite }
.en-lid { transform-box: view-box; transform-origin: 136.5px 35px }
.go .en-lid { animation: en-lid 9s ease-in-out both }
.en-shine { transform-box: fill-box; transform-origin: 50% 50% }
.go .en-shine { animation: en-shine 9s ease-in-out both }
.en-lift { transform-box: view-box; animation: en-lift 6s ease-in-out infinite }
.en-tip-left { transform-box: view-box; transform-origin: 18px 55px; animation: en-tip-left 6s ease-in-out infinite }
.en-tip-right { transform-box: view-box; transform-origin: 46px 55px; animation: en-tip-right 6s ease-in-out infinite }
.en-burst { transform-box: fill-box; transform-origin: 50% 50%; animation: en-burst 6s ease-out infinite }
.en-fizz { transform-box: view-box; animation: en-fizz 1.8s ease-in infinite }
.en-fizz-two { animation-delay: -0.6s }
.en-fizz-three { animation-delay: -1.2s }
.en-wobble { transform-box: fill-box; transform-origin: 50% 50%; animation: en-wobble 2.4s ease-in-out infinite }
.en-twinkle { transform-box: fill-box; transform-origin: 50% 50%; animation: en-twinkle 1.8s ease-in-out infinite }
.en-twinkle-late { animation-delay: -0.9s }
}
@keyframes en-step { 0%, 50%, 100% { transform: none } 25% { transform: translateY(-3.4px) } }
@keyframes en-bob { 0%, 100% { transform: none } 50% { transform: translateY(-1.5px) } }
@keyframes en-tail { 0%, 100% { transform: rotate(-14deg) } 50% { transform: rotate(14deg) } }
@keyframes en-ear { 0%, 100% { transform: none } 25% { transform: rotate(7deg) } 75% { transform: rotate(-4deg) } }
@keyframes en-balloons { 0%, 100% { transform: none } 50% { transform: rotate(-4deg) } }
@keyframes en-lid { 0%, 33%, 60%, 100% { transform: none } 38%, 42%, 54% { transform: rotate(-78deg) } 40% { transform: rotate(-68deg) } }
@keyframes en-shine { 0%, 37%, 57%, 100% { transform: scale(0.3); opacity: 0 } 41% { transform: scale(1.2); opacity: 1 } 46% { transform: scale(0.8); opacity: 1 } 51% { transform: scale(1.1); opacity: 1 } }
@keyframes en-lift { 0%, 56%, 80%, 100% { transform: none } 64%, 72% { transform: translateY(-6px) } 68% { transform: translateY(-6.6px) } }
@keyframes en-tip-left { 0%, 56%, 80%, 100% { transform: none } 64%, 72% { transform: rotate(13.8deg) } 68% { transform: rotate(9deg) } }
@keyframes en-tip-right { 0%, 56%, 80%, 100% { transform: none } 64%, 72% { transform: rotate(-13.8deg) } 68% { transform: rotate(-9deg) } }
@keyframes en-burst { 0%, 63%, 66.5%, 71%, 74.5%, 100% { transform: scale(0.4); opacity: 0 } 64%, 72% { transform: scale(1); opacity: 1 } }
@keyframes en-fizz { 0%, 100% { transform: none; opacity: 0 } 10% { transform: translateY(-1.5px); opacity: 0.9 } 85% { transform: translateY(-14px); opacity: 0.8 } 90% { transform: translateY(-15px); opacity: 0 } }
@keyframes en-wobble { 0%, 100% { transform: none } 25% { transform: scale(1.05, 0.95) } 75% { transform: scale(0.95, 1.05) } }
@keyframes en-twinkle { 0%, 100% { transform: scale(0.7); opacity: 0.6 } 50% { transform: scale(1.15); opacity: 1 } }`}</style>
);

// ---- Shapes the look draws more than once ----

// A limb: a round-ended stroke with an outline, from `d`.
const limb = (d: string, width: number, fill: string, edge: string) => (
  <>
    <path d={d} stroke={edge} strokeWidth={width + 1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} stroke={fill} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </>
);

// A soap bubble about (x, y): a thin rim, a sheen of three colours, and two lights.
const bubble = (x: number, y: number, r: number) => (
  <>
    <circle cx={x} cy={y} r={r} fill={WHITE} fillOpacity="0.2" stroke={PERI} strokeWidth={Math.max(0.6, r * 0.06)} />
    <path
      d={`M${x + r * 0.62} ${y + r * 0.55} A${r * 0.83} ${r * 0.83} 0 0 1 ${x - r * 0.3} ${y + r * 0.78}`}
      stroke={PINK}
      strokeWidth={r * 0.12}
      fill="none"
      strokeLinecap="round"
    />
    <path
      d={`M${x + r * 0.8} ${y - r * 0.12} A${r * 0.81} ${r * 0.81} 0 0 1 ${x + r * 0.66} ${y + r * 0.42}`}
      stroke={MINT}
      strokeWidth={r * 0.1}
      fill="none"
      strokeLinecap="round"
    />
    <path
      d={`M${x - r * 0.62} ${y - r * 0.3} A${r * 0.7} ${r * 0.7} 0 0 1 ${x - r * 0.2} ${y - r * 0.66}`}
      stroke={WHITE}
      strokeWidth={r * 0.14}
      fill="none"
      strokeLinecap="round"
    />
    <circle cx={x - r * 0.12} cy={y - r * 0.5} r={r * 0.07} fill={WHITE} />
  </>
);

// A ring: a gold band about (x, y), `r` 1 about 20 wide, with a cut stone on top whose foot is on the band.
const ring = (x: number, y: number, r: number) => {
  const at = (dx: number, dy: number) => `${+(x + dx * r).toFixed(2)} ${+(y + dy * r).toFixed(2)}`;
  return (
    <>
      <circle cx={x} cy={y} r={8 * r} fill="none" stroke={LEMON_DEEP} strokeWidth={3.4 * r} />
      <circle cx={x} cy={y} r={8 * r} fill="none" stroke={LEMON} strokeWidth={2 * r} />
      <path
        d={`M${at(-5, -9.6)} L${at(-3, -13)} L${at(3, -13)} L${at(5, -9.6)} L${at(0, -6.4)} Z`}
        fill={PERI_LIGHT}
        stroke={PERI_DEEP}
        strokeWidth={0.7 * r}
        strokeLinejoin="round"
      />
      <path
        d={`M${at(-5, -9.6)} H${at(5, -9.6).split(" ")[0]} M${at(-1.4, -13)} L${at(-2, -9.6)} L${at(0, -6.4)} M${at(1.4, -13)} L${at(2, -9.6)} L${at(0, -6.4)}`}
        stroke={PERI_DEEP}
        strokeWidth={0.4 * r}
        fill="none"
      />
      <path d={`M${at(-3.2, -10.4)} L${at(-2, -12)}`} stroke={WHITE} strokeWidth={0.6 * r} strokeLinecap="round" />
    </>
  );
};

// A tumbler, its foot's middle at (x, 55), 12 wide at the foot, 15 at the rim, and 26 high.
const tumbler = (x: number, rim: "left" | "right", className: string) => {
  const out = rim === "left" ? -1 : 1;
  return (
    <g className={className}>
      <path d={`M${x - 7.5} 29 L${x - 6} 55 L${x + 6} 55 L${x + 7.5} 29 Z`} fill={GLASS} fillOpacity="0.75" />
      <path className="en-lemonade" d={`M${x - 6.9} 34.6 L${x - 5.2} 54 L${x + 5.2} 54 L${x + 6.9} 34.6 Z`} fill={PINK} />
      <ellipse cx={x} cy="34.6" rx="6.9" ry="1.2" fill={PINK_LIGHT} />
      {[
        [x - 2.4, 52, "en-fizz"],
        [x + 2, 51, "en-fizz en-fizz-two"],
        [x - 0.4, 52.6, "en-fizz en-fizz-three"],
      ].map(([bx, by, name]) => (
        <circle key={name as string} className={name as string} cx={bx} cy={by} r="0.9" fill={WHITE} opacity="0" />
      ))}
      {/* A striped paper straw, leaning out over the far rim. */}
      <path d={`M${x + 1.6 * -out} 51 L${x + 8 * out} 17`} stroke={WHITE} strokeWidth="2.2" strokeLinecap="round" />
      <path
        d={`M${x + 1.6 * -out} 51 L${x + 8 * out} 17`}
        stroke={rim === "left" ? PERI : PINK_DEEP}
        strokeWidth="2.2"
        strokeDasharray="2.2 2.2"
      />
      <path
        className="en-glass"
        d={`M${x - 7.5} 29 L${x - 6} 55 L${x + 6} 55 L${x + 7.5} 29`}
        fill="none"
        stroke={GLASS_EDGE}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path d={`M${x - 4.6} 38 L${x - 3.8} 51`} stroke={WHITE} strokeWidth="1.1" strokeLinecap="round" opacity="0.85" />
      {/* A lemon wheel on the near rim. */}
      <circle cx={x + 6.4 * -out} cy="30" r="4.4" fill={LEMON} stroke={LEMON_DEEP} strokeWidth="0.7" />
      <circle cx={x + 6.4 * -out} cy="30" r="3.2" fill={LEMON_LIGHT} />
      <path
        d={`M${x + 6.4 * -out} 26.8 V33.2 M${x + 6.4 * -out - 3.2} 30 H${x + 6.4 * -out + 3.2} M${x + 6.4 * -out - 2.2} 27.8 L${x + 6.4 * -out + 2.2} 32.2 M${x + 6.4 * -out + 2.2} 27.8 L${x + 6.4 * -out - 2.2} 32.2`}
        stroke={LEMON}
        strokeWidth="0.5"
      />
    </g>
  );
};

// ---- The puppy: the crosser ----

// The drawing's own units run from x 50 to 152: the puppy faces right, its feet on the ground at y 70.
export const PUPPY_BOX = "50 0 102 72";

// A leg with its foot on the ground at y 70, the foot's middle at x. Its top is hidden in the body.
const leg = (x: number, fur: string, className: string) => (
  <g className={`en-step ${className}`}>
    <rect className="en-leg" x={x - 3.6} y="52" width="7.2" height="16" rx="3.4" fill={fur} stroke={PUP_DEEP} strokeWidth="1" />
    <ellipse className="en-foot" cx={x} cy="68.2" rx="4.6" ry="1.8" fill={fur} stroke={PUP_DEEP} strokeWidth="1" />
  </g>
);

// Three balloons on strings tied to the collar at (109, 39): a lemon one, a heart, and a periwinkle one.
const balloons = (
  <g className="en-balloons">
    {["M109 39 C100 32 90 28 84.6 21.4", "M109 39 C104 30 100 24 98.6 19.6", "M109 39 C98 36 80 34 71.4 27.6"].map((d) => (
      <path key={d} className="en-string" d={d} stroke={PERI_DEEP} strokeWidth="0.6" fill="none" />
    ))}
    <ellipse cx="84" cy="13.4" rx="7" ry="8" fill={LEMON} stroke={LEMON_DEEP} strokeWidth="0.9" />
    <path d="M84.6 21.4 l-1.6 1.6 h3.2 Z" fill={LEMON_DEEP} />
    <path d="M80.6 9.4 Q81.6 7.4 83.6 7" stroke={WHITE} strokeWidth="1.2" fill="none" strokeLinecap="round" />
    <path d={heartPath(98.6, 13.2, 7.4)} fill={PINK} stroke={PINK_DEEP} strokeWidth="0.9" strokeLinejoin="round" />
    <path d="M98.6 19.6 l-1.5 1.5 h3 Z" fill={PINK_DEEP} />
    <path d="M93.4 10.6 Q94.4 8.6 96.4 8.4" stroke={WHITE} strokeWidth="1.2" fill="none" strokeLinecap="round" />
    <ellipse cx="70.6" cy="20.4" rx="6.2" ry="7.2" fill={PERI} stroke={PERI_DEEP} strokeWidth="0.9" />
    <path d="M71.4 27.6 l-1.5 1.5 h3 Z" fill={PERI_DEEP} />
    <path d="M67.4 16.8 Q68.4 15 70.2 14.6" stroke={WHITE} strokeWidth="1.1" fill="none" strokeLinecap="round" />
  </g>
);

// The ring box in its mouth: a velvet box with a gold seam, the ring in its slot, and the lid on its hinge at
// (136.5, 35). The lid hides the ring until it turns up.
const ringBox = (
  <>
    <rect className="en-box" x="137" y="35" width="13" height="11" rx="1.6" fill={PERI} stroke={PERI_DEEP} strokeWidth="0.9" />
    <path d="M137.5 38.6 H149.5" stroke={LEMON} strokeWidth="1" />
    <g className="en-ring">
      <path d="M140.6 35.4 Q143.5 31.8 146.4 35.4" stroke={LEMON_DEEP} strokeWidth="1.8" fill="none" />
      <path d="M140.6 35.4 Q143.5 31.8 146.4 35.4" stroke={LEMON} strokeWidth="1" fill="none" />
      <path
        d="M141.7 32.9 L142.6 31.6 H144.4 L145.3 32.9 L143.5 34.8 Z"
        fill={WHITE}
        stroke={PERI_DEEP}
        strokeWidth="0.45"
        strokeLinejoin="round"
      />
    </g>
    <g className="en-shine" opacity="0">
      {glint(144, 25.6, 4, LEMON)}
    </g>
    <g className="en-lid">
      <rect x="136.5" y="31" width="14" height="4" rx="1.4" fill={PERI} stroke={PERI_DEEP} strokeWidth="0.9" />
      <path d="M138 32.4 H149" stroke={PERI_LIGHT} strokeWidth="0.7" strokeLinecap="round" />
    </g>
  </>
);

const pupBody = (
  <>
    <g className="en-tail">{limb("M71 43 C65 41 61 36 61.6 30.4", 3.2, PUP, PUP_DEEP)}</g>
    <ellipse className="en-pup-body" cx="92" cy="47" rx="24" ry="13" fill={PUP} stroke={PUP_DEEP} strokeWidth="1" />
    <path d="M78 36.4 C84 33.4 92 34 95 38.6 C91 43.4 82 43 76.6 40.4 Z" fill={PATCH} />
    <path d="M101 56 C104 58.6 109 58 112 55" stroke={PUP_DEEP} strokeWidth="0.7" fill="none" opacity="0.6" />
  </>
);

const pupHead = (
  <>
    <path d="M104 40 C106 34 110 30 114 30 L118 40 C114 46 108 48 104 46 Z" fill={PUP} />
    <circle className="en-pup-head" cx="120" cy="30" r="12" fill={PUP} stroke={PUP_DEEP} strokeWidth="1" />
    <path d="M119 18.4 C124 18.2 128.6 21.2 129.6 26 C126 26.6 121.6 24.6 119 18.4 Z" fill={PATCH} />
    {ringBox}
    <ellipse className="en-snout" cx="130" cy="34" rx="8" ry="5.4" fill={PUP} stroke={PUP_DEEP} strokeWidth="1" />
    <ellipse className="en-jaw" cx="134" cy="40.4" rx="5.4" ry="2.6" fill={PUP} stroke={PUP_DEEP} strokeWidth="1" />
    <ellipse cx="137.2" cy="31.2" rx="2.3" ry="1.8" fill={INK} />
    <circle cx="137.6" cy="30.6" r="0.6" fill={WHITE} />
    {eye(124, 26.6, 1.9)}
    <ellipse cx="125" cy="33" rx="2.2" ry="1.3" fill={CHEEK} opacity="0.85" />
    <g className="en-ear">
      <path
        d="M115 21 C110 21 106.6 26 107.2 33 C107.6 37.6 110.6 39 112.6 37.4 C115.4 35 116.6 27 115 21 Z"
        fill={PATCH}
        stroke={PUP_DEEP}
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </g>
    {/* The collar, with a heart tag. */}
    <g className="en-collar">{limb("M109.6 36.6 C110.6 40 112.6 43 115.4 45", 2.2, PERI, PERI_DEEP)}</g>
    <path d={heartPath(112.4, 46.6, 2.2)} fill={LEMON} stroke={LEMON_DEEP} strokeWidth="0.5" />
  </>
);

export const puppy = (
  <>
    {moves}
    {leg(78, PATCH, "en-step-late")}
    {leg(108, PATCH, "")}
    <g className="en-bob">
      {balloons}
      {pupBody}
      {pupHead}
    </g>
    {leg(72, PUP, "")}
    {leg(102, PUP, "en-step-late")}
    <g className="en-twinkle">{glint(146, 20, 2.6, LEMON)}</g>
    <g className="en-twinkle en-twinkle-late">{glint(126, 12, 2, PERI)}</g>
  </>
);

// ---- The lemonade in the corner ----

export const lemonade = (
  <>
    {moves}
    <ellipse cx="32" cy="57.6" rx="28" ry="4.6" fill={PERI} stroke={PERI_DEEP} strokeWidth="1" />
    <ellipse cx="32" cy="56.6" rx="25" ry="3.2" fill={PERI_LIGHT} />
    <g className="en-lift">
      <g className="en-tip-left">{tumbler(18, "left", "en-cup en-cup-left")}</g>
    </g>
    <g className="en-lift">
      <g className="en-tip-right">{tumbler(46, "right", "en-cup en-cup-right")}</g>
    </g>
    <circle cx="32" cy="57.4" r="3.4" fill={LEMON} stroke={LEMON_DEEP} strokeWidth="0.7" />
    <path d="M29.6 56.2 Q30.6 55 32 54.8" stroke={WHITE} strokeWidth="0.8" fill="none" strokeLinecap="round" />
    <g className="en-burst" opacity="0">
      {glint(32, 16, 4.4, LEMON)}
      {glint(25, 12.4, 2.4, PINK)}
      {glint(39, 12.4, 2.4, PERI)}
      {glint(32, 7.6, 2, LEMON)}
    </g>
  </>
);

// ---- The two otters beside "Thank you" ----

// An otter seen from the front about (x, y), the middle of its head, `r` 1 about 22 wide.
const otterHead = (x: number, y: number, r: number) => (
  <>
    <circle cx={x - 7.4 * r} cy={y - 6.6 * r} r={2.6 * r} fill={OTTER} stroke={OTTER_DEEP} strokeWidth="0.9" />
    <circle cx={x + 7.4 * r} cy={y - 6.6 * r} r={2.6 * r} fill={OTTER} stroke={OTTER_DEEP} strokeWidth="0.9" />
    <circle className="en-otter-head" cx={x} cy={y} r={10 * r} fill={OTTER} stroke={OTTER_DEEP} strokeWidth="1" />
    <ellipse cx={x} cy={y + 4 * r} rx={7.2 * r} ry={5.4 * r} fill={OTTER_LIGHT} />
    {eyes(x - 3.6 * r, x + 3.6 * r, y - 1.6 * r, 1.6 * r)}
    <ellipse cx={x} cy={y + 2.2 * r} rx={2.1 * r} ry={1.4 * r} fill={INK} />
    <path
      d={`M${x - 2.6 * r} ${y + 4.6 * r} Q${x - 1.3 * r} ${y + 6 * r} ${x} ${y + 4.4 * r} Q${x + 1.3 * r} ${y + 6 * r} ${x + 2.6 * r} ${y + 4.6 * r}`}
      stroke={INK}
      strokeWidth={0.7 * r}
      fill="none"
      strokeLinecap="round"
    />
    <ellipse cx={x - 6.6 * r} cy={y + 3 * r} rx={1.8 * r} ry={1.1 * r} fill={CHEEK} opacity="0.85" />
    <ellipse cx={x + 6.6 * r} cy={y + 3 * r} rx={1.8 * r} ry={1.1 * r} fill={CHEEK} opacity="0.85" />
  </>
);

const otterBody = (x: number, top: number, bottom: number) => (
  <>
    <path
      className="en-otter-body"
      d={`M${x - 9} ${bottom} C${x - 12} ${top + 12} ${x - 9} ${top} ${x} ${top} C${x + 9} ${top} ${x + 12} ${top + 12} ${x + 9} ${bottom} Z`}
      fill={OTTER}
      stroke={OTTER_DEEP}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <ellipse cx={x} cy={(top + bottom) / 2 + 3} rx="6" ry={(bottom - top) / 2 - 3} fill={OTTER_LIGHT} />
  </>
);

// The water they float in, its top at y.
const water = (y: number) => (
  <>
    <path
      d={`M0 ${y} Q4 ${y - 2} 8 ${y} T16 ${y} T24 ${y} T32 ${y} T40 ${y} T48 ${y} T56 ${y} T64 ${y} V64 H0 Z`}
      fill={WATER}
      stroke={WATER_DEEP}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path d={`M10 ${y + 4} h5 M28 ${y + 5} h6 M47 ${y + 4} h5`} stroke={WHITE} strokeWidth="0.9" strokeLinecap="round" opacity="0.8" />
  </>
);

// A flower tucked behind an ear, and a bow tie.
const flower = (x: number, y: number) => (
  <>
    {[0, 72, 144, 216, 288].map((turn) => (
      <circle
        key={turn}
        cx={+(x + 2.2 * Math.cos((turn * Math.PI) / 180)).toFixed(2)}
        cy={+(y + 2.2 * Math.sin((turn * Math.PI) / 180)).toFixed(2)}
        r="1.7"
        fill={PINK}
        stroke={PINK_DEEP}
        strokeWidth="0.4"
      />
    ))}
    <circle cx={x} cy={y} r="1.3" fill={LEMON} />
  </>
);
const bowTie = (x: number, y: number) => (
  <>
    <path
      d={`M${x} ${y} L${x - 4.4} ${y - 2.6} V${y + 2.6} Z M${x} ${y} L${x + 4.4} ${y - 2.6} V${y + 2.6} Z`}
      fill={PERI}
      stroke={PERI_DEEP}
      strokeWidth="0.6"
      strokeLinejoin="round"
    />
    <circle cx={x} cy={y} r="1.3" fill={PERI_DEEP} />
  </>
);

// The two otters float side by side and hold paws in the middle. A ring shines on the joined paws, and a heart floats
// between their heads. The right one's free arm is raised to wave (`en-wave`, about its shoulder at (53, 38)).
export const otters = (
  <>
    {moves}
    <g className="en-heart">
      <path d={heartPath(32, 9.6, 3.6)} fill={PINK} stroke={PINK_DEEP} strokeWidth="0.8" strokeLinejoin="round" />
    </g>
    {otterBody(20, 30, 60)}
    {otterBody(44, 30, 60)}
    {otterHead(20, 21, 1)}
    {otterHead(44, 21, 1)}
    {flower(12.2, 13.6)}
    {bowTie(44, 32.4)}
    {limb("M11.6 38 C10.6 42 12.4 46 16 47.4", 3.4, OTTER, OTTER_DEEP)}
    {limb("M27.6 38 C29 40 30.6 42 31.4 44", 3.4, OTTER, OTTER_DEEP)}
    {limb("M36.4 38 C35 40 33.4 42 32.6 44", 3.4, OTTER, OTTER_DEEP)}
    <circle className="en-held-paw" cx="31.2" cy="44.4" r="2.3" fill={OTTER} stroke={OTTER_DEEP} strokeWidth="0.8" />
    <circle className="en-held-paw" cx="32.8" cy="44.4" r="2.3" fill={OTTER} stroke={OTTER_DEEP} strokeWidth="0.8" />
    <circle cx="31.4" cy="42.6" r="1.1" fill="none" stroke={LEMON_DEEP} strokeWidth="0.7" />
    <g className="en-wave">
      {limb("M53 38 C55.4 35 56.6 31.4 56.6 28", 3.4, OTTER, OTTER_DEEP)}
      <circle className="en-wave-paw" cx="56.6" cy="27.4" r="2.3" fill={OTTER} stroke={OTTER_DEEP} strokeWidth="0.8" />
    </g>
    {water(56)}
    {glint(31.4, 39.4, 2.4, LEMON)}
  </>
);

// A line of words on the sign, `length` wide about its middle.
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

// After a reply: the otters hold up a sign between them, each by one paw at its bottom edge, and hold paws below it.
const sign = (lines: ReactNode) => (
  <>
    {moves}
    {limb("M13.4 45 C12 39 13.6 32 16 27.6", 2.8, OTTER, OTTER_DEEP)}
    {limb("M50.6 45 C52 39 50.4 32 48 27.6", 2.8, OTTER, OTTER_DEEP)}
    <rect className="en-sign" x="5" y="3" width="54" height="24" rx="3" fill={PAPER} stroke={PERI_DEEP} strokeWidth="1.2" />
    <path d="M9 6.6 H55" stroke={LEMON} strokeWidth="1.2" strokeLinecap="round" />
    {lines}
    <circle className="en-sign-paw" cx="16" cy="27.4" r="2.2" fill={OTTER} stroke={OTTER_DEEP} strokeWidth="0.8" />
    <circle className="en-sign-paw" cx="48" cy="27.4" r="2.2" fill={OTTER} stroke={OTTER_DEEP} strokeWidth="0.8" />
    {otterBody(20, 42, 64)}
    {otterBody(44, 42, 64)}
    {otterHead(20, 37.6, 0.68)}
    {otterHead(44, 37.6, 0.68)}
    {flower(14.6, 32.6)}
    {limb("M26 48 C28.4 50 30 51.4 31.2 52.6", 2.6, OTTER, OTTER_DEEP)}
    {limb("M38 48 C35.6 50 34 51.4 32.8 52.6", 2.6, OTTER, OTTER_DEEP)}
    <circle cx="32" cy="52.8" r="2.1" fill={OTTER} stroke={OTTER_DEEP} strokeWidth="0.7" />
    {water(58)}
  </>
);
export const seeYouThere = sign(
  <>
    {words("SEE YOU", 14.6, 7.6, 30, INK)}
    {words("THERE!", 23, 7.8, 28, PERI_DEEP)}
  </>,
);
export const missYou = sign(
  <>
    {words("WE'LL", 14.6, 7.6, 22, INK)}
    {words("MISS YOU", 23, 7.8, 38, PERI_DEEP)}
  </>,
);

// ---- What falls ----

const sparkleOf = (big: string, small: string) => (
  <g className="en-twinkle">
    {glint(32, 32, 24, big)}
    {glint(51, 13, 6, small)}
    {glint(13, 50, 5, small)}
  </g>
);
export const lemonSparkle = (
  <>
    {moves}
    {sparkleOf(LEMON, PERI)}
  </>
);
export const periSparkle = (
  <>
    {moves}
    {sparkleOf(PERI, PINK)}
  </>
);
export const pinkSparkle = (
  <>
    {moves}
    {sparkleOf(PINK, LEMON)}
  </>
);

export const bigBubble = (
  <>
    {moves}
    <g className="en-wobble">{bubble(32, 32, 24)}</g>
  </>
);
export const bubbles = (
  <>
    {moves}
    <g className="en-wobble">{bubble(24, 38, 16)}</g>
    {bubble(46, 18, 10)}
    {bubble(50, 46, 6)}
  </>
);

export const diamondRing = (
  <>
    {ring(32, 38, 2.2)}
    {glint(50, 10, 4, LEMON)}
    {glint(12, 16, 3, PERI)}
  </>
);

export const periHeart = (
  <>
    <path d={heartPath(32, 30, 18)} fill={PERI} stroke={PERI_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M17 22 Q19 15 26 14" stroke={WHITE} strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.8" />
  </>
);

export const lemonSlice = (
  <>
    <circle cx="32" cy="32" r="24" fill={LEMON} stroke={LEMON_DEEP} strokeWidth="1.4" />
    <circle cx="32" cy="32" r="19.6" fill={LEMON_LIGHT} />
    {[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => (
      <path
        key={turn}
        d={`M32 32 L${+(32 + 18 * Math.cos(((turn - 18) * Math.PI) / 180)).toFixed(2)} ${+(32 + 18 * Math.sin(((turn - 18) * Math.PI) / 180)).toFixed(2)} A18 18 0 0 1 ${+(32 + 18 * Math.cos(((turn + 18) * Math.PI) / 180)).toFixed(2)} ${+(32 + 18 * Math.sin(((turn + 18) * Math.PI) / 180)).toFixed(2)} Z`}
        fill={LEMON}
        opacity="0.75"
      />
    ))}
    <circle cx="32" cy="32" r="2.4" fill={LEMON_LIGHT} />
  </>
);

// A card that says to save the date, in its envelope, with a heart seal.
export const saveTheDate = (
  <g transform="rotate(-8 32 32)">
    <rect x="8" y="16" width="48" height="34" rx="2.4" fill={PAPER} stroke={PERI_DEEP} strokeWidth="1.4" />
    <path d="M8.6 17 L32 35 L55.4 17" stroke={PERI_DEEP} strokeWidth="1.4" fill="none" strokeLinejoin="round" />
    <path d="M9 49.4 L26 31 M55 49.4 L38 31" stroke={PERI} strokeWidth="1" fill="none" />
    <path d={heartPath(32, 35, 5.4)} fill={PINK} stroke={PINK_DEEP} strokeWidth="0.9" strokeLinejoin="round" />
  </g>
);

// The open box with the ring in it.
export const openBox = (
  <>
    <path d="M14 26 L18 6 H46 L50 26 Z" fill={PERI} stroke={PERI_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M19 9.4 H45 L47.4 24 H16.6 Z" fill={PERI_LIGHT} />
    <rect x="12" y="28" width="40" height="26" rx="3" fill={PERI} stroke={PERI_DEEP} strokeWidth="1.4" />
    <rect x="16" y="26" width="32" height="7" rx="3" fill={PERI_DEEP} />
    <ellipse cx="32" cy="27" rx="7" ry="5.4" fill="none" stroke={LEMON_DEEP} strokeWidth="3.2" />
    <ellipse cx="32" cy="27" rx="7" ry="5.4" fill="none" stroke={LEMON} strokeWidth="1.8" />
    <rect x="16" y="29" width="32" height="4" rx="2" fill={PERI_DEEP} />
    <path d="M27 18 L30 13.6 H34 L37 18 L32 23 Z" fill={WHITE} stroke={PERI_DEEP} strokeWidth="0.9" strokeLinejoin="round" />
    {glint(42, 14, 3.4, LEMON)}
  </>
);

// A short string of party flags.
export const bunting = (
  <>
    <path d="M4 14 Q32 30 60 14" stroke={PERI_DEEP} strokeWidth="1.2" fill="none" />
    {[
      [12, 18.4, LEMON, LEMON_DEEP],
      [24, 22.4, PINK, PINK_DEEP],
      [36, 22.8, PERI, PERI_DEEP],
      [48, 19.4, MINT, MINT_DEEP],
    ].map(([x, y, fill, edge]) => (
      <path
        key={x as number}
        d={`M${(x as number) - 5.4} ${(y as number) - 1} L${(x as number) + 5.4} ${(y as number) + 0.6} L${(x as number) + 0.6} ${(y as number) + 16} Z`}
        fill={fill as string}
        stroke={edge as string}
        strokeWidth="1"
        strokeLinejoin="round"
      />
    ))}
  </>
);

// A cupcake with a heart on a pick.
export const cupcake = (
  <>
    <path d="M32 26 V10" stroke={LEMON_DEEP} strokeWidth="1.2" />
    <path d={heartPath(32, 9, 4.6)} fill={PINK} stroke={PINK_DEEP} strokeWidth="0.9" strokeLinejoin="round" />
    <path d="M16 38 L20 58 H44 L48 38 Z" fill={MINT} stroke={MINT_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M23 40 L25 57 M32 40 V57 M41 40 L39 57" stroke={MINT_DEEP} strokeWidth="1" />
    <path
      d="M13 39 C11 33 15 29 20 29 C20 23 26 20 32 22 C38 20 44 23 44 29 C49 29 53 33 51 39 Z"
      fill={PINK_LIGHT}
      stroke={PINK_DEEP}
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    {[
      [22, 33, LEMON],
      [30, 27, PERI],
      [38, 32, MINT_DEEP],
      [44, 36, LEMON],
    ].map(([x, y, fill]) => (
      <circle key={`${x}`} cx={x as number} cy={y as number} r="1.4" fill={fill as string} />
    ))}
  </>
);

// An otter pup floats down on its back, a bubble wand in its paw, and blows a bubble through the wand's loop.
export const bubblePup = (
  <>
    {moves}
    {bubble(48, 14, 11)}
    {bubble(31, 7, 5)}
    <path className="en-wand" d="M24 44 L40.4 26.4" stroke={LEMON_DEEP} strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="43" cy="23.4" r="4.4" fill="none" stroke={PINK_DEEP} strokeWidth="1.8" />
    {otterBody(22, 38, 62)}
    {otterHead(22, 29, 0.8)}
    {limb("M29.4 44 C28.4 43.6 26.4 43.6 24.6 44", 3, OTTER, OTTER_DEEP)}
    <circle className="en-wand-paw" cx="24" cy="44" r="2.4" fill={OTTER} stroke={OTTER_DEEP} strokeWidth="0.8" />
    {limb("M15 44 C14 49 15.6 52 18 53.4", 3, OTTER, OTTER_DEEP)}
  </>
);

// The puppy by itself, sitting: for the maker's line.
export const littlePup = (
  <>
    <ellipse cx="32" cy="48" rx="15" ry="13" fill={PUP} stroke={PUP_DEEP} strokeWidth="1.2" />
    <ellipse cx="25" cy="58" rx="5" ry="3" fill={PUP} stroke={PUP_DEEP} strokeWidth="1.1" />
    <ellipse cx="39" cy="58" rx="5" ry="3" fill={PUP} stroke={PUP_DEEP} strokeWidth="1.1" />
    <circle cx="32" cy="26" r="15" fill={PUP} stroke={PUP_DEEP} strokeWidth="1.2" />
    <path d="M32 11 C38 11 44 15 45.6 21 C40 21.4 34.6 18 32 11 Z" fill={PATCH} />
    <path d="M18.6 14 C12 14 9 22 10.4 31 C11.2 36 15 37 17.4 34 C20 30 21 20 18.6 14 Z" fill={PATCH} stroke={PUP_DEEP} strokeWidth="1.1" />
    <path
      d="M45.4 14 C52 14 55 22 53.6 31 C52.8 36 49 37 46.6 34 C44 30 43 20 45.4 14 Z"
      fill={PATCH}
      stroke={PUP_DEEP}
      strokeWidth="1.1"
    />
    <ellipse cx="32" cy="32" rx="8" ry="6" fill={PUP} stroke={PUP_DEEP} strokeWidth="0.9" />
    <ellipse cx="32" cy="29.4" rx="2.8" ry="2" fill={INK} />
    <path d="M28.6 33 Q30.4 35.4 32 33.4 Q33.6 35.4 35.4 33" stroke={INK} strokeWidth="0.9" fill="none" strokeLinecap="round" />
    {eyes(26, 38, 23, 2)}
    {limb("M23 40.6 C27 43.4 37 43.4 41 40.6", 2.4, PERI, PERI_DEEP)}
    <path d={heartPath(32, 45.6, 2.8)} fill={LEMON} stroke={LEMON_DEEP} strokeWidth="0.6" />
  </>
);

// A glass of pink lemonade by itself: for the maker's line.
export const littleLemonade = <g transform="translate(14 0)">{tumbler(18, "right", "en-little-cup")}</g>;

// ---- The eight small ones: little sparkles, bubbles, and hearts. ----

const smallHeart = (key: string, fill: string, tilt: number) => (
  <path key={key} d={heartPath(32, 30, 22)} fill={fill} transform={`rotate(${tilt} 32 32)`} />
);
export const small: ReactNode[] = [
  <g key="a">{glint(32, 32, 28, LEMON)}</g>,
  <g key="b">{bubble(32, 32, 26)}</g>,
  smallHeart("c", PINK, -14),
  <g key="d">{glint(32, 32, 28, PERI)}</g>,
  smallHeart("e", PERI_LIGHT, 18),
  <g key="f">{bubble(32, 32, 26)}</g>,
  <g key="g">{glint(32, 32, 28, PINK)}</g>,
  smallHeart("h", LEMON, 8),
];
