import type { ReactNode } from "react";
import { EachFrame, eye, eyes } from "../../drawing";

// A date out, at any time of day: two foxes ride by on a tandem bicycle, and the front fox rings the bell once a pass.
// The back fox's scarf flutters. In the corner, a café table for two: by day under an open striped umbrella
// (`cafeDay`), in the evening with the umbrella folded and tied beside it, a lit string of lights over it, and a small
// candle on it (`cafeEvening`). Milkshakes, roller skates, music notes, a bowling pin, a bicycle bell, and ice-cream
// cones fall: nothing of the day or the night. Beside "Thank you", the two foxes share one milkshake with two straws.
// The two foxes are the same kind, with no mark of a gender. No hearts, no ring, no ticket, no glass that clinks.

const FOX = "#e8792e";
const FOX_FAR = "#c25f1c";
const FOX_SHADE = "#9a4716";
const FOX_DEEP = "#6e2e0c";
const FOX_LIGHT = "#fff3e4";
const SOCK = "#3a2824";
const FRAME = "#2f6b5c";
const FRAME_DEEP = "#163a31";
const TYRE = "#2c2a33";
const RIM = "#cfc8bf";
const SPOKE = "#a29a90";
const SADDLE = "#5a3526";
const STEEL = "#c3ccd2";
const STEEL_DEEP = "#55606a";
const BRASS = "#e2b64e";
const BRASS_DEEP = "#8a6612";
const MUSTARD = "#e9b949";
const MUSTARD_DEEP = "#8a6510";
const TERRACOTTA = "#c8603e";
const TERRACOTTA_DEEP = "#6e2a16";
const CREAM = "#fbf1e4";
const CREAM_DEEP = "#a8907a";
const MARBLE = "#f4ece0";
const IRON = "#3a3431";
const RATTAN = "#c99a62";
const RATTAN_DEEP = "#6a4422";
const CUP = "#ffffff";
const COCOA = "#6b3a2c";
const COCOA_TEXT = "#5a2a1c";
const STEAM = "#cbbcae";
const GLASS = "#e6f2f6";
const GLASS_DEEP = "#7a95a3";
const SHAKE = "#b98a62";
const SHAKE_DEEP = "#7a5232";
const CHERRY = "#c8243a";
const CHERRY_DEEP = "#6e0f1c";
const STEM = "#3f7a2e";
const SLATE = "#2e3d39";
const CHALK = "#fbf1e4";
const WOOD = "#b07a48";
const WOOD_DEEP = "#5a3a1c";
const BULB = "#ffd56b";
const BULB_DEEP = "#a8781a";
const GLOW = "#ffde80";
const WAX = "#fbf3e6";
const JAR = "#e8a65a";
const FLAME = "#ff9a3c";
const FLAME_CORE = "#ffe08a";
const RAIN = "#8fc4dc";
const RAIN_DEEP = "#3a7a98";
const CONE = "#e0a35c";
const CONE_DEEP = "#8a5420";
const SCOOP = "#f6e3c4";
const SCOOP_DEEP = "#a88456";
const PIN = "#fbf7f2";
const PIN_DEEP = "#8a8078";
const INK = "#2c2a33";
const WHITE = "#ffffff";

const r = (n: number) => +n.toFixed(2);

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, and each loop ends as it starts. A part
// turns about a point on itself, in the drawing's own units, where no group above it is placed or moves.
// - The bicycle rolls: its wheels turn and the foxes pedal as far as it has gone, set by `ride` below, not by a style.
//   The crosser sets `rolls`, so the page does not rock it, also in the opening flight. Once in each pass, while the
//   bicycle is on the screen at 320, 390, and 1280 px, the front fox rings the bell: the bell shakes on its foot and two
//   rings show beside it. That move runs with the pass (`.go`, the page's 9 s `strut` in styles.css), so its 9 s must
//   stay the pass's. The back fox's scarf flutters on its knot.
// - The corner, once in each pass, from 62% to 89% of it: the bicycle is on the screen then at 320, 390, and 1280 px,
//   and passes behind the corner for part of it (from about 62% at 320 px, from about 82% at 1280 px). By day the
//   umbrella's fringe sways, most as the pass ends; in the evening the bulbs glow brighter, one after another from left
//   to right. Those moves read the pass from the scene (`.scene:has(.strutter.go)`), so their 9 s must stay the pass's
//   too. The steam over the cups curls up in each 4 s, and the candle's flame flickers. Nothing folds or lights up on
//   the screen: the page draws the corner of the event's time of day.
// - Beside "Thank you": the foxes blink, and their tails swish on their roots.
// - Falling: the music notes rock, and the bell's shine twinkles.
const moves = (
  <style>{`.dt-rings { opacity: 0 }
@media (prefers-reduced-motion: no-preference) {
.dt-scarf { transform-box: view-box; transform-origin: 38.4px 42.6px; animation: dt-scarf 0.36s ease-in-out infinite alternate }
.dt-bell { transform-box: view-box; transform-origin: 79.6px 58.4px }
.go .dt-bell { animation: dt-bell 9s linear both }
.go .dt-rings { animation: dt-rings 9s linear both }
.dt-fringe { transform-box: view-box; transform-origin: 32px 18px }
.scene:has(.strutter.go) .dt-fringe { animation: dt-fringe 9s ease-in-out both }
.dt-glow { transform-box: fill-box; transform-origin: 50% 50% }
.scene:has(.strutter.go) .dt-glow { animation: dt-glow 9s ease-in-out both }
.scene:has(.strutter.go) .dt-glow-2 { animation-delay: 0.25s }
.scene:has(.strutter.go) .dt-glow-3 { animation-delay: 0.5s }
.scene:has(.strutter.go) .dt-glow-4 { animation-delay: 0.75s }
.scene:has(.strutter.go) .dt-glow-5 { animation-delay: 1s }
.dt-steam { animation: dt-steam 4s ease-out infinite }
.dt-steam-2 { animation-delay: -2s }
.dt-flame { transform-box: fill-box; transform-origin: 50% 100%; animation: dt-flame 0.5s ease-in-out infinite alternate }
.dt-blink { transform-box: fill-box; transform-origin: 50% 50%; animation: dt-blink 4.2s ease-in-out infinite }
.dt-swish-left { transform-box: view-box; transform-origin: 10.6px 51px; animation: dt-swish-left 2.4s ease-in-out infinite }
.dt-swish-right { transform-box: view-box; transform-origin: 53.4px 51px; animation: dt-swish-right 2.4s ease-in-out infinite }
.dt-rock { transform-box: fill-box; transform-origin: 50% 50%; animation: dt-rock 1.6s ease-in-out infinite }
.dt-twinkle { transform-box: fill-box; transform-origin: 50% 50%; animation: dt-twinkle 1.8s ease-in-out infinite }
}
@keyframes dt-scarf { from { transform: rotate(-7deg) } to { transform: rotate(6deg) } }
@keyframes dt-bell { 0%, 24%, 34%, 100% { transform: none } 25.4% { transform: rotate(-18deg) } 26.8% { transform: rotate(15deg) } 28.2% { transform: rotate(-12deg) } 29.6% { transform: rotate(9deg) } 31% { transform: rotate(-5deg) } 32.4% { transform: rotate(3deg) } }
@keyframes dt-rings { 0%, 24.6%, 34%, 100% { opacity: 0 } 25.6%, 32% { opacity: 1 } }
@keyframes dt-fringe { 0%, 62%, 89%, 100% { transform: none } 67% { transform: skewX(-5deg) } 73% { transform: skewX(5deg) } 79% { transform: skewX(-7deg) } 84% { transform: skewX(8deg) } 87% { transform: skewX(-4deg) } }
@keyframes dt-glow { 0%, 60%, 74%, 100% { transform: none; opacity: 0.55 } 66% { transform: scale(1.4); opacity: 1 } }
@keyframes dt-steam { 0% { transform: translateY(2px); opacity: 0 } 20% { opacity: 0.9 } 70% { opacity: 0.7 } 100% { transform: translateY(-5px); opacity: 0 } }
@keyframes dt-flame { from { transform: none } to { transform: scale(0.82, 0.88) } }
@keyframes dt-blink { 0%, 44%, 48%, 100% { transform: none } 46% { transform: scaleY(0.1) } }
@keyframes dt-swish-left { 0%, 100% { transform: none } 50% { transform: rotate(-10deg) } }
@keyframes dt-swish-right { 0%, 100% { transform: none } 50% { transform: rotate(10deg) } }
@keyframes dt-rock { 0%, 100% { transform: none } 25% { transform: rotate(-10deg) } 75% { transform: rotate(10deg) } }
@keyframes dt-twinkle { 0%, 100% { transform: scale(0.7); opacity: 0.6 } 50% { transform: scale(1.15); opacity: 1 } }`}</style>
);

