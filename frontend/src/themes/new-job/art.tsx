import type { ReactNode } from "react";
import { EachFrame, eye, eyes, type Gait, glint, heartPath, legStep } from "../../drawing";

// A new job: a beaver in a collar and a tie walks to its first day with its briefcase, and its tie flaps as it goes. In
// the opening flight it sleds across the clouds on its briefcase. Briefcases, coffee to go, sticky notes, name badges,
// and confetti fall, and a hedgehog in a briefcase calls "You got this!". In the corner, a new desk: a plant sways, the
// steam curls up out of a "CONGRATS!" mug, and a sticky note flaps. Beside "Thank you", the beaver sits at its desk and
// waves hello with its tail. No company, logo, or job title: the host writes the words.

const VIOLET = "#6a2bb0";
const VIOLET_DEEP = "#3d1870";
const VIOLET_LIGHT = "#c9b5ff";
const LIME = "#b8f06a";
const LIME_DEEP = "#4f7a10";
const LIME_TEXT = "#2f5208";
const STICKY = "#ffe066";
const STICKY_DEEP = "#a8820a";
const STICKY_CURL = "#f2c93a";
const PINK = "#ff9ac4";
const PINK_DEEP = "#a8406e";
const SKY = "#7cc4f0";
const SKY_DEEP = "#1f5a85";
const BEAVER = "#9a6236";
const BEAVER_FAR = "#7c4c28";
const BEAVER_DEEP = "#46280f";
const BEAVER_LIGHT = "#e6c398";
const FOOT = "#3a2414";
const TAIL = "#866650";
const TAIL_DEEP = "#2c1e12";
const TAIL_LINE = "#c4a888";
const TAIL_RIM = "#e6c398";
const TOOTH = "#fffaf0";
// A pale blue shirt, so that its collar does not run into the white teeth at a small size.
const SHIRT = "#d4e8ff";
const LEATHER = "#b9783a";
const LEATHER_DEEP = "#5a3412";
const LEATHER_LIGHT = "#e0a96a";
const GOLD = "#f2c14e";
const GOLD_DEEP = "#9a6e10";
const WOOD = "#e6bf86";
const WOOD_DEEP = "#7a5222";
const WOOD_SIDE = "#d2a466";
const WOOD_SHADE = "#6e4a24";
const LEAF = "#4fa83a";
const LEAF_DEEP = "#24611a";
const LEAF_LIGHT = "#9fd884";
const POT = "#d9773f";
const POT_DEEP = "#7a3814";
const CUP = "#f4ead8";
const SLEEVE = "#c89a62";
const SLEEVE_DEEP = "#6e4a1e";
const LID = "#3a3340";
const STEAM = "#b4a8cc";
const STEEL = "#9aa3b5";
const STEEL_DEEP = "#4a5266";
const QUILL = "#8a6a4a";
const QUILL_DEEP = "#3e2a16";
const HEDGEHOG_LIGHT = "#f2dcc0";
const FLAME = "#ff9a3c";
const CLOUD_DEEP = "#9aa3b5";
const INK = "#2c2a33";
const WHITE = "#ffffff";