// ---- Shapes the look draws more than once ----

// A limb, a tube, or a stem: a round-ended stroke with an outline, from `d`.
const limb = (d: string, width: number, fill: string, edge: string, className?: string) => (
  <g className={className}>
    <path d={d} stroke={edge} strokeWidth={width + 1.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} stroke={fill} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </g>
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

type Point = [number, number];

// A milkshake in a soda glass, its foot on the table at (x, foot), `s` times the size beside "Thank you": the glass,
// the shake in it, the whipped cream over its rim, and a cherry on top. `cherry`: the class of the cherry.
const shakeGlass = (x: number, foot: number, s = 1, cherry?: string) => {
  const at = (dx: number, dy: number) => `${r(x + dx * s)} ${r(foot + dy * s)}`;
  return (
    <>
      <ellipse cx={x} cy={r(foot - 1 * s)} rx={r(6 * s)} ry={r(1.4 * s)} fill={GLASS} stroke={GLASS_DEEP} strokeWidth={r(0.8 * s)} />
      <path
        d={`M${at(-1, -1.4)} V${r(foot - 5 * s)} H${r(x + 1 * s)} V${r(foot - 1.4 * s)} Z`}
        fill={GLASS}
        stroke={GLASS_DEEP}
        strokeWidth={r(0.7 * s)}
      />
      <path
        className="dt-glass"
        d={`M${at(-7, -27)} L${at(-4.4, -6.4)} C${at(-4, -4.6)} ${at(4, -4.6)} ${at(4.4, -6.4)} L${at(7, -27)} Z`}
        fill={GLASS}
        stroke={GLASS_DEEP}
        strokeWidth={r(0.9 * s)}
        strokeLinejoin="round"
      />
      <path
        className="dt-shake"
        d={`M${at(-6.3, -25)} L${at(-4, -7.2)} C${at(-3.6, -5.8)} ${at(3.6, -5.8)} ${at(4, -7.2)} L${at(6.3, -25)} Z`}
        fill={SHAKE}
        stroke={SHAKE_DEEP}
        strokeWidth={r(0.5 * s)}
      />
      <path d={`M${at(-4.6, -22)} L${at(-3.4, -10)}`} stroke={WHITE} strokeWidth={r(1 * s)} strokeLinecap="round" opacity="0.8" />
      <path
        className="dt-cream"
        d={`M${at(-8, -26.4)} C${at(-9.4, -30)} ${at(-5.4, -32.6)} ${at(-3.4, -31)} C${at(-2.6, -35)} ${at(3, -35.4)} ${at(3.8, -31.4)} C${at(6.4, -32.8)} ${at(9.6, -30)} ${at(8, -26.4)} Z`}
        fill={CREAM}
        stroke={CREAM_DEEP}
        strokeWidth={r(0.8 * s)}
        strokeLinejoin="round"
      />
      <g className={cherry}>
        <path
          d={`M${at(0.4, -36.4)} C${at(1, -39)} ${at(2.6, -40.4)} ${at(4, -41)}`}
          stroke={STEM}
          strokeWidth={r(0.8 * s)}
          fill="none"
          strokeLinecap="round"
        />
        <circle
          className="dt-cherry"
          cx={r(x)}
          cy={r(foot - 35 * s)}
          r={r(2.4 * s)}
          fill={CHERRY}
          stroke={CHERRY_DEEP}
          strokeWidth={r(0.7 * s)}
        />
        <circle cx={r(x - 0.8 * s)} cy={r(foot - 35.8 * s)} r={r(0.6 * s)} fill={WHITE} />
      </g>
    </>
  );
};

// A striped straw from `from` (in the shake) to `to`, `width` wide: terracotta with cream stripes.
const straw = (from: Point, to: Point, width: number, className?: string) => {
  const d = `M${from[0]} ${from[1]} L${to[0]} ${to[1]}`;
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  return (
    <g className={className}>
      <path d={d} stroke={TERRACOTTA_DEEP} strokeWidth={width + 0.9} strokeLinecap="round" />
      <path d={d} stroke={CREAM} strokeWidth={width} strokeLinecap="round" />
      <path d={d} stroke={TERRACOTTA} strokeWidth={width} strokeDasharray={`${r(long / 9)} ${r(long / 9)}`} />
    </g>
  );
};

// ---- Two foxes on a tandem bicycle: the crosser ----

// The crosser's box; the wheels are on the ground at y 98.
export const TANDEM_BOX = "0 0 100 100";
const GROUND = 98;
// The wheels: their hubs, and how far from a hub to the ground. A wheel turns 1 radian as the bicycle rolls this far.
const WHEEL = 13;
const HUBS: Point[] = [
  [15, GROUND - WHEEL],
  [86, GROUND - WHEEL],
];
// The cranks, one for each fox, linked by a chain, so the two foxes pedal together; `CRANK` long. A crank turns once
// for each `GEAR` turns of the wheels, and starts at `FIRST_TURN` (radians, clockwise from pointing forward).
const CRANKS: Point[] = [
  [34, 84],
  [63, 84],
];
const CRANK = 5.4;
const GEAR = 2.2;
const FIRST_TURN = 0.7;
// Each fox's hip, on its saddle, and its leg: the thigh and the shin.
const HIPS: Point[] = [
  [28, 63],
  [57, 63],
];
const THIGH = 14;
const SHIN = 13.4;

// Where a fox's foot is, and its knee, with its crank turned `turn` radians: the paw rests on the pedal, and the knee
// is the one point `THIGH` from the hip and `SHIN` from the paw, in front of the leg.
export const legAt = (hip: Point, crank: Point, turn: number) => {
  const pedal: Point = [crank[0] + CRANK * Math.cos(turn), crank[1] + CRANK * Math.sin(turn)];
  const paw: Point = [pedal[0] + 0.6, pedal[1] - 1.5];
  const [dx, dy] = [paw[0] - hip[0], paw[1] - hip[1]];
  const d = Math.min(Math.hypot(dx, dy), THIGH + SHIN - 0.01);
  const along = (THIGH ** 2 - SHIN ** 2 + d ** 2) / (2 * d);
  const off = Math.sqrt(Math.max(THIGH ** 2 - along ** 2, 0));
  const [ux, uy] = [dx / Math.hypot(dx, dy), dy / Math.hypot(dx, dy)];
  const middle: Point = [hip[0] + ux * along, hip[1] + uy * along];
  const knees: Point[] = [
    [middle[0] - uy * off, middle[1] + ux * off],
    [middle[0] + uy * off, middle[1] - ux * off],
  ];
  const knee = knees[0][0] > knees[1][0] ? knees[0] : knees[1];
  return { pedal, paw, knee };
};
const legPath = (hip: Point, knee: Point, paw: Point) =>
  `M${r(hip[0])} ${r(hip[1])} L${r(knee[0])} ${r(knee[1])} L${r(paw[0])} ${r(paw[1])}`;

// The wheels turn and the cranks with them as far as the bicycle has rolled, so a wheel does not skid on the ground and
// a paw stays on its pedal. Each frame of a crossing they are set by where the drawing is on the screen, read from its
// box (`EachFrame` in src/drawing.tsx).
const ride = (group: SVGGElement) => {
  const drawing = group.ownerSVGElement as SVGSVGElement;
  const wheels = [...group.querySelectorAll<SVGGElement>(".dt-spokes")];
  const cranks = [...group.querySelectorAll<SVGGElement>(".dt-crank")];
  const legs = [...group.querySelectorAll<SVGGElement>(".dt-leg")].map((leg) => ({
    leg,
    rider: Number(leg.dataset.rider),
    late: Number(leg.dataset.late),
    paths: [...leg.querySelectorAll("path")],
    paw: leg.querySelector(".dt-paw") as SVGEllipseElement,
  }));
  return () => {
    const { left, width, height } = drawing.getBoundingClientRect();
    if (!height) return;
    const view = drawing.viewBox.baseVal;
    const rolled = left / Math.min(width / view.width, height / view.height);
    const wheel = rolled / WHEEL;
    const crank = FIRST_TURN + wheel / GEAR;
    for (const [nth, spokes] of wheels.entries())
      spokes.setAttribute("transform", `rotate(${r((wheel * 180) / Math.PI)} ${HUBS[nth][0]} ${HUBS[nth][1]})`);
    for (const one of cranks) {
      const [rider, late] = [Number(one.dataset.rider), Number(one.dataset.late)];
      one.setAttribute("transform", `rotate(${r(((crank + late * Math.PI) * 180) / Math.PI)} ${CRANKS[rider][0]} ${CRANKS[rider][1]})`);
    }
    for (const { rider, late, paths, paw } of legs) {
      const at = legAt(HIPS[rider], CRANKS[rider], crank + late * Math.PI);
      for (const path of paths) path.setAttribute("d", legPath(HIPS[rider], at.knee, at.paw));
      paw.setAttribute("cx", String(r(at.paw[0] + 1)));
      paw.setAttribute("cy", String(r(at.paw[1] + 0.4)));
    }
  };
};

// A wheel: its tyre, its rim, and six spokes that turn about the hub, with a reflector on one of them.
const wheel = ([x, y]: Point) => (
  <>
    <circle className="dt-tyre" cx={x} cy={y} r={WHEEL - 1.3} fill="none" stroke={TYRE} strokeWidth="2.6" />
    <circle cx={x} cy={y} r={WHEEL - 3} fill="none" stroke={RIM} strokeWidth="1" />
    <g className="dt-spokes" transform={`rotate(0 ${x} ${y})`}>
      <path
        d={[0, 60, 120]
          .map((deg) => {
            const [c, s] = [Math.cos((deg * Math.PI) / 180) * (WHEEL - 3.4), Math.sin((deg * Math.PI) / 180) * (WHEEL - 3.4)];
            return `M${r(x - c)} ${r(y - s)} L${r(x + c)} ${r(y + s)}`;
          })
          .join(" ")}
        stroke={SPOKE}
        strokeWidth="0.6"
      />
      <rect
        className="dt-reflector"
        x={x + 4.2}
        y={y - 0.9}
        width="2.6"
        height="1.8"
        rx="0.5"
        fill={TERRACOTTA}
        stroke={TERRACOTTA_DEEP}
        strokeWidth="0.4"
      />
    </g>
    <circle cx={x} cy={y} r="1.5" fill={STEEL} stroke={STEEL_DEEP} strokeWidth="0.6" />
  </>
);

// A crank: its arm from the chainring and a pedal at its end; `late`, half a turn later for the far one.
const crankArm = (rider: number, late: 0 | 1, edge: string) => {
  const [x, y] = CRANKS[rider];
  return (
    <g
      className="dt-crank"
      data-rider={rider}
      data-late={late}
      transform={`rotate(${r(((FIRST_TURN + late * Math.PI) * 180) / Math.PI)} ${x} ${y})`}
    >
      <path d={`M${x} ${y} H${x + CRANK}`} stroke={edge} strokeWidth="1.6" strokeLinecap="round" />
      <circle className="dt-pedal" cx={x + CRANK} cy={y} r="1.3" fill={IRON} />
    </g>
  );
};

// A fox's leg from its hip on the saddle to its paw on the pedal, bent at the knee, in a dark sock below the knee.
const leg = (rider: number, late: 0 | 1, fur: string) => {
  const at = legAt(HIPS[rider], CRANKS[rider], FIRST_TURN + late * Math.PI);
  const d = legPath(HIPS[rider], at.knee, at.paw);
  return (
    <g className="dt-leg" data-rider={rider} data-late={late}>
      <path d={d} stroke={FOX_DEEP} strokeWidth="5.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} stroke={fur} strokeWidth="4.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <ellipse
        className="dt-paw"
        cx={r(at.paw[0] + 1)}
        cy={r(at.paw[1] + 0.4)}
        rx="2.8"
        ry="1.6"
        fill={SOCK}
        stroke={FOX_DEEP}
        strokeWidth="0.6"
      />
    </g>
  );
};

// A fox seen from the side, facing right, about its head (cx, cy): its far ear, its head, its near ear, its long snout
// with the pale jaw under it and the dark nose at its tip, and its eye.
const sideHead = (cx: number, cy: number) => (
  <>
    <path
      d={`M${cx - 4.4} ${cy - 3.4} L${cx - 3.6} ${cy - 12.4} L${cx + 0.8} ${cy - 5.2} Z`}
      fill={FOX_FAR}
      stroke={FOX_DEEP}
      strokeWidth="0.7"
      strokeLinejoin="round"
    />
    <circle className="dt-head" cx={cx} cy={cy} r="6.2" fill={FOX} stroke={FOX_DEEP} strokeWidth="0.9" />
    <ellipse cx={cx + 1} cy={cy + 3.4} rx="3.8" ry="2.4" transform={`rotate(-12 ${cx + 1} ${cy + 3.4})`} fill={FOX_LIGHT} />
    <path
      className="dt-snout"
      d={`M${cx + 1.6} ${cy - 3.6} C${cx + 6} ${cy - 3.4} ${cx + 9.4} ${cy - 0.8} ${cx + 11.6} ${cy + 1.2} C${cx + 10} ${cy + 2.8} ${cx + 6} ${cy + 3.4} ${cx + 2.4} ${cy + 3.4} Z`}
      fill={FOX}
      stroke={FOX_DEEP}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    <path
      d={`M${cx + 3.4} ${cy + 3.1} C${cx + 6} ${cy + 3} ${cx + 8.6} ${cy + 2.6} ${cx + 10.6} ${cy + 1.8}`}
      stroke={FOX_LIGHT}
      strokeWidth="0.9"
      fill="none"
      strokeLinecap="round"
    />
    <circle cx={cx + 11.2} cy={cy + 1} r="1.3" fill={INK} />
    <path
      d={`M${cx - 2} ${cy - 4.6} L${cx - 1} ${cy - 13.2} L${cx + 3.2} ${cy - 5} Z`}
      fill={FOX}
      stroke={FOX_DEEP}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    <path d={`M${cx - 0.9} ${cy - 6} L${cx - 0.6} ${cy - 11} L${cx + 1.6} ${cy - 6.2} Z`} fill={SOCK} />
    {eye(cx + 3.6, cy - 1.2, 1.4)}
  </>
);

// A fox's bushy tail, from under its rump at (x, y), back and down, with a pale tip.
const sideTail = (x: number, y: number) => (
  <>
    <path
      className="dt-tail"
      d={`M${x} ${y - 1.6} C${x - 4} ${y - 3} ${x - 10} ${y} ${x - 12.6} ${y + 5} C${x - 12} ${y + 7.4} ${x - 9} ${y + 7} ${x - 7} ${y + 5.2} C${x - 4.6} ${y + 3.4} ${x - 2} ${y + 2.4} ${x + 0.6} ${y + 1.6} Z`}
      fill={FOX}
      stroke={FOX_DEEP}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    <path
      d={`M${x - 10.4} ${y + 1.6} C${x - 11.8} ${y + 3} ${x - 12.8} ${y + 4} ${x - 12.6} ${y + 5} C${x - 12} ${y + 7.4} ${x - 9} ${y + 7} ${x - 7.6} ${y + 5.6} C${x - 8.4} ${y + 4.6} ${x - 9.4} ${y + 3} ${x - 10.4} ${y + 1.6} Z`}
      fill={FOX_LIGHT}
      stroke={FOX_DEEP}
      strokeWidth="0.6"
      strokeLinejoin="round"
    />
  </>
);

// A fox on its saddle, from its hip (hx, hy): its tail, its body leaning forward to the bars, its pale chest, its head,
// and its near arm, out to its paw on the grip at `grip`.
const rider = (hx: number, hy: number, grip: Point, scarf: boolean) => (
  <>
    {sideTail(hx - 2.4, hy)}
    <ellipse
      className="dt-body"
      cx={hx + 3.6}
      cy={hy - 8}
      rx="5.6"
      ry="10.4"
      transform={`rotate(28 ${hx + 3.6} ${hy - 8})`}
      fill={FOX}
      stroke={FOX_DEEP}
      strokeWidth="0.9"
    />
    <ellipse cx={hx + 7.4} cy={hy - 12} rx="2.4" ry="5.4" transform={`rotate(32 ${hx + 7.4} ${hy - 12})`} fill={FOX_LIGHT} />
    {sideHead(hx + 12, hy - 26)}
    {scarf && (
      <>
        <g className="dt-scarf">
          <path
            d={`M${hx + 10.4} ${hy - 20.4} C${hx + 6} ${hy - 19.6} ${hx + 1} ${hy - 18} ${hx - 3} ${hy - 15} L${hx - 2} ${hy - 13.2} C${hx + 2} ${hy - 15.2} ${hx + 6} ${hy - 17} ${hx + 10.6} ${hy - 18.4} Z`}
            fill={MUSTARD}
            stroke={MUSTARD_DEEP}
            strokeWidth="0.6"
            strokeLinejoin="round"
          />
          <path
            d={`M${hx + 1.6} ${hy - 17.4} L${hx + 2.4} ${hy - 15.6} M${hx - 1} ${hy - 16} L${hx} ${hy - 14.2}`}
            stroke={TERRACOTTA}
            strokeWidth="0.9"
          />
        </g>
        <path
          className="dt-scarf-band"
          d={`M${hx + 7.6} ${hy - 22.4} C${hx + 10} ${hy - 22.6} ${hx + 13.2} ${hy - 21.4} ${hx + 14.6} ${hy - 20} L${hx + 13.8} ${hy - 17.8} C${hx + 12} ${hy - 19.2} ${hx + 9.6} ${hy - 19.8} ${hx + 7.6} ${hy - 19.6} Z`}
          fill={MUSTARD}
          stroke={MUSTARD_DEEP}
          strokeWidth="0.6"
          strokeLinejoin="round"
        />
        <circle className="dt-knot" cx={hx + 10.4} cy={hy - 20.4} r="1.6" fill={MUSTARD} stroke={MUSTARD_DEEP} strokeWidth="0.6" />
      </>
    )}
    {limb(
      `M${hx + 8.6} ${hy - 15} L${r((hx + 8.6 + grip[0]) / 2 + 0.6)} ${r((hy - 15 + grip[1]) / 2 + 1.6)} L${grip[0] - 1.2} ${grip[1] - 0.2}`,
      3.4,
      FOX,
      FOX_DEEP,
      "dt-arm",
    )}
    <circle className="dt-hand" cx={grip[0] - 0.8} cy={grip[1] - 0.2} r="1.8" fill={SOCK} stroke={FOX_DEEP} strokeWidth="0.5" />
  </>
);

// The two grips: the back fox's, on the bar behind the front saddle, and the front fox's, on the handlebar.
const GRIPS: Point[] = [
  [48.6, 58.6],
  [78.2, 58.4],
];

const bicycle = (
  <>
    {/* The far side, behind the frame: the far cranks and the far legs. */}
    {crankArm(0, 1, STEEL_DEEP)}
    {crankArm(1, 1, STEEL_DEEP)}
    {leg(0, 1, FOX_SHADE)}
    {leg(1, 1, FOX_SHADE)}
    {wheel(HUBS[0])}
    {wheel(HUBS[1])}
    {/* The chain, from the front crank to the back crank to the back hub. */}
    <path
      d="M63 81.6 L34 81.6 M34 86.4 L63 86.4 M34 81.6 L15 83.2 M34 86.4 L15 86.8"
      stroke={STEEL_DEEP}
      strokeWidth="0.6"
      strokeDasharray="1 0.6"
    />
    {/* The frame: the stays to the back hub, the tubes between the two saddles' posts and the cranks, the top tube to
        the head, and the fork to the front hub. */}
    <path
      className="dt-frame"
      d="M15 85 L34 84 L28.6 65.6 L15 85 M34 84 L63 84 L57.6 65.6 L34 84 M28.6 65.6 L57.6 65.6 L79.4 64.4 M63 84 L80 68.4 M79.4 63.2 L81 69.6 L86 85"
      stroke={FRAME_DEEP}
      strokeWidth="3.4"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M15 85 L34 84 L28.6 65.6 L15 85 M34 84 L63 84 L57.6 65.6 L34 84 M28.6 65.6 L57.6 65.6 L79.4 64.4 M63 84 L80 68.4 M79.4 63.2 L81 69.6 L86 85"
      stroke={FRAME}
      strokeWidth="2"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {CRANKS.map(([x, y]) => (
      <circle key={x} cx={x} cy={y} r="3" fill={STEEL} stroke={STEEL_DEEP} strokeWidth="0.8" />
    ))}
    {/* The saddles on their posts. */}
    {HIPS.map(([x, y], nth) => (
      <g key={x}>
        <path d={`M${x + 0.6} ${y + 2.6} V${y + 4.6}`} stroke={STEEL_DEEP} strokeWidth="1.4" />
        <path
          className={`dt-saddle dt-saddle-${nth}`}
          d={`M${x - 4.6} ${y + 0.4} C${x - 4.6} ${y - 0.6} ${x + 2} ${y - 0.4} ${x + 4.2} ${y + 0.8} C${x + 4.6} ${y + 2} ${x + 2} ${y + 2.6} ${x - 1} ${y + 2.6} C${x - 3.6} ${y + 2.6} ${x - 4.6} ${y + 1.6} ${x - 4.6} ${y + 0.4} Z`}
          fill={SADDLE}
          stroke={INK}
          strokeWidth="0.6"
        />
      </g>
    ))}
    {/* The back fox's bar, from the front saddle's post, and the front fox's handlebar on its stem, with the bell. */}
    <path
      d="M57.6 66.2 L52 61.4 L48.4 58.6"
      stroke={STEEL_DEEP}
      strokeWidth="1.6"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M79.6 63.6 L78.4 58.4 M74.6 58.4 H81 C82.4 58.4 83 59.6 82.6 61.2"
      stroke={STEEL_DEEP}
      strokeWidth="1.6"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <g className="dt-bell">
      <path className="dt-bell-dome" d="M77.6 58.4 C77.6 55.6 81.6 55.6 81.6 58.4 Z" fill={BRASS} stroke={BRASS_DEEP} strokeWidth="0.6" />
      <circle cx="79.6" cy="55.6" r="0.6" fill={BRASS_DEEP} />
    </g>
    <path
      className="dt-rings"
      d="M83.6 54.4 C85 55.4 85.4 57 84.8 58.4 M85.8 52.6 C88 54.2 88.6 57 87.6 59.4 M77 54 C76 52.6 76.2 51.2 77 50.4"
      stroke={BRASS_DEEP}
      strokeWidth="0.9"
      fill="none"
      strokeLinecap="round"
    />
    {rider(HIPS[0][0], HIPS[0][1], GRIPS[0], true)}
    {rider(HIPS[1][0], HIPS[1][1], GRIPS[1], false)}
    {/* The near side, in front of the frame: the near cranks and the near legs. */}
    {crankArm(0, 0, STEEL_DEEP)}
    {crankArm(1, 0, STEEL_DEEP)}
    {leg(0, 0, FOX)}
    {leg(1, 0, FOX)}
  </>
);

export const tandem = (
  <>
    {moves}
    <EachFrame frame={ride}>{bicycle}</EachFrame>
  </>
);

// ---- The café table: the corner, by day and in the evening ----

// A bistro chair from the side, facing the table: its cane seat at y 48, its back on the far side from the table, and
// its legs on the ground at y 62. `x`: the middle of its seat; `back`: which side its back is on.
const chair = (x: number, back: -1 | 1) => {
  const b = (dx: number) => r(x + back * dx);
  return (
    <g className="dt-chair">
      <path
        d={`M${b(4.6)} 48 L${b(6)} 62 M${b(-4.4)} 48 L${b(-5.6)} 62 M${b(-4.6)} 55 H${b(5.4)}`}
        stroke={IRON}
        strokeWidth="1.4"
        fill="none"
        strokeLinecap="round"
      />
      <path
        className="dt-chair-back"
        d={`M${b(4.4)} 47.6 C${b(6.6)} 42 ${b(7.4)} 36 ${b(6.4)} 32.4 C${b(5.6)} 30.4 ${b(2.4)} 30.6 ${b(2.2)} 33 C${b(2)} 37 ${b(2.4)} 42 ${b(1.6)} 47.6 Z`}
        fill={RATTAN}
        stroke={IRON}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d={`M${b(2.6)} 36 H${b(6.4)} M${b(2.6)} 40 H${b(6.6)} M${b(2.4)} 44 H${b(5.8)}`} stroke={RATTAN_DEEP} strokeWidth="0.6" />
      <rect
        className="dt-chair-seat"
        x={x - 5.6}
        y="46.6"
        width="11.2"
        height="2.8"
        rx="1.2"
        fill={RATTAN}
        stroke={IRON}
        strokeWidth="0.9"
      />
    </g>
  );
};

// A cup of coffee on its saucer, its foot on the table's top at (x, 40): white, with a terracotta band and its handle
// toward `handle`.
const cup = (x: number, handle: -1 | 1) => (
  <g className="dt-cup">
    <path
      d={`M${x + handle * 2.8} 36.4 C${x + handle * 5} 36.2 ${x + handle * 5} 39 ${x + handle * 2.6} 38.8`}
      stroke={COCOA}
      strokeWidth="0.9"
      fill="none"
    />
    <path
      d={`M${x - 3.2} 35.4 H${x + 3.2} L${x + 2.6} 39.6 C${x + 2} 40.2 ${x - 2} 40.2 ${x - 2.6} 39.6 Z`}
      fill={CUP}
      stroke={COCOA}
      strokeWidth="0.7"
      strokeLinejoin="round"
    />
    <path d={`M${x - 3.05} 36.6 H${x + 3.05}`} stroke={TERRACOTTA} strokeWidth="1" />
    <ellipse cx={x} cy="40.2" rx="4.4" ry="0.8" fill={CUP} stroke={COCOA} strokeWidth="0.6" />
  </g>
);

const steam = (x: number, nth: number) => (
  <path
    key={nth}
    className={`dt-steam dt-steam-${nth}`}
    d={`M${x} 34 C${x - 1.4} 32 ${x + 1.4} 30.4 ${x} 28.4 C${x - 1} 27 ${x} 26 ${x + 0.4} 25.4`}
    stroke={STEAM}
    strokeWidth="1.1"
    fill="none"
    strokeLinecap="round"
  />
);

// The table for two: a round marble top at y 41, on one iron post with a round foot; a chair on each side, and a cup
// at each place. `onTop`: what stands in the middle of the top, between the cups.
const table = (onTop: ReactNode) => (
  <>
    {chair(10.4, -1)}
    {chair(53.6, 1)}
    {[24, 40].map((x, nth) => steam(x, nth + 1))}
    {cup(24, -1)}
    {cup(40, 1)}
    {onTop}
    <path className="dt-table-post" d="M32 43.6 V60.4" stroke={IRON} strokeWidth="2" />
    <ellipse cx="32" cy="61.2" rx="7" ry="1.4" fill={IRON} />
    <path
      className="dt-table-top"
      d="M16.4 41 H47.6 V42.8 C47.6 44 16.4 44 16.4 42.8 Z"
      fill={MARBLE}
      stroke={IRON}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    <path d="M17 41 H47" stroke={IRON} strokeWidth="0.8" strokeLinecap="round" />
  </>
);

// The open café umbrella: a wide canopy of six panels, terracotta and cream in turn, from its top at (32, 4) to its rim
// at y 18, a scalloped fringe under the rim that sways, and its pole down to the table.
const RIM_Y = 18;
const panelEdges = [2, 12, 22, 32, 42, 52, 62];
const openUmbrella = (
  <>
    <path className="dt-pole" d="M32 5 V43" stroke={IRON} strokeWidth="1.6" />
    <g className="dt-fringe">
      {panelEdges.slice(0, -1).map((x, nth) => {
        const w = panelEdges[nth + 1] - x;
        return (
          <path
            key={x}
            d={`M${x} ${RIM_Y} H${x + w} C${x + w} ${RIM_Y + 4} ${x} ${RIM_Y + 4} ${x} ${RIM_Y} Z`}
            fill={nth % 2 ? CREAM : TERRACOTTA}
            stroke={TERRACOTTA_DEEP}
            strokeWidth="0.7"
            strokeLinejoin="round"
          />
        );
      })}
    </g>
    <g className="dt-canopy">
      {panelEdges.slice(0, -1).map((x, nth) => (
        <path
          key={x}
          d={`M32 4 L${x} ${RIM_Y} H${panelEdges[nth + 1]} Z`}
          fill={nth % 2 ? CREAM : TERRACOTTA}
          stroke={TERRACOTTA_DEEP}
          strokeWidth="0.7"
          strokeLinejoin="round"
        />
      ))}
    </g>
    <circle cx="32" cy="3.4" r="1.6" fill={WOOD} stroke={WOOD_DEEP} strokeWidth="0.6" />
  </>
);

export const cafeDay = (
  <>
    {moves}
    {openUmbrella}
    {table(null)}
  </>
);

// The umbrella folded on its pole and tied with a strap, standing on its own foot to the left of the table: the furled
// canopy, its panels hanging straight down from its top, and the scallops of its fringe at its hem.
const foldedUmbrella = (
  <g className="dt-folded">
    <path className="dt-folded-pole" d="M8 7 V61" stroke={IRON} strokeWidth="1.4" />
    <path d="M3.6 61.8 H12.4" stroke={IRON} strokeWidth="1.6" strokeLinecap="round" />
    <path
      className="dt-furled"
      d="M8 9 C10.6 15 12 25 11.8 33 H4.2 C4 25 5.4 15 8 9 Z"
      fill={TERRACOTTA}
      stroke={TERRACOTTA_DEEP}
      strokeWidth="0.7"
      strokeLinejoin="round"
    />
    <path d="M8 9.6 C8.9 16 9.4 25 9.4 32.6 H6.6 C6.6 25 7.1 16 8 9.6 Z" fill={CREAM} />
    {[4.2, 6.73, 9.27].map((x, nth) => (
      <path
        key={x}
        d={`M${x} 33 H${r(x + 2.53)} C${r(x + 2.53)} 35.4 ${x} 35.4 ${x} 33 Z`}
        fill={nth === 1 ? CREAM : TERRACOTTA}
        stroke={TERRACOTTA_DEEP}
        strokeWidth="0.6"
        strokeLinejoin="round"
      />
    ))}
    <rect className="dt-strap" x="4.3" y="21.6" width="7.4" height="2.6" rx="0.8" fill={MUSTARD} stroke={MUSTARD_DEEP} strokeWidth="0.5" />
    <circle cx="8" cy="6.6" r="1.4" fill={WOOD} stroke={WOOD_DEEP} strokeWidth="0.5" />
  </g>
);

// The string of lights, from the folded umbrella's top to the top of a slim post to the right of the table, sagging
// over the table. Five bulbs hang from it, each in its glow.
const WIRE: [Point, Point, Point] = [
  [8, 8],
  [32, 28],
  [57, 8],
];
const onWire = (t: number): Point => {
  const [a, b, c] = WIRE;
  const u = 1 - t;
  return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]];
};
const lights = (
  <>
    <path className="dt-post" d="M57 7 V61" stroke={IRON} strokeWidth="1.4" />
    <path d="M53 61.8 H61" stroke={IRON} strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="57" cy="6.6" r="1.3" fill={IRON} />
    <path
      className="dt-wire"
      d={`M${WIRE[0].join(" ")} Q${WIRE[1].join(" ")} ${WIRE[2].join(" ")}`}
      stroke={IRON}
      strokeWidth="0.8"
      fill="none"
    />
    {[1, 2, 3, 4, 5].map((nth) => {
      const [x, y] = onWire(nth / 6);
      return (
        <g key={nth} className="dt-light">
          <circle cx={r(x)} cy={r(y + 3.4)} r="4.6" fill={GLOW} opacity="0.25" />
          <circle className={`dt-glow dt-glow-${nth}`} cx={r(x)} cy={r(y + 3.4)} r="3.2" fill={GLOW} opacity="0.55" />
          <rect x={r(x - 0.9)} y={r(y)} width="1.8" height="1.8" fill={IRON} />
          <circle className="dt-bulb" cx={r(x)} cy={r(y + 3.4)} r="2" fill={BULB} stroke={BULB_DEEP} strokeWidth="0.5" />
        </g>
      );
    })}
  </>
);

// A small candle in a glass jar, on the table's top in the middle, its flame flickering.
const candle = (
  <g className="dt-candle">
    <path className="dt-flame" d="M32 30.6 C33.4 32.6 33.4 34.2 32 34.8 C30.6 34.2 30.6 32.6 32 30.6 Z" fill={FLAME} />
    <path d="M32 32.4 C32.6 33.4 32.6 34.2 32 34.5 C31.4 34.2 31.4 33.4 32 32.4 Z" fill={FLAME_CORE} />
    <rect x="30" y="35" width="4" height="3.6" fill={WAX} />
    <rect
      className="dt-jar"
      x="29.4"
      y="34.6"
      width="5.2"
      height="6.4"
      rx="1"
      fill={JAR}
      fillOpacity="0.55"
      stroke={COCOA}
      strokeWidth="0.6"
    />
  </g>
);

// The look's evening corner (`evening` in index.tsx): the page wears it in place of `cafeDay` at an evening event.
export const cafeEvening = (
  <>
    {moves}
    {foldedUmbrella}
    {lights}
    {table(candle)}
  </>
);

// ---- The two foxes and their milkshake: beside "Thank you" ----

// A fox facing us, about its head (0, 0): its two big ears, its head, the pale cheeks and chin, its eyes, and its dark
// nose. `blink`: the class of its eyes.
const frontHead = (blink?: string) => (
  <>
    {[-1, 1].map((side) => (
      <g key={side}>
        <path
          d={`M${side * 9.2} -3.6 L${side * 7.4} -15.4 L${side * 1.6} -7.4 Z`}
          fill={FOX}
          stroke={FOX_DEEP}
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        <path d={`M${side * 7.6} -5.6 L${side * 6.8} -12.4 L${side * 3.4} -7.4 Z`} fill={SOCK} />
      </g>
    ))}
    <path
      className="dt-face"
      d="M-10.4 -3 C-10.4 -9 -5 -10.4 0 -10.4 C5 -10.4 10.4 -9 10.4 -3 C10.4 2 6.4 6 2 8.6 L0 9.6 L-2 8.6 C-6.4 6 -10.4 2 -10.4 -3 Z"
      fill={FOX}
      stroke={FOX_DEEP}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path d="M-10.2 -1 C-8 4 -4 7 0 9.4 C4 7 8 4 10.2 -1 C6.4 1.2 3.2 2.4 0 2.4 C-3.2 2.4 -6.4 1.2 -10.2 -1 Z" fill={FOX_LIGHT} />
    <g className={blink}>{eyes(-4, 4, -2.4, 1.6)}</g>
    <ellipse cx="0" cy="7.6" rx="1.8" ry="1.3" fill={INK} />
  </>
);