const r = (n: number) => +n.toFixed(2);

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, and each loop ends as it starts. A part
// turns about a point on itself, in the drawing's own units, where no group above it is placed or moves.
// - The beaver walks upright. Its legs step and its arms swing as far as it has walked, set by `stride` below, not by a
//   style: a leg pushes back along the ground while the other swings forward, so a foot is always on the ground, and a
//   foot that is down stays put. The crosser sets `rolls`, so the page does not rock it. Its tie flaps back on its knot,
//   and its tail bobs on its root.
// - In the opening flight (`.flight-mascot`) it crosses about three times as fast. Legs that stepped there would
//   flutter, so it sleds the whole way on its briefcase, and its tie streams back in the wind.
// - The corner, in each 4 s: the steam curls up out of the mug, one wisp after another from left to right; the plant
//   sways on its pot; the sticky note on the desk flaps on its top edge, once.
// - Beside "Thank you": the beaver waves its tail on its root, and blinks.
// - Falling: the rocket's flame flickers, and the confetti's glints twinkle.
const moves = (
  <style>{`.nj-sled, .nj-whoosh { opacity: 0 }
.flight-mascot .nj-walk { opacity: 0 }
.flight-mascot .nj-sled, .flight-mascot .nj-whoosh { opacity: 1 }
@media (prefers-reduced-motion: no-preference) {
.nj-tie { transform-box: view-box; transform-origin: 63.4px 51.8px; animation: nj-tie 0.4s ease-in-out infinite alternate }
.nj-tail { transform-box: view-box; transform-origin: 42.6px 80px; animation: nj-tail 0.7s ease-in-out infinite alternate }
.nj-sled-tie { transform-box: view-box; transform-origin: 50.6px 60.4px; animation: nj-flutter 0.16s ease-in-out infinite alternate }
.flight-mascot .nj-whoosh { animation: nj-whoosh 0.3s ease-in-out infinite alternate }
.nj-steam { animation: nj-steam 4s ease-out infinite }
.nj-steam-2 { animation-delay: -2.67s }
.nj-steam-3 { animation-delay: -1.33s }
.nj-sway { transform-box: view-box; transform-origin: 13px 31px; animation: nj-sway 4s ease-in-out infinite }
.nj-flap { transform-box: view-box; transform-origin: 45.3px 49.4px; animation: nj-flap 4s ease-in-out infinite }
.nj-wag { transform-box: view-box; transform-origin: 44.6px 35.6px; animation: nj-wag 1.6s ease-in-out infinite }
.nj-blink { transform-box: fill-box; transform-origin: 50% 50%; animation: nj-blink 4.4s ease-in-out infinite }
.nj-flicker { transform-box: fill-box; transform-origin: 50% 0%; animation: nj-flicker 0.24s ease-in-out infinite alternate }
.nj-twinkle { transform-box: fill-box; transform-origin: 50% 50%; animation: nj-twinkle 1.8s ease-in-out infinite }
.nj-twinkle-late { animation-delay: -0.9s }
}
@keyframes nj-tie { from { transform: rotate(2deg) } to { transform: rotate(18deg) } }
@keyframes nj-tail { from { transform: rotate(-3deg) } to { transform: rotate(4deg) } }
@keyframes nj-flutter { from { transform: rotate(-7deg) } to { transform: rotate(7deg) } }
@keyframes nj-whoosh { from { transform: none } to { transform: translateX(-3px) } }
@keyframes nj-steam { 0% { transform: translateY(2px); opacity: 0 } 15% { opacity: 0.95 } 70% { opacity: 0.8 } 100% { transform: translateY(-4px); opacity: 0 } }
@keyframes nj-sway { 0%, 100% { transform: none } 30% { transform: rotate(-6deg) } 70% { transform: rotate(5deg) } }
@keyframes nj-flap { 0%, 60%, 92%, 100% { transform: none } 68% { transform: rotate(-16deg) } 76% { transform: rotate(11deg) } 84% { transform: rotate(-5deg) } }
@keyframes nj-wag { 0%, 100% { transform: none } 25% { transform: rotate(-12deg) } 75% { transform: rotate(8deg) } }
@keyframes nj-blink { 0%, 44%, 48%, 100% { transform: none } 46% { transform: scaleY(0.1) } }
@keyframes nj-flicker { from { transform: none } to { transform: scale(0.8, 0.7) } }
@keyframes nj-twinkle { 0%, 100% { transform: scale(0.7); opacity: 0.6 } 50% { transform: scale(1.15); opacity: 1 } }`}</style>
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

// Where a part of the beaver is drawn: its own units (the crosser's), placed at `s` and moved by (`ox`, `oy`).
type Place = { s: number; x: (n: number) => number; y: (n: number) => number; at: (x: number, y: number) => string };
const placed = (s: number, ox: number, oy: number): Place => {
  const x = (n: number) => r(ox + n * s);
  const y = (n: number) => r(oy + n * s);
  return { s, x, y, at: (px, py) => `${x(px)} ${y(py)}` };
};
const AS_DRAWN = placed(1, 0, 0);

// A beaver's flat tail: a dark paddle about (cx, cy), `a` long and `b` wide either way of its middle, turned `deg`, with
// the criss-cross of its scales. Each line of the criss-cross is cut where it meets an oval a little inside the paddle,
// so every line ends inside it. `rim`: a pale ring round the paddle, so that it stands apart from a dark ground;
// `line`: how wide the criss-cross is drawn.
const hatch = (a: number, b: number, step: number) => {
  const lines: string[] = [];
  for (const slope of [0.7, -0.7])
    for (let c = step * (0.5 - Math.ceil((b * 1.2) / step)); c <= b * 1.2 + 0.01; c += step) {
      // Where y = slope x + c meets x²/A² + y²/B² = 1, the oval inside the paddle.
      const [A, B] = [a * 0.78, b * 0.6];
      const [q, p, k] = [1 / A ** 2 + slope ** 2 / B ** 2, (2 * slope * c) / B ** 2, c ** 2 / B ** 2 - 1];
      const room = p ** 2 - 4 * q * k;
      if (room <= 0) continue;
      const [x1, x2] = [(-p - Math.sqrt(room)) / (2 * q), (-p + Math.sqrt(room)) / (2 * q)];
      if ((x2 - x1) * Math.hypot(1, slope) < 1.4) continue;
      lines.push(`M${r(x1)} ${r(slope * x1 + c)} L${r(x2)} ${r(slope * x2 + c)}`);
    }
  return lines.join(" ");
};
const paddle = (p: Place, cx: number, cy: number, a: number, b: number, deg: number, rim?: string, line = 0.6) => (
  <g transform={`translate(${p.x(cx)} ${p.y(cy)}) rotate(${deg}) scale(${p.s})`}>
    {rim && <ellipse rx={a} ry={b} fill="none" stroke={rim} strokeWidth="3" />}
    <ellipse className="nj-paddle" rx={a} ry={b} fill={TAIL} stroke={TAIL_DEEP} strokeWidth="1" />
    <path className="nj-scales" d={hatch(a, b, b * 0.75)} stroke={TAIL_LINE} strokeWidth={line} strokeLinecap="round" />
  </g>
);

// A tie hanging from its knot at (x, y): the knot, and a blade that widens and ends in a point, `long` below the knot.
// Two lime stripes across the blade; each ends a stroke and a hair inside the blade's sides.
const tie = (p: Place, x: number, y: number, long: number) => {
  const top = y + 1.6;
  const half = (down: number) => 1.2 + 1.9 * Math.min(down / (long * 0.8), 1);
  const stripes = [0.3, 0.58]
    .map((share) => {
      const down = long * share;
      const reach = half(down - 0.7) - 0.85;
      return `M${p.at(x - reach, top + down + 0.7)} L${p.at(x + reach, top + down - 0.7)}`;
    })
    .join(" ");
  return (
    <>
      <path
        className="nj-blade"
        d={`M${p.at(x - 1.1, top)} L${p.at(x - half(long * 0.8), top + long * 0.8)} L${p.at(x, top + long)} L${p.at(x + half(long * 0.8), top + long * 0.8)} L${p.at(x + 1.1, top)} Z`}
        fill={VIOLET}
        stroke={VIOLET_DEEP}
        strokeWidth={0.7 * p.s}
        strokeLinejoin="round"
      />
      <path className="nj-stripes" d={stripes} stroke={LIME} strokeWidth={0.8 * p.s} strokeLinecap="round" />
      <path
        className="nj-knot"
        d={`M${p.at(x - 1.7, y - 1.2)} H${p.x(x + 1.7)} L${p.at(x + 1.1, top)} H${p.x(x - 1.1)} Z`}
        fill={VIOLET}
        stroke={VIOLET_DEEP}
        strokeWidth={0.7 * p.s}
        strokeLinejoin="round"
      />
    </>
  );
};

// A shirt collar, its two points meeting at (x, y) under the chin.
const collarPath = (p: Place, x: number, y: number) =>
  `M${p.at(x - 5.6, y - 4.8)} L${p.at(x, y)} L${p.at(x - 3.6, y + 1.4)} Z M${p.at(x + 5.6, y - 4.2)} L${p.at(x, y)} L${p.at(x + 3.6, y + 1.6)} Z`;
const collar = (p: Place, x: number, y: number) => (
  <path d={collarPath(p, x, y)} fill={SHIRT} stroke={BEAVER_DEEP} strokeWidth={0.7 * p.s} strokeLinejoin="round" />
);

// The head seen from the side, facing right, about (cx, cy): a small ear, the round head, the pale muzzle and its dark
// nose, and the two front teeth under it.
const sideHead = (p: Place, cx: number, cy: number) => (
  <>
    <circle cx={p.x(cx - 7)} cy={p.y(cy - 11)} r={3.6 * p.s} fill={BEAVER} stroke={BEAVER_DEEP} strokeWidth={p.s} />
    <circle cx={p.x(cx - 7)} cy={p.y(cy - 11)} r={1.7 * p.s} fill={BEAVER_DEEP} />
    <circle className="nj-head" cx={p.x(cx)} cy={p.y(cy)} r={12.5 * p.s} fill={BEAVER} stroke={BEAVER_DEEP} strokeWidth={1.2 * p.s} />
    <rect
      className="nj-teeth"
      x={p.x(cx + 9.4)}
      y={p.y(cy + 8.2)}
      width={5 * p.s}
      height={5.2 * p.s}
      rx={0.8 * p.s}
      fill={TOOTH}
      stroke={BEAVER_DEEP}
      strokeWidth={0.8 * p.s}
    />
    <path d={`M${p.at(cx + 11.9, cy + 8.6)} V${p.y(cy + 13.2)}`} stroke={BEAVER_DEEP} strokeWidth={0.6 * p.s} />
    <path
      d={`M${p.at(cx + 3, cy)} C${p.at(cx + 9, cy - 4.4)} ${p.at(cx + 16.6, cy - 2.6)} ${p.at(cx + 17.6, cy + 2.4)} C${p.at(cx + 18.2, cy + 6.6)} ${p.at(cx + 13.6, cy + 9.6)} ${p.at(cx + 8, cy + 9)} C${p.at(cx + 4.6, cy + 8.6)} ${p.at(cx + 2.4, cy + 5)} ${p.at(cx + 3, cy)} Z`}
      fill={BEAVER_LIGHT}
      stroke={BEAVER_DEEP}
      strokeWidth={0.8 * p.s}
      strokeLinejoin="round"
    />
    <ellipse cx={p.x(cx + 16.8)} cy={p.y(cy + 0.6)} rx={2.6 * p.s} ry={2 * p.s} fill={INK} />
    <path
      d={`M${p.at(cx + 9.4, cy + 8.4)} Q${p.at(cx + 12, cy + 9.6)} ${p.at(cx + 14.6, cy + 8.2)}`}
      stroke={BEAVER_DEEP}
      strokeWidth={0.7 * p.s}
      fill="none"
    />
    <circle cx={p.x(cx + 11)} cy={p.y(cy + 4.4)} r={0.5 * p.s} fill={BEAVER_DEEP} />
    <circle cx={p.x(cx + 13)} cy={p.y(cy + 5.2)} r={0.5 * p.s} fill={BEAVER_DEEP} />
    {eye(p.x(cx + 5.4), p.y(cy - 4), 2 * p.s)}
  </>
);

// ---- The beaver on its way to its first day: the crosser ----

// The crosser's box; its feet are on the ground at y 98.
export const BEAVER_BOX = "0 0 100 100";
const GROUND = 98;

// The beaver's gait: it walks 32 in one step of its legs (`legStep` in src/drawing.tsx), and lifts a foot 4 as it
// swings it forward. A leg's top is in the body at y 76, and its foot on the ground. On the page's 9 s pass that is
// about 2 steps a second on a narrow phone and 4.5 on a computer's screen: a brisk walk.
const GAIT: Gait = { step: 32, lift: 4, top: 76, foot: GROUND };

// The legs step as far as the beaver has walked, so a foot that is down stays where it is on the ground, and the arms
// swing with them: the free arm well, the arm with the briefcase a little. Each frame of a crossing they are set by
// where the drawing is on the screen, read from its box (`EachFrame` in src/drawing.tsx).
const stride = (group: SVGGElement) => {
  const drawing = group.ownerSVGElement as SVGSVGElement;
  const legs = [...group.querySelectorAll<SVGGElement>(".nj-step")].map((leg) => ({
    leg,
    late: leg.classList.contains("nj-step-b") ? 0.5 : 0,
  }));
  const arms = [...group.querySelectorAll<SVGGElement>(".nj-swing")].map((arm) => ({
    arm,
    late: arm.classList.contains("nj-swing-b") ? 0.5 : 0,
    swing: Number(arm.dataset.swing),
    shoulder: (arm.dataset.shoulder ?? "0 0").split(" ").map(Number),
  }));
  return () => {
    const { left, width, height } = drawing.getBoundingClientRect();
    if (!height) return;
    const view = drawing.viewBox.baseVal;
    const walked = left / Math.min(width / view.width, height / view.height) / GAIT.step;
    for (const { leg, late } of legs) leg.setAttribute("transform", legStep((((walked + late) % 1) + 1) % 1, GAIT));
    for (const { arm, late, swing, shoulder } of arms) {
      const turn = swing * Math.cos(2 * Math.PI * (walked + late));
      arm.setAttribute("transform", `rotate(${turn.toFixed(2)} ${shoulder[0]} ${shoulder[1]})`);
    }
  };
};

// A short leg, upright, its big dark foot on the ground, its top hidden in the body; `pair`: which of the two it steps
// with (none in a still picture).
const leg = (p: Place, x: number, fur: string, pair?: "a" | "b") => (
  <g className={pair ? `nj-step nj-step-${pair}` : undefined}>
    <rect
      x={p.x(x - 3.4)}
      y={p.y(76)}
      width={6.8 * p.s}
      height={19 * p.s}
      rx={3.2 * p.s}
      fill={fur}
      stroke={BEAVER_DEEP}
      strokeWidth={p.s}
    />
    <ellipse
      className="nj-foot"
      cx={p.x(x + 2.6)}
      cy={p.y(96.2)}
      rx={5.4 * p.s}
      ry={1.8 * p.s}
      fill={FOOT}
      stroke={BEAVER_DEEP}
      strokeWidth={0.8 * p.s}
    />
  </g>
);

// The free arm, behind the body, from its shoulder at (49, 55); it swings about the shoulder.
const freeArm = (p: Place, pair?: "a") => (
  <g
    className={pair ? "nj-swing nj-swing-a" : undefined}
    data-swing={pair ? 26 : undefined}
    data-shoulder={pair ? p.at(49, 55) : undefined}
  >
    {limb(`M${p.at(49, 55)} L${p.at(50.6, 63)} L${p.at(53, 69)}`, 4.6 * p.s, BEAVER_FAR, BEAVER_DEEP)}
    <circle cx={p.x(53.4)} cy={p.y(70)} r={2.6 * p.s} fill={BEAVER_FAR} stroke={BEAVER_DEEP} strokeWidth={0.8 * p.s} />
  </g>
);

// A briefcase from the side, `w` wide and `h` tall from its top at (x, y): its flap, its gold clasp, and its handle.
const caseBody = (p: Place, x: number, y: number, w: number, h: number) => (
  <>
    <rect
      className="nj-case"
      x={p.x(x)}
      y={p.y(y)}
      width={w * p.s}
      height={h * p.s}
      rx={2.2 * p.s}
      fill={LEATHER}
      stroke={LEATHER_DEEP}
      strokeWidth={1.1 * p.s}
    />
    <path d={`M${p.at(x + 0.6, y + h * 0.32)} H${p.x(x + w - 0.6)}`} stroke={LEATHER_DEEP} strokeWidth={0.8 * p.s} />
    <path d={`M${p.at(x + 2, y + 1.6)} H${p.x(x + w - 2)}`} stroke={LEATHER_LIGHT} strokeWidth={0.8 * p.s} strokeLinecap="round" />
    <rect
      x={p.x(x + w / 2 - 1.8)}
      y={p.y(y + h * 0.32 - 1.6)}
      width={3.6 * p.s}
      height={3.4 * p.s}
      rx={0.6 * p.s}
      fill={GOLD}
      stroke={GOLD_DEEP}
      strokeWidth={0.6 * p.s}
    />
  </>
);

// The near arm, from its shoulder at (53, 57), its paw round the handle of the briefcase that hangs from it.
const caseArm = (p: Place, pair?: "b") => (
  <g
    className={pair ? "nj-swing nj-swing-b" : undefined}
    data-swing={pair ? 10 : undefined}
    data-shoulder={pair ? p.at(53, 57) : undefined}
  >
    {limb(`M${p.at(53, 57)} L${p.at(54, 64.6)} L${p.at(55.4, 70.4)}`, 5 * p.s, BEAVER, BEAVER_DEEP)}
    <path
      className="nj-handle"
      d={`M${p.at(52, 75.4)} V${p.y(73.6)} C${p.at(52, 69.4)} ${p.at(59.4, 69.4)} ${p.at(59.4, 73.6)} V${p.y(75.4)}`}
      stroke={LEATHER_DEEP}
      strokeWidth={1.8 * p.s}
      fill="none"
    />
    {caseBody(p, 46, 74.6, 19.4, 12.6)}
    <circle className="nj-paw" cx={p.x(55.6)} cy={p.y(71.6)} r={2.8 * p.s} fill={BEAVER} stroke={BEAVER_DEEP} strokeWidth={0.8 * p.s} />
  </g>
);

// The walking beaver: upright and round, the far leg and arm behind the body, its tail out behind it.
const walker = (p: Place, moving: boolean) => (
  <>
    <g className={moving ? "nj-tail" : undefined}>
      <path d={`M${p.at(42.6, 80)} L${p.at(37.4, 82.4)}`} stroke={TAIL_RIM} strokeWidth={9.2 * p.s} strokeLinecap="round" />
      {paddle(p, 25.4, 84.4, 13, 5.2, -12, TAIL_RIM)}
      {limb(`M${p.at(42.6, 80)} L${p.at(37.4, 82.4)}`, 4.6 * p.s, TAIL, TAIL_DEEP)}
    </g>
    {freeArm(p, moving ? "a" : undefined)}
    {leg(p, 49, BEAVER_FAR, moving ? "a" : undefined)}
    <path
      className="nj-body"
      d={`M${p.at(44, 84)} C${p.at(36, 76)} ${p.at(36, 56)} ${p.at(48, 49)} C${p.at(58, 43)} ${p.at(70, 50)} ${p.at(70, 64)} C${p.at(70, 76)} ${p.at(64, 84)} ${p.at(56, 85)} C${p.at(51, 85.6)} ${p.at(47, 85.4)} ${p.at(44, 84)} Z`}
      fill={BEAVER}
      stroke={BEAVER_DEEP}
      strokeWidth={1.2 * p.s}
      strokeLinejoin="round"
    />
    <path
      d={`M${p.at(58, 54)} C${p.at(66, 56)} ${p.at(68, 70)} ${p.at(63, 80)} C${p.at(58, 76)} ${p.at(56.6, 62)} ${p.at(58, 54)} Z`}
      fill={BEAVER_LIGHT}
    />
    {leg(p, 58, BEAVER, moving ? "b" : undefined)}
    {collar(p, 63.4, 51.4)}
    <g className={moving ? "nj-tie" : undefined}>{tie(p, 63.4, 51.6, 16)}</g>
    {sideHead(p, 61, 35)}
    {caseArm(p, moving ? "b" : undefined)}
  </>
);

// The beaver sleds across the clouds on its briefcase, lying flat: it sits on it, its feet up on the front, its paw on
// the handle, its tail and its tie out behind it. The case's bottom is on the ground at y 98.
const sledder = (
  <>
    <g className="nj-whoosh">
      <path d="M7 88.6 H18 M4.6 92.8 H15.6 M8 96.4 H19.4" stroke={CLOUD_DEEP} strokeWidth="1.3" strokeLinecap="round" />
    </g>
    {paddle(AS_DRAWN, 14.6, 80.8, 11.6, 4.4, 2)}
    {limb("M31.4 79.4 L25.4 80.6", 4.2, TAIL, TAIL_DEEP)}
    <path
      className="nj-sled-handle"
      d="M60 85.4 V82.6 C60 79.2 69 79.2 69 82.6 V85.4"
      stroke={LEATHER_DEEP}
      strokeWidth="1.8"
      fill="none"
    />
    <rect className="nj-sled-case" x="22" y="85" width="52" height="13" rx="2.6" fill={LEATHER} stroke={LEATHER_DEEP} strokeWidth="1.1" />
    <path d="M22.6 89.4 H73.4" stroke={LEATHER_DEEP} strokeWidth="0.8" />
    <path d="M24.6 86.6 H71.4" stroke={LEATHER_LIGHT} strokeWidth="0.8" strokeLinecap="round" />
    <rect x="45.8" y="87.6" width="4.4" height="3.6" rx="0.6" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="0.6" />
    <path
      className="nj-sled-body"
      d="M30 84.6 C25 74 29 60 41 56 C51 53 58 62 57 72 C56.4 80 52 85 44 85.2 C38 85.4 33.4 85.4 30 84.6 Z"
      fill={BEAVER}
      stroke={BEAVER_DEEP}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path d="M47 62 C54 64 55 74 51 81 C47.6 77 46 69 47 62 Z" fill={BEAVER_LIGHT} />
    {limb("M46 80 L56.4 82.2", 6.2, BEAVER, BEAVER_DEEP)}
    <ellipse className="nj-sled-foot" cx="60.6" cy="83" rx="4.6" ry="2" fill={FOOT} stroke={BEAVER_DEEP} strokeWidth="0.8" />
    {collar(AS_DRAWN, 50.6, 60)}
    <g transform="rotate(70 50.6 60.2)">
      <g className="nj-sled-tie">{tie(AS_DRAWN, 50.6, 60.2, 12)}</g>
    </g>
    {sideHead(AS_DRAWN, 52.6, 45)}
    {limb("M46 64 L54.6 72.2 L62.6 79.4", 4.8, BEAVER, BEAVER_DEEP)}
    <circle className="nj-sled-paw" cx="63.8" cy="80.2" r="2.7" fill={BEAVER} stroke={BEAVER_DEEP} strokeWidth="0.8" />
  </>
);

export const beaver = (
  <>
    {moves}
    <EachFrame frame={stride}>
      <g className="nj-walk">{walker(AS_DRAWN, true)}</g>
    </EachFrame>
    <g className="nj-sled">{sledder}</g>
  </>
);

// ---- The new desk: the corner ----

// A leaf from its root at (x, y), `long`, turned `deg` from pointing right, with a pale vein along it.
const leaf = (x: number, y: number, deg: number, long: number) => (
  <g transform={`translate(${x} ${y}) rotate(${deg})`}>
    <path
      d={`M0 0 C${r(long * 0.3)} ${r(-long * 0.42)} ${r(long * 0.75)} ${r(-long * 0.38)} ${long} 0 C${r(long * 0.75)} ${r(long * 0.38)} ${r(long * 0.3)} ${r(long * 0.42)} 0 0 Z`}
      fill={LEAF}
      stroke={LEAF_DEEP}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    <path d={`M${r(long * 0.15)} 0 L${r(long * 0.8)} 0`} stroke={LEAF_LIGHT} strokeWidth="0.6" strokeLinecap="round" />
  </g>
);

// A plant in a pot: the stem rises from the soil at (13, 31), and its leaves are on the stem.
const PLANT = (
  <>
    {limb("M13 31 C13 24 12.4 18 13 11.4", 1.2, LEAF, LEAF_DEEP)}
    {leaf(13, 27.4, -150, 9.6)}
    {leaf(13, 23.4, -28, 10)}
    {leaf(12.8, 18.4, -158, 8.6)}
    {leaf(12.9, 14.4, -40, 8.4)}
    {leaf(13, 11.6, -100, 6.4)}
  </>
);

const steam = (x: number, nth: number) => (
  <path
    key={nth}
    className={`nj-steam nj-steam-${nth}`}
    d={`M${x} 18.4 C${x - 2.4} 15.4 ${x + 2.4} 13 ${x} 10 C${x - 1.6} 8 ${x} 6.4 ${x + 0.6} 5.6`}
    stroke={STEAM}
    strokeWidth="1.6"
    fill="none"
    strokeLinecap="round"
  />
);

export const newDesk = (
  <>
    {moves}
    {/* The steam, behind the mug's rim. */}
    {[34, 40, 46].map((x, nth) => steam(x, nth + 1))}
    {/* The plant's pot and the plant, which sways on its soil. */}
    <g className="nj-sway">{PLANT}</g>
    <path className="nj-pot" d="M5.6 33.6 H20.4 L18.8 44 H7.2 Z" fill={POT} stroke={POT_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <rect className="nj-soil" x="4.4" y="30.4" width="17.2" height="3.6" rx="0.8" fill={POT} stroke={POT_DEEP} strokeWidth="1" />
    {/* The mug. */}
    <path d="M53 26 C60.6 26 60.6 39.4 53 39.4" stroke={VIOLET} strokeWidth="3" fill="none" strokeLinecap="round" />
    <rect className="nj-mug" x="27" y="21" width="26" height="23" rx="3" fill={WHITE} stroke={VIOLET} strokeWidth="1.4" />
    <rect x="27.7" y="22.2" width="24.6" height="3.2" rx="1" fill={LIME} />
    <g className="nj-mug-words">{words("CONGRATS!", 40, 37.4, 6.8, 22, VIOLET_DEEP)}</g>
    {/* The desk: its top, its front, and two legs. */}
    <rect className="nj-desk" x="1" y="44" width="62" height="4.4" rx="1.2" fill={WOOD} stroke={WOOD_DEEP} strokeWidth="0.9" />
    <rect x="4" y="48.4" width="56" height="6.4" fill={WOOD_SIDE} stroke={WOOD_DEEP} strokeWidth="0.9" />
    <rect x="6" y="54.8" width="3.6" height="8" fill={WOOD_SIDE} stroke={WOOD_DEEP} strokeWidth="0.9" />
    <rect x="54.4" y="54.8" width="3.6" height="8" fill={WOOD_SIDE} stroke={WOOD_DEEP} strokeWidth="0.9" />
    <circle cx="20" cy="51.6" r="1" fill={WOOD_DEEP} />
    {/* A sticky note on the front of the desk, that flaps on its top edge. */}
    <g className="nj-flap">
      <rect className="nj-note-small" x="41" y="49.4" width="8.6" height="8.6" fill={LIME} stroke={LIME_DEEP} strokeWidth="0.8" />
      <path d={heartPath(45.3, 53.4, 2.2)} fill={VIOLET} />
    </g>
  </>
);

// ---- The beaver at its desk, waving: beside "Thank you" ----

// The beaver above its desk: its tail, its body, its collar and tie, `tieLong` below its knot, and its head.
const bust = (wag?: string, blink?: string, tieClass?: string, tieLong = 10) => (
  <>
    {/* The tail, up behind the beaver: a pale rim, so that it stands apart from a dark card too. */}
    <g className={wag}>
      {limb("M44.6 35.6 L47.4 29", 4.6, TAIL, TAIL_DEEP)}
      {paddle(AS_DRAWN, 51.2, 20.6, 11.6, 6, -64, TAIL_RIM, 0.9)}
    </g>
    <path
      className="nj-torso"
      d="M18 44 C17 32 22 26 33 26 C44 26 49 32 48 44 Z"
      fill={BEAVER}
      stroke={BEAVER_DEEP}
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
    <ellipse cx="33" cy="37" rx="7" ry="8" fill={BEAVER_LIGHT} />
    <path
      className="nj-collar"
      d={collarPath(AS_DRAWN, 33, 34.4)}
      fill={SHIRT}
      stroke={BEAVER_DEEP}
      strokeWidth="0.7"
      strokeLinejoin="round"
    />
    <g className={tieClass}>{tie(AS_DRAWN, 33, 35, tieLong)}</g>
    {/* The small ears, low on the sides of the head, then the head over them. */}
    {[22.4, 43.6].map((x) => (
      <circle key={x} cx={x} cy="12.6" r="1.9" fill={BEAVER_DEEP} stroke={BEAVER_DEEP} strokeWidth="1" />
    ))}
    <ellipse className="nj-face" cx="33" cy="16.8" rx="11.6" ry="10" fill={BEAVER} stroke={BEAVER_DEEP} strokeWidth="1.1" />
    <g className={blink}>{eyes(28.4, 37.6, 12.8, 1.7)}</g>
    {/* The two big front teeth, down from under the cheeks. */}
    <rect
      className="nj-front-teeth"
      x="29.2"
      y="21.4"
      width="7.6"
      height="8.4"
      rx="1.3"
      fill={TOOTH}
      stroke={BEAVER_DEEP}
      strokeWidth="0.9"
    />
    <path d="M33 21.8 V29.6" stroke={BEAVER_DEEP} strokeWidth="0.7" />
    {/* The two puffed cheeks, their whisker dots, and the wide dark nose on top of them. */}
    {[29.4, 36.6].map((x) => (
      <circle key={x} cx={x} cy="20.4" r="4" fill={BEAVER_LIGHT} stroke={BEAVER_DEEP} strokeWidth="0.8" />
    ))}
    {[
      [27.4, 20.6],
      [29.4, 21.8],
      [36.6, 21.8],
      [38.6, 20.6],
    ].map(([x, y]) => (
      <circle key={x} cx={x} cy={y} r="0.5" fill={BEAVER_DEEP} />
    ))}
    <ellipse cx="33" cy="17.2" rx="3.2" ry="2" fill={INK} />
  </>
);

// The beaver faces us over the top of its desk: its round head with its small ears, its two puffed cheeks and the two
// big front teeth under them, a collar and a tie, and both paws on the desk. Its flat tail stands up behind it on the
// right, and waves hello on its root. A plant stands on the desk, and a sticky note is on the desk's front. `wag`,
// `tieClass`, `plantClass`, `pop`: the classes of the tail, the tie, the plant, and the beaver above its desk: the page's
// moves, or the email picture's.
const atDesk = (wag: string, blink?: string, tieClass?: string, plantClass?: string, pop?: string) => (
  <>
    <g className={pop}>{bust(wag, blink, tieClass)}</g>
    {/* The desk, in front of the beaver: its top, a dark open space under it, a leg on the left, and a stack of three
        drawers on the right, with the sticky note on the top one. */}
    <rect className="nj-desk-under" x="12" y="42" width="29" height="11" fill={WOOD_SHADE} stroke={WOOD_DEEP} strokeWidth="0.9" />
    <rect className="nj-desk-leg" x="8" y="42" width="4.6" height="20" fill={WOOD_SIDE} stroke={WOOD_DEEP} strokeWidth="0.9" />
    <rect className="nj-desk-drawers" x="40" y="42" width="19" height="20" fill={WOOD_SIDE} stroke={WOOD_DEEP} strokeWidth="0.9" />
    <path d="M40.45 48.6 H58.55 M40.45 55.2 H58.55" stroke={WOOD_DEEP} strokeWidth="0.8" />
    <circle cx="49.5" cy="51.9" r="1" fill={WOOD_DEEP} />
    <circle cx="49.5" cy="58.6" r="1" fill={WOOD_DEEP} />
    <rect className="nj-desk-top" x="5" y="38" width="57" height="4.4" rx="1.2" fill={WOOD} stroke={WOOD_DEEP} strokeWidth="0.9" />
    <rect x="45.4" y="42.8" width="6.4" height="5" rx="0.6" fill={LIME} stroke={LIME_DEEP} strokeWidth="0.7" />
    <path d={heartPath(48.6, 45.1, 1.5)} fill={VIOLET} />
    {/* The arms, each paw resting on the desk's top. */}
    {limb("M21.6 31.6 L23 37.2", 4, BEAVER, BEAVER_DEEP)}
    {limb("M44.4 31.6 L43 37.2", 4, BEAVER, BEAVER_DEEP)}
    <circle className="nj-desk-paw" cx="23.4" cy="39" r="2.6" fill={BEAVER} stroke={BEAVER_DEEP} strokeWidth="0.8" />
    <circle cx="42.6" cy="39" r="2.6" fill={BEAVER} stroke={BEAVER_DEEP} strokeWidth="0.8" />
    {/* The plant on the desk, in its pot. */}
    <g className={plantClass}>
      {limb("M16 31.6 C16 28 15.6 25.6 16 23", 1, LEAF, LEAF_DEEP)}
      {leaf(16, 29.6, -150, 7)}
      {leaf(16, 27, -30, 7.4)}
      {leaf(16, 24, -100, 5.6)}
    </g>
    <path
      className="nj-desk-pot"
      d="M12.4 31 H19.6 L18.8 38 H13.2 Z"
      fill={POT}
      stroke={POT_DEEP}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
  </>
);

export const beaverThanks = (
  <>
    {moves}
    {atDesk("nj-wag", "nj-blink")}
  </>
);

// After a reply: the beaver at its desk behind a big sticky note that says what the reply means, with a strip of tape at
// its top, a little askew, and its corner curled up.
const stickyNote = (top: string, topLength: number, bottom: string, bottomLength: number) => (
  <>
    {moves}
    <g transform="translate(6.4 -0.6) scale(0.8)">{atDesk("nj-wag", "nj-blink")}</g>
    <path className="nj-note" d="M5 33 H59 V53 L50 62 H5 Z" fill={STICKY} stroke={STICKY_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <path d="M59 53 L50 62 L51.4 54.4 Z" fill={STICKY_CURL} stroke={STICKY_DEEP} strokeWidth="0.9" strokeLinejoin="round" />
    <rect x="26" y="30.6" width="12" height="4.8" transform="rotate(-8 32 33)" fill={VIOLET_LIGHT} opacity="0.8" />
    {words(top, 30, 45, 8.2, topLength, VIOLET_DEEP)}
    {words(bottom, 30, 55.4, 8.2, bottomLength, LIME_TEXT)}
  </>
);
export const cantWait = stickyNote("CAN'T", 24, "WAIT!", 26);
export const savingYouCake = stickyNote("SAVING YOU", 42, "SOME CAKE!", 37);

// ---- The link's picture and the email's: the beaver at its desk ----

// The same drawing as beside "Thank you", drawn in the picture's own units with no group above its moving parts placed,
// so each part turns about a point given in them (index.tsx): the beaver pops up from behind its desk, about the
// middle of its body's foot; then the tail turns on its root, the tie on its knot, and the plant on its soil. The
// beaver is at rest again before its tail and its tie move.
export const atTheDesk = atDesk("nj-pic-tail", undefined, "nj-pic-tie", "nj-pic-plant", "nj-pic-beaver");

// ---- What falls ----

// A briefcase, upright, its handle on top.
const briefcaseAt = (x: number, y: number, s: number, deg: number) => (
  <g transform={`translate(${x} ${y}) rotate(${deg}) scale(${s})`}>
    <path d="M-6 -11 V-14 C-6 -18 6 -18 6 -14 V-11" stroke={LEATHER_DEEP} strokeWidth={2.6} fill="none" />
    {caseBody(placed(1, 0, 0), -18, -11, 36, 24)}
  </g>
);
export const briefcase = briefcaseAt(32, 34, 1.3, -10);

// Coffee to go: a paper cup with its sleeve and a lid.
export const coffeeToGo = (
  <g transform="rotate(12 32 32)">
    <path d="M18 18 H46 L42.4 58 H21.6 Z" fill={CUP} stroke={SLEEVE_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M19.4 30 H44.6 L43.2 46 H20.8 Z" fill={SLEEVE} stroke={SLEEVE_DEEP} strokeWidth="1.1" strokeLinejoin="round" />
    <rect x="15.4" y="12.6" width="33.2" height="6.4" rx="2.4" fill={LID} />
    <path d="M19 12.6 C20 7.6 44 7.6 45 12.6 Z" fill={LID} />
    <rect x="35" y="9" width="5" height="1.8" rx="0.9" fill={STEEL} />
  </g>
);

// A sticky note with its corner curled, and a mark drawn on it.
const sticky = (fill: string, edge: string, mark: ReactNode, deg: number) => (
  <g transform={`rotate(${deg} 32 32)`}>
    <path d="M10 10 H54 V44 L44 54 H10 Z" fill={fill} stroke={edge} strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M54 44 L44 54 L45.6 45.6 Z" fill={edge} opacity="0.55" />
    {mark}
  </g>
);
export const stickyCheck = sticky(
  STICKY,
  STICKY_DEEP,
  <path d="M19 31 L28 40 L45 21" stroke={LIME_DEEP} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  -8,
);
export const stickyHeart = sticky(PINK, PINK_DEEP, <path d={heartPath(32, 30, 11)} fill={VIOLET} />, 10);
export const stickyStar = sticky(LIME, LIME_DEEP, glint(32, 31, 14, VIOLET), -14);

// A name badge: HELLO! in a violet band, and a blank line for a name.
export const helloBadge = (
  <g transform="rotate(-8 32 32)">
    <rect x="5" y="14" width="54" height="36" rx="4" fill={WHITE} stroke={VIOLET_DEEP} strokeWidth="1.3" />
    <path className="nj-badge-band" d="M5.65 18 A3.35 3.35 0 0 1 9 14.65 H55 A3.35 3.35 0 0 1 58.35 18 V30 H5.65 Z" fill={VIOLET} />
    {words("HELLO!", 32, 27, 10, 30, WHITE)}
    <path d="M13 42 H51" stroke={STEEL} strokeWidth="1.4" strokeLinecap="round" />
  </g>
);

// A paper clip.
export const paperClip = (
  <g transform="rotate(-30 32 32)">
    <path
      d="M36 14 V46 C36 52 28 52 28 46 V18 C28 10 42 10 42 18 V44 C42 56 22 56 22 44 V22"
      stroke={STEEL_DEEP}
      strokeWidth="3.6"
      fill="none"
      strokeLinecap="round"
    />
    <path
      d="M36 14 V46 C36 52 28 52 28 46 V18 C28 10 42 10 42 18 V44 C42 56 22 56 22 44 V22"
      stroke={STEEL}
      strokeWidth="1.8"
      fill="none"
      strokeLinecap="round"
    />
  </g>
);

// A plant in a pot, for a new desk.
export const pottedPlant = (
  <>
    {limb("M32 40 C32 30 31 22 32 12", 1.6, LEAF, LEAF_DEEP)}
    {leaf(32, 36, -150, 14)}
    {leaf(32, 30, -30, 14)}
    {leaf(31.8, 23, -155, 12)}
    {leaf(31.9, 17, -35, 11)}
    {leaf(32, 12.6, -95, 8)}
    <path d="M21 44 H43 L40.6 59 H23.4 Z" fill={POT} stroke={POT_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <rect x="19" y="39.4" width="26" height="5.2" rx="1.2" fill={POT} stroke={POT_DEEP} strokeWidth="1.2" />
  </>
);

// A lanyard with a key card: the strap, its clip, and the card with a little face and two lines.
export const lanyard = (
  <g transform="rotate(8 32 32)">
    <path d="M18 4 L29 30 M46 4 L35 30" stroke={SKY} strokeWidth="3.4" strokeLinecap="round" />
    <rect x="28.4" y="28" width="7.2" height="6" rx="1.4" fill={STEEL} stroke={STEEL_DEEP} strokeWidth="1" />
    <rect x="16" y="33" width="32" height="27" rx="3" fill={WHITE} stroke={SKY_DEEP} strokeWidth="1.3" />
    <rect x="19.4" y="38" width="10" height="11" rx="1.4" fill={VIOLET_LIGHT} />
    <circle cx="24.4" cy="41.6" r="2.4" fill={VIOLET} />
    <path d="M20.6 48.6 C21 45 27.8 45 28.2 48.6 Z" fill={VIOLET} />
    <path d="M33 41 H44 M33 46 H41" stroke={STEEL} strokeWidth="1.6" strokeLinecap="round" />
    <rect x="19" y="53" width="26" height="3" rx="1.2" fill={LIME} />
  </g>
);

// A little rocket, off to a good start: violet, with a round window, lime fins, and a flame that flickers.
export const rocket = (
  <g transform="rotate(35 32 32)">
    <g className="nj-flicker">
      <path d="M27 48 C27 56 32 62 32 62 C32 62 37 56 37 48 Z" fill={FLAME} />
      <path d="M29.6 48 C29.6 53 32 57 32 57 C32 57 34.4 53 34.4 48 Z" fill={STICKY} />
    </g>
    <path d="M24 40 L16 50 L25 48 Z M40 40 L48 50 L39 48 Z" fill={LIME} stroke={LIME_DEEP} strokeWidth="1.1" strokeLinejoin="round" />
    <path
      d="M32 4 C42 12 42 30 39 48 H25 C22 30 22 12 32 4 Z"
      fill={VIOLET}
      stroke={VIOLET_DEEP}
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    <circle cx="32" cy="24" r="5.4" fill={SKY} stroke={WHITE} strokeWidth="1.8" />
  </g>
);

// A pop of confetti: bits of paper, and two glints.
export const confetti = (
  <>
    <rect x="10" y="12" width="9" height="5" rx="1" transform="rotate(-24 14.5 14.5)" fill={VIOLET} />
    <rect x="40" y="9" width="9" height="5" rx="1" transform="rotate(30 44.5 11.5)" fill={LIME} stroke={LIME_DEEP} strokeWidth="0.6" />
    <rect x="24" y="40" width="9" height="5" rx="1" transform="rotate(14 28.5 42.5)" fill={PINK} />
    <path d="M44 34 L52 30 L50 39 Z" fill={STICKY} stroke={STICKY_DEEP} strokeWidth="0.7" strokeLinejoin="round" />
    <path d="M8 44 C12 40 14 48 18 44 C22 40 24 48 28 44" stroke={SKY} strokeWidth="2.6" fill="none" strokeLinecap="round" />
    <circle cx="36" cy="54" r="3.4" fill={VIOLET} />
    <circle cx="22" cy="26" r="2.6" fill={STICKY} stroke={STICKY_DEEP} strokeWidth="0.6" />
    <g className="nj-twinkle">{glint(34, 22, 7, VIOLET)}</g>
    <g className="nj-twinkle nj-twinkle-late">{glint(52, 50, 6, LIME_DEEP)}</g>
  </>
);

// A hedgehog peeks out of a briefcase: it calls "You got this!"
export const hedgehogInCase = (
  <>
    <path
      d="M14 34 C12 24 18 14 28 12 L30 8 L33 12 L37 9 L39 13 L44 12 L44 17 L49 18 L47 23 L52 26 L48 29 L50 34 Z"
      fill={QUILL}
      stroke={QUILL_DEEP}
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
    <path
      d="M22 34 C20 26 26 20 33 21 C40 22 44 28 42 34 Z"
      fill={HEDGEHOG_LIGHT}
      stroke={QUILL_DEEP}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    {eyes(28.6, 36.6, 27.4, 1.6)}
    <circle cx="32.6" cy="31" r="1.6" fill={INK} />
    {caseBody(placed(1, 0, 0), 8, 34, 48, 24)}
  </>
);

// ---- The two by the maker's line ----

// The beaver above its desk, drawn large: at the maker's size a beaver walking from the side is too small to know.
export const littleBeaver = <g transform="translate(-21.8 -0.4) scale(1.4)">{bust(undefined, undefined, undefined, 6.6)}</g>;

export const littleNote = (
  <>
    {moves}
    {sticky(STICKY, STICKY_DEEP, <path d={heartPath(32, 30, 11)} fill={VIOLET} />, -6)}
  </>
);

// ---- The small things that fall ----

export const small: ReactNode[] = [
  <g key="a">
    <rect x="14" y="20" width="36" height="24" rx="3" transform="rotate(-20 32 32)" fill={VIOLET} stroke={VIOLET_DEEP} strokeWidth="2" />
  </g>,
  <g key="b">
    <path d="M32 8 L56 52 H8 Z" fill={LIME} stroke={LIME_DEEP} strokeWidth="2.4" strokeLinejoin="round" />
  </g>,
  <g key="c">
    <path
      d="M8 40 C14 28 20 52 28 40 C34 28 40 52 48 40 C52 34 54 34 56 36"
      stroke={PINK}
      strokeWidth="6"
      fill="none"
      strokeLinecap="round"
    />
  </g>,
  <g key="d">
    <circle cx="32" cy="32" r="22" fill={STICKY} stroke={STICKY_DEEP} strokeWidth="2.4" />
  </g>,
  <g key="e">
    <path d="M10 10 H54 V44 L44 54 H10 Z" fill={STICKY} stroke={STICKY_DEEP} strokeWidth="2.4" strokeLinejoin="round" />
  </g>,
  <g key="f">
    <rect x="12" y="22" width="40" height="20" rx="3" transform="rotate(24 32 32)" fill={SKY} stroke={SKY_DEEP} strokeWidth="2" />
  </g>,
  <g key="g">{glint(32, 32, 28, LIME_DEEP)}</g>,
  <g key="h">
    <path d={heartPath(32, 30, 20)} fill={PINK} stroke={PINK_DEEP} strokeWidth="2.2" />
  </g>,
];