// A fox facing us, sitting behind the table, its head at (x, 24) tipped `deg` toward the milkshake: its tail up at its
// side, its body with its pale chest, and its head. `side`: -1 on the left, 1 on the right; `swish`: the class of its
// tail.
const sitting = (x: number, side: -1 | 1, deg: number, swish?: string, blink?: string) => (
  <g className={`dt-fox dt-fox-${side < 0 ? "left" : "right"}`}>
    <g className={swish}>
      <path
        d={`M${x + side * 3.4} 51 C${x + side * 10} 50 ${x + side * 12} 44 ${x + side * 11} 37 C${x + side * 10.6} 34 ${x + side * 8.4} 33.4 ${x + side * 7.6} 35.6 C${x + side * 8.6} 41 ${x + side * 7.4} 45.4 ${x + side * 2.4} 47.4 Z`}
        fill={FOX}
        stroke={FOX_DEEP}
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
      <path
        d={`M${x + side * 11} 37 C${x + side * 10.6} 34 ${x + side * 8.4} 33.4 ${x + side * 7.6} 35.6 C${x + side * 7.9} 37 ${x + side * 8.1} 38.4 ${x + side * 8.1} 39.6 C${x + side * 9.4} 39.8 ${x + side * 10.6} 38.8 ${x + side * 11} 37 Z`}
        fill={FOX_LIGHT}
        stroke={FOX_DEEP}
        strokeWidth="0.6"
        strokeLinejoin="round"
      />
    </g>
    <path
      className="dt-chest"
      d={`M${x - 8.4} 53 C${x - 9} 42 ${x - 5} 34 ${x} 34 C${x + 5} 34 ${x + 9} 42 ${x + 8.4} 53 Z`}
      fill={FOX}
      stroke={FOX_DEEP}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path d={`M${x - 4} 53 C${x - 4.6} 45 ${x - 2.6} 38 ${x} 38 C${x + 2.6} 38 ${x + 4.6} 45 ${x + 4} 53 Z`} fill={FOX_LIGHT} />
    <g transform={`translate(${x} 24) rotate(${side * -deg})`}>{frontHead(blink)}</g>
  </g>
);

// Where a straw meets each fox's mouth, under its nose: the head's (0, 9.4), turned with the head.
const mouthOf = (x: number, side: -1 | 1, deg: number): Point => {
  const turn = (side * -deg * Math.PI) / 180;
  return [r(x - 9.4 * Math.sin(turn)), r(24 + 9.4 * Math.cos(turn))];
};

const FOXES: [number, -1 | 1, number][] = [
  [14, -1, 12],
  [50, 1, 12],
];

// Two foxes behind a café table share one milkshake with two straws, one straw to each fox's mouth. `swish`, `blink`,
// `cherry`, `lean`: the classes of the tails, the eyes, the cherry, and each fox with its straw, the page's moves or
// the email picture's.
const sharing = (swish: [string?, string?], blink?: string, cherry?: string, lean: [string?, string?] = []) => (
  <>
    {FOXES.map(([x, side, deg], nth) => (
      <g key={x} className={lean[nth]}>
        {sitting(x, side, deg, swish[nth], blink)}
        {straw([32 + side * 2.4, 40], mouthOf(x, side, deg), 1.4, `dt-straw dt-straw-${side < 0 ? "left" : "right"}`)}
      </g>
    ))}
    {shakeGlass(32, 54.6, 0.92, cherry)}
    {/* The paws on the table, and the table's edge in front. */}
    {[8.6, 19.4, 44.6, 55.4].map((x) => (
      <ellipse key={x} className="dt-front-paw" cx={x} cy="53.4" rx="2.8" ry="1.8" fill={SOCK} stroke={FOX_DEEP} strokeWidth="0.6" />
    ))}
    <path
      className="dt-thanks-table"
      d="M1 54.4 H63 V58 C63 59.4 1 59.4 1 58 Z"
      fill={MARBLE}
      stroke={IRON}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
  </>
);

export const foxesThanks = (
  <>
    {moves}
    {sharing(["dt-swish-left", "dt-swish-right"], "dt-blink")}
  </>
);

// After a reply: the foxes and their milkshake, smaller, behind what the reply says. A yes: a café chalkboard on its
// two legs, "IT'S A DATE!" in chalk. A no: a sign on a post, "RAIN CHECK?", under a small rain umbrella, with drops.
const behind = <g transform="translate(5 -9) scale(0.84)">{sharing(["dt-swish-left", "dt-swish-right"], "dt-blink")}</g>;

export const itsADate = (
  <>
    {moves}
    {behind}
    <path d="M17 38 L11 63 M47 38 L53 63" stroke={WOOD_DEEP} strokeWidth="2.4" strokeLinecap="round" />
    <rect className="dt-chalkboard" x="10" y="34" width="44" height="24" rx="2" fill={SLATE} stroke={WOOD} strokeWidth="2.2" />
    {words("IT'S A", 32, 44.4, 7.6, 26, CHALK)}
    {words("DATE!", 32, 54.6, 9, 28, CHALK)}
    <path d="M14 56 H22 M43 56 H50" stroke={CHALK} strokeWidth="0.6" strokeLinecap="round" opacity="0.7" />
  </>
);

export const rainCheck = (
  <>
    {moves}
    {behind}
    <path d="M32 58 V63" stroke={WOOD_DEEP} strokeWidth="2.6" strokeLinecap="round" />
    <rect className="dt-sign" x="10" y="37" width="44" height="21" rx="2" fill={CREAM} stroke={TERRACOTTA} strokeWidth="2" />
    {words("RAIN", 32, 46.4, 7.6, 22, COCOA_TEXT)}
    {words("CHECK?", 32, 55.4, 7.6, 32, COCOA_TEXT)}
    {/* The small umbrella over the sign: its handle hooked on the sign's top, its shaft, and its canopy. */}
    <path d="M32 26 V35.4 C32 37.6 34.4 37.6 34.4 35.6" stroke={IRON} strokeWidth="1" fill="none" strokeLinecap="round" />
    <path
      className="dt-rain-umbrella"
      d="M16 30 C16 21 48 21 48 30 C46 28.4 43.4 28.4 41.4 30 C39.4 28.4 36.4 28.4 34.6 30 C32.6 28.4 30 28.4 28.2 30 C26.2 28.4 23.4 28.4 21.6 30 C19.8 28.4 17.6 28.4 16 30 Z"
      fill={FRAME}
      stroke={FRAME_DEEP}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    <path d="M32 22.4 C29 24 28.2 27 28.2 30 M32 22.4 C35 24 35.6 27 34.6 30" stroke={FRAME_DEEP} strokeWidth="0.5" fill="none" />
    <circle cx="32" cy="22" r="0.9" fill={IRON} />
    {[
      [13, 20],
      [22, 15],
      [42, 15],
      [51, 21],
    ].map(([x, y]) => (
      <path
        key={x}
        className="dt-drop"
        d={`M${x} ${y} C${x + 1.4} ${y + 2} ${x + 1.4} ${y + 3.4} ${x} ${y + 3.4} C${x - 1.4} ${y + 3.4} ${x - 1.4} ${y + 2} ${x} ${y} Z`}
        fill={RAIN}
        stroke={RAIN_DEEP}
        strokeWidth="0.5"
      />
    ))}
  </>
);

// ---- The link's picture and the email's: the two foxes and their milkshake ----

// The same drawing as beside "Thank you", drawn in the picture's own units with no group above its moving parts placed,
// so each part turns about a point given in them (index.tsx): each fox leans in to sip, about the middle of its foot;
// the cherry hops on the cream; and each fox's tail swishes on its root.
export const sharingAShake = sharing(["dt-pic-tail-left", "dt-pic-tail-right"], undefined, "dt-pic-cherry", [
  "dt-pic-lean-left",
  "dt-pic-lean-right",
]);

// ---- What falls ----

// A milkshake with two straws, alone.
const shakeAlone = (s: number) => (
  <>
    {straw([r(32 - 1.8 * s), r(62 - 24 * s)], [r(32 - 7 * s), r(62 - 42 * s)], r(1.2 * s))}
    {straw([r(32 + 1.8 * s), r(62 - 24 * s)], [r(32 + 7.4 * s), r(62 - 41 * s)], r(1.2 * s))}
    {shakeGlass(32, 62, s)}
  </>
);
export const milkshake = <g transform="rotate(-8 32 32)">{shakeAlone(1.4)}</g>;

// A roller skate from the side: a cream boot with its laces, a terracotta toe stop, and four teal wheels.
const skate = (
  <>
    <path
      className="dt-boot"
      d="M14 12 H30 C31 12 32 13 32 14 V30 C36 31 46 33 52 36 C56 38 57 42 56 45 H12 C11 45 10 44 10 43 V16 C10 14 12 12 14 12 Z"
      fill={CREAM}
      stroke={COCOA}
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    <path d="M10 39 H56.4" stroke={TERRACOTTA} strokeWidth="2.4" />
    <path
      d="M18 16 L28 20 M18 21 L28 25 M18 26 L28 30 M28 16 L18 20 M28 21 L18 25 M28 26 L18 30"
      stroke={COCOA}
      strokeWidth="1"
      strokeLinecap="round"
    />
    <rect x="8" y="45" width="50" height="4" rx="1.6" fill={IRON} />
    <path d="M56 43 C60 43 61 49 57.6 50 L55 50 Z" fill={TERRACOTTA} stroke={TERRACOTTA_DEEP} strokeWidth="1" strokeLinejoin="round" />
    {[15, 26, 40, 51].map((x) => (
      <g key={x}>
        <circle cx={x} cy="53" r="5" fill={FRAME} stroke={FRAME_DEEP} strokeWidth="1.2" />
        <circle cx={x} cy="53" r="1.6" fill={STEEL} />
      </g>
    ))}
  </>
);
export const rollerSkate = <g transform="rotate(-10 32 32)">{skate}</g>;

// Two music notes joined by their beam, rocking.
export const musicNotes = (
  <g className="dt-rock">
    <g stroke={CREAM} strokeWidth="2.6" strokeLinejoin="round">
      <path d="M22 18 L48 12 V20 L22 26 Z M22 18 V46 M48 12 V40" fill={CREAM} strokeLinecap="round" />
      <ellipse cx="17" cy="47" rx="6.4" ry="4.8" transform="rotate(-20 17 47)" fill={CREAM} />
      <ellipse cx="43" cy="41" rx="6.4" ry="4.8" transform="rotate(-20 43 41)" fill={CREAM} />
    </g>
    <path d="M22 18 L48 12 V20 L22 26 Z" fill={COCOA} />
    <path d="M22 18 V46 M48 12 V40" stroke={COCOA} strokeWidth="3" strokeLinecap="round" />
    <ellipse cx="17" cy="47" rx="6.4" ry="4.8" transform="rotate(-20 17 47)" fill={COCOA} />
    <ellipse cx="43" cy="41" rx="6.4" ry="4.8" transform="rotate(-20 43 41)" fill={COCOA} />
    <ellipse cx="15" cy="45.6" rx="2" ry="1.2" transform="rotate(-20 15 45.6)" fill={TERRACOTTA} />
    <ellipse cx="41" cy="39.6" rx="2" ry="1.2" transform="rotate(-20 41 39.6)" fill={TERRACOTTA} />
  </g>
);

// A bowling pin, white with two terracotta stripes round its neck.
export const bowlingPin = (
  <g transform="rotate(14 32 32)">
    <path
      d="M32 4 C37 4 38.4 9 37.4 14 C36.6 18 35.4 20 37 24 C40 31 44 38 42 48 C40.6 56 36 60 32 60 C28 60 23.4 56 22 48 C20 38 24 31 27 24 C28.6 20 27.4 18 26.6 14 C25.6 9 27 4 32 4 Z"
      fill={PIN}
      stroke={PIN_DEEP}
      strokeWidth="1.3"
    />
    <path d="M27 17.4 H37 M27.2 21.4 H36.8" stroke={TERRACOTTA} strokeWidth="2.6" />
  </g>
);

// A bicycle bell on a piece of handlebar, seen from above: its round brass dome with the nut in its middle, and the
// lever it is rung with at its side; its shine twinkles.
export const bicycleBell = (
  <>
    <path d="M6 46 H58" stroke={STEEL_DEEP} strokeWidth="7.4" strokeLinecap="round" />
    <path d="M6 46 H58" stroke={STEEL} strokeWidth="5" strokeLinecap="round" />
    <path d="M44 46 H58" stroke={SOCK} strokeWidth="6.4" strokeLinecap="round" />
    <path d="M30 38 C38 34 46 28 52 22" stroke={STEEL_DEEP} strokeWidth="3.2" strokeLinecap="round" fill="none" />
    <circle cx="53.4" cy="20.6" r="4" fill={STEEL} stroke={STEEL_DEEP} strokeWidth="1.2" />
    <circle className="dt-bell-top" cx="28" cy="30" r="17" fill={BRASS} stroke={BRASS_DEEP} strokeWidth="1.4" />
    <circle cx="28" cy="30" r="11" fill="none" stroke={BRASS_DEEP} strokeWidth="0.8" opacity="0.6" />
    <path d="M17 24 C19 19 23 16.4 28 16" stroke={WHITE} strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.85" />
    <circle cx="28" cy="30" r="3.4" fill={STEEL} stroke={STEEL_DEEP} strokeWidth="1" />
    <g className="dt-twinkle">
      <path
        d="M44 6 L45.4 10.6 L50 12 L45.4 13.4 L44 18 L42.6 13.4 L38 12 L42.6 10.6 Z"
        fill={WHITE}
        stroke={BRASS_DEEP}
        strokeWidth="0.6"
      />
    </g>
  </>
);

// An ice-cream cone with two scoops, latte and cream.
export const iceCreamCone = (
  <g transform="rotate(10 32 32)">
    <path d="M20 30 L32 62 L44 30 Z" fill={CONE} stroke={CONE_DEEP} strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M24 36 L40 44 M22.6 32.6 L42 42 M38 34 L27 48 M43 32 L30 54" stroke={CONE_DEEP} strokeWidth="0.9" />
    <circle cx="32" cy="27" r="11" fill={SHAKE} stroke={SHAKE_DEEP} strokeWidth="1.3" />
    <circle cx="32" cy="13" r="9" fill={SCOOP} stroke={SCOOP_DEEP} strokeWidth="1.3" />
    <path d="M21 30 C25 33 28 30 32 33 C36 30 39 33 43 30" stroke={SHAKE_DEEP} strokeWidth="1.1" fill="none" />
    <circle cx="32" cy="3.6" r="2.4" fill={CHERRY} stroke={CHERRY_DEEP} strokeWidth="0.7" />
  </g>
);

// ---- The two by the maker's line ----

export const littleShake = (
  <>
    {moves}
    {shakeAlone(1.4)}
  </>
);
export const littleSkate = skate;

// ---- The small things that fall ----

export const small: ReactNode[] = [
  <g key="a">
    <circle cx="32" cy="32" r="22" fill={TERRACOTTA} stroke={TERRACOTTA_DEEP} strokeWidth="2.4" />
  </g>,
  <g key="b">
    <rect x="12" y="12" width="40" height="40" rx="8" transform="rotate(18 32 32)" fill={CREAM} stroke={CREAM_DEEP} strokeWidth="2.4" />
  </g>,
  <g key="c">
    <path
      d="M8 40 C14 28 20 52 28 40 C34 28 40 52 48 40 C52 34 54 34 56 36"
      stroke={FRAME}
      strokeWidth="6"
      fill="none"
      strokeLinecap="round"
    />
  </g>,
  <g key="d">
    <circle cx="32" cy="32" r="20" fill="none" stroke={MUSTARD} strokeWidth="7" />
  </g>,
  <g key="e">
    <path d="M24 10 V44" stroke={COCOA} strokeWidth="6" strokeLinecap="round" />
    <ellipse cx="18" cy="46" rx="10" ry="7.4" transform="rotate(-20 18 46)" fill={COCOA} />
  </g>,
  <g key="f">
    <path d="M32 8 L56 52 H8 Z" fill={SHAKE} stroke={SHAKE_DEEP} strokeWidth="2.4" strokeLinejoin="round" />
  </g>,
  <g key="g">
    <circle cx="32" cy="32" r="20" fill={BRASS} stroke={BRASS_DEEP} strokeWidth="2.4" />
  </g>,
  <g key="h">
    <rect x="10" y="22" width="44" height="20" rx="10" transform="rotate(-24 32 32)" fill={FRAME} stroke={FRAME_DEEP} strokeWidth="2.4" />
  </g>,
];
