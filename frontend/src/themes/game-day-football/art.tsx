import type { ReactNode } from "react";
import { EachFrame, eye, eyes, type Gait, glint, legStep } from "../../drawing";

// Game day: a corgi in a helmet runs the ball across, the ball in its mouth, and once in each pass it tosses the ball up
// and catches it. Footballs, foam fingers, pennants, confetti, and game-day snacks fall, and a chipmunk in a bowl of
// chips asks to pass them. In the corner, an old TV shows the game: now and then a kick sails through the posts,
// "GOOD!" comes up, and the score goes up by three. Beside "Thank you", a zebra in its own stripes is the referee: it
// blows its whistle and signals with both arms up.

const TURF = "#3f8f2f";
const TURF_DEEP = "#1f5a12";
const TURF_LIGHT = "#bfe3a3";
const FIELD = "#2c7520";
const FOAM = "#2e7a1f";
const CHALK = "#fbfdf6";
const PIGSKIN = "#9a4f22";
const PIGSKIN_DEEP = "#4f240c";
const PIGSKIN_LIGHT = "#c97a43";
const CHEESE = "#ffd23f";
const CHEESE_DEEP = "#9a6c06";
const CHEESE_LIGHT = "#fff1b8";
const PYLON = "#ff7a1f";
const PYLON_DEEP = "#a3400a";
const COAL = "#2b2f36";
const COAL_DEEP = "#16191d";
const COAL_LIGHT = "#5a616b";
const STEEL = "#cfd5dc";
const STEEL_DEEP = "#5d6670";
const CORGI = "#e8893a";
const CORGI_FAR = "#c96f25";
const CORGI_DEEP = "#8a4512";
const CORGI_CREAM = "#fff3dc";
const ZEBRA = "#ffffff";
const ZEBRA_STRIPE = "#22252a";
const ZEBRA_MUZZLE = "#4a4f57";
const WOOD = "#b4703a";
const WOOD_DEEP = "#5e3413";
const WOOD_LIGHT = "#d49561";
const CHIPMUNK = "#b77a45";
const CHIPMUNK_DEEP = "#5e3818";
const CHIPMUNK_LIGHT = "#f2d7b4";
const CHIP = "#f2b84a";
const CHIP_DEEP = "#9a6410";
const TOMATO = "#d8432a";
const TOMATO_DEEP = "#8a2312";
const CRUST = "#e9b46a";
const CRUST_DEEP = "#8a5a1e";
const LETTUCE = "#7cc35a";
const PINK = "#f4a6a0";
const INK = "#2c2a33";
const WHITE = "#ffffff";

const r = (n: number) => +n.toFixed(2);

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, and each loop ends as it starts. A part
// turns about a point on itself: in the drawing's own units only where no group above it moves or is placed, and
// otherwise by its own box (`fill-box`).
// - The corgi runs. Its legs step in diagonal pairs, set by `stride` below, not by a style: a pair pushes back along the
//   ground, then lifts and swings forward, while the other pair is down, so a paw is always on the ground. The crosser
//   sets `rolls`, so the page does not rock it. Its body bobs a little over its legs, its ears and its tail bounce, and
//   lines streak behind it. Once in each pass it tosses the ball up out of its mouth and catches it. That move runs
//   with the pass (`.go`, the page's 9 s `strut` in styles.css), so its 9 s must stay the pass's.
// - The corner: the antenna sways on its root. Once in each 8 s, a ball is kicked from the foot of the screen through
//   the posts, "GOOD!" comes up, and the home score goes from 7 to 10. At the end of the turn the screen flickers, and
//   the score is 7 again.
// - Beside "Thank you": the zebra blinks, twitches an ear, waves its arms on its shoulders, and blows its whistle.
// - Falling: the megaphone's sound lines come and go, and the confetti twinkles.
const moves = (
  <style>{`.gdf-kick, .gdf-good, .gdf-ten, .gdf-flicker { opacity: 0 }
@media (prefers-reduced-motion: no-preference) {
.gdf-bob { animation: gdf-bob 0.18s ease-in-out infinite alternate }
.gdf-ear-far { transform-box: fill-box; transform-origin: 50% 100%; animation: gdf-ear 0.36s ease-in-out infinite alternate }
.gdf-ear-near { transform-box: fill-box; transform-origin: 50% 100%; animation: gdf-ear 0.36s ease-in-out -0.18s infinite alternate }
.gdf-tail { transform-box: fill-box; transform-origin: 100% 100%; animation: gdf-tail 0.36s ease-in-out infinite alternate }
.gdf-streak { animation: gdf-streak 0.36s linear infinite }
.gdf-streak-2 { animation-delay: -0.12s }
.gdf-streak-3 { animation-delay: -0.24s }
.gdf-ball { transform-box: fill-box; transform-origin: 50% 50% }
.go .gdf-ball { animation: gdf-toss 9s ease-in-out both }
.gdf-antenna { transform-box: view-box; transform-origin: 31px 15px; animation: gdf-antenna 4s ease-in-out infinite alternate }
.gdf-kick { transform-box: fill-box; transform-origin: 50% 50%; animation: gdf-kick 8s linear infinite }
.gdf-good { transform-box: fill-box; transform-origin: 50% 50%; animation: gdf-good 8s ease-out infinite }
.gdf-seven { animation: gdf-seven 8s step-end infinite }
.gdf-ten { animation: gdf-ten 8s step-end infinite }
.gdf-flicker { animation: gdf-flicker 8s linear infinite }
.gdf-arm-left { transform-box: view-box; transform-origin: 18px 52px; animation: gdf-arm-left 1.2s ease-in-out infinite alternate }
.gdf-arm-right { transform-box: view-box; transform-origin: 46px 52px; animation: gdf-arm-right 1.2s ease-in-out infinite alternate }
.gdf-blink { transform-box: fill-box; transform-origin: 50% 50%; animation: gdf-blink 4.8s ease-in-out infinite }
.gdf-twitch { transform-box: fill-box; transform-origin: 50% 100%; animation: gdf-twitch 4.8s ease-in-out infinite }
.gdf-tweet { animation: gdf-tweet 2.4s ease-out infinite }
.gdf-tweet-late { animation-delay: -0.3s }
.gdf-loud { animation: gdf-loud 1.6s ease-in-out infinite }
.gdf-loud-late { animation-delay: -0.8s }
.gdf-twinkle { transform-box: fill-box; transform-origin: 50% 50%; animation: gdf-twinkle 1.8s ease-in-out infinite }
.gdf-twinkle-late { animation-delay: -0.9s }
}
@keyframes gdf-bob { from { transform: none } to { transform: translateY(-1px) } }
@keyframes gdf-ear { from { transform: rotate(-5deg) } to { transform: rotate(6deg) } }
@keyframes gdf-tail { from { transform: rotate(-10deg) } to { transform: rotate(12deg) } }
@keyframes gdf-streak { 0%, 100% { transform: translateX(0px); opacity: 0 } 30% { opacity: 0.9 } 90% { transform: translateX(-6px); opacity: 0 } }
@keyframes gdf-toss { 0%, 41%, 56%, 100% { transform: none } 48.5% { transform: translate(0px, -38px) rotate(-40deg) } }
@keyframes gdf-antenna { from { transform: rotate(-4deg) } to { transform: rotate(4deg) } }
@keyframes gdf-kick { 0%, 50% { transform: none; opacity: 0 } 51% { transform: none; opacity: 1 } 60% { transform: translate(0px, -15px) scale(0.45); opacity: 1 } 62%, 100% { transform: translate(0px, -16px) scale(0.42); opacity: 0 } }
@keyframes gdf-good { 0%, 59% { transform: scale(0.4); opacity: 0 } 62% { transform: scale(1.12); opacity: 1 } 64%, 80% { transform: none; opacity: 1 } 83%, 100% { transform: scale(0.6); opacity: 0 } }
@keyframes gdf-seven { 0%, 100% { opacity: 1 } 61% { opacity: 0 } 95.5% { opacity: 1 } }
@keyframes gdf-ten { 0%, 100% { opacity: 0 } 61% { opacity: 1 } 95.5% { opacity: 0 } }
@keyframes gdf-flicker { 0%, 93%, 98%, 100% { opacity: 0 } 94.5% { opacity: 0.9 } 96.5% { opacity: 0.85 } }
@keyframes gdf-arm-left { from { transform: rotate(-4deg) } to { transform: rotate(5deg) } }
@keyframes gdf-arm-right { from { transform: rotate(4deg) } to { transform: rotate(-5deg) } }
@keyframes gdf-blink { 0%, 44%, 48%, 100% { transform: none } 46% { transform: scaleY(0.1) } }
@keyframes gdf-twitch { 0%, 70%, 80%, 100% { transform: none } 74% { transform: rotate(-14deg) } 77% { transform: rotate(6deg) } }
@keyframes gdf-tweet { 0%, 100% { opacity: 0 } 10%, 40% { opacity: 1 } 55% { opacity: 0 } }
@keyframes gdf-loud { 0%, 100% { opacity: 0.25 } 50% { opacity: 1 } }
@keyframes gdf-twinkle { 0%, 100% { transform: scale(0.7); opacity: 0.6 } 50% { transform: scale(1.15); opacity: 1 } }`}</style>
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
const words = (text: string, x: number, y: number, size: number, length: number, fill: string, className?: string) => (
  <text
    className={className}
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

// A football about (x, y), `len` long and `wide` across, its long side `deg` from level: the leather, a white stripe
// near each end, and the laces along the top seam (none on the ball in the corgi's mouth, where they read as teeth at
// a small size). Each stripe crosses at 0.62 of the half length, where the leather is 0.664 of its half width from the
// middle line: it ends inside the leather, its round end clear of the dark edge.
const football = (x: number, y: number, len: number, wide: number, deg: number, edge = 1.2, laced = true) => {
  const [h, w] = [len / 2, wide / 2];
  const line = Math.max(len * 0.06, 0.8);
  const reach = w * 0.664 - line / 2 - edge;
  const stripe = (at: number) => `M${r(at)} ${r(-reach)} Q${r(at + Math.sign(at) * len * 0.035)} 0 ${r(at)} ${r(reach)}`;
  const laces = Array.from({ length: 4 }, (_, nth) => {
    const at = -h * 0.3 + (nth * h * 0.6) / 3;
    return `M${r(at)} ${r(-w * 0.32)} V${r(w * 0.32)}`;
  }).join(" ");
  return (
    <g transform={`translate(${x} ${y}) rotate(${deg})`}>
      <path
        className="gdf-leather"
        d={`M${-h} 0 C${r(-h * 0.5)} ${r(-w * 1.32)} ${r(h * 0.5)} ${r(-w * 1.32)} ${h} 0 C${r(h * 0.5)} ${r(w * 1.32)} ${r(-h * 0.5)} ${r(w * 1.32)} ${-h} 0 Z`}
        fill={PIGSKIN}
        stroke={PIGSKIN_DEEP}
        strokeWidth={edge}
        strokeLinejoin="round"
      />
      <path
        d={`M${r(-h * 0.55)} ${r(-w * 0.5)} Q0 ${r(-w * 0.95)} ${r(h * 0.55)} ${r(-w * 0.5)}`}
        stroke={PIGSKIN_LIGHT}
        strokeWidth={edge * 0.9}
        fill="none"
        strokeLinecap="round"
      />
      <path
        className="gdf-stripes"
        d={`${stripe(-h * 0.62)} ${stripe(h * 0.62)}`}
        stroke={WHITE}
        strokeWidth={line}
        fill="none"
        strokeLinecap="round"
      />
      {laced && (
        <path
          d={`M${r(-h * 0.36)} 0 H${r(h * 0.36)} ${laces}`}
          stroke={WHITE}
          strokeWidth={Math.max(len * 0.045, 0.6)}
          fill="none"
          strokeLinecap="round"
        />
      )}
    </g>
  );
};

// A five-pointed star about (x, y), `out` from its middle to each point.
const star = (x: number, y: number, out: number, fill: string, edge: string, width = 1.2, deg = 0) => {
  const points = Array.from({ length: 10 }, (_, nth) => {
    const a = ((nth * 36 - 90 + deg) * Math.PI) / 180;
    const reach = nth % 2 ? out * 0.45 : out;
    return `${r(x + Math.cos(a) * reach)} ${r(y + Math.sin(a) * reach)}`;
  });
  return <path d={`M${points.join(" L")} Z`} fill={fill} stroke={edge} strokeWidth={width} strokeLinejoin="round" />;
};

// A pennant on its stick: the stick's top at (x, y), the flag `len` long to the right, tilted `deg`.
const pennant = (x: number, y: number, len: number, deg: number, flag: string, edge: string, mark: ReactNode) => (
  <g transform={`translate(${x} ${y}) rotate(${deg})`}>
    <path d="M0 -2 V44" stroke={WOOD_DEEP} strokeWidth="4.2" strokeLinecap="round" />
    <path d="M0 -2 V44" stroke={WOOD_LIGHT} strokeWidth="2.4" strokeLinecap="round" />
    <path d={`M1 0 L${len} 9 L1 18 Z`} fill={flag} stroke={edge} strokeWidth="1.3" strokeLinejoin="round" />
    {mark}
  </g>
);

// A tortilla chip: a rounded triangle about (x, y), `s` 1 about 10 across, turned `deg`.
const chip = (x: number, y: number, s: number, deg: number) => (
  <path
    d="M-5 3.6 Q0 -6.4 0 -6.4 Q5 3.6 5 3.6 Q0 5 -5 3.6 Z"
    transform={`translate(${x} ${y}) rotate(${deg}) scale(${s})`}
    fill={CHIP}
    stroke={CHIP_DEEP}
    strokeWidth={0.9 / s}
    strokeLinejoin="round"
  />
);

// A bowl heaped with chips: the bowl's rim from x to x + w at y, `deep` down.
const chipBowl = (x: number, y: number, w: number, deep: number) => (
  <>
    {chip(x + w * 0.22, y - 2.4, 1, -24)}
    {chip(x + w * 0.5, y - 4.2, 1.1, 8)}
    {chip(x + w * 0.78, y - 2.2, 1, 30)}
    {chip(x + w * 0.36, y - 0.6, 0.9, 52)}
    {chip(x + w * 0.64, y - 0.8, 0.9, -48)}
    <path
      d={`M${x} ${y} H${x + w} C${x + w - 1} ${y + deep * 0.75} ${x + w * 0.72} ${y + deep} ${x + w / 2} ${y + deep} C${x + w * 0.28} ${y + deep} ${x + 1} ${y + deep * 0.75} ${x} ${y} Z`}
      fill={PYLON}
      stroke={PYLON_DEEP}
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
    <path d={`M${x + 2} ${y + deep * 0.36} H${x + w - 2}`} stroke={CHALK} strokeWidth="1.2" strokeLinecap="round" />
  </>
);

// ---- The corgi with the ball: the crosser ----

// The crosser's box; the corgi's paws are on the ground at y 77.
export const CORGI_BOX = "0 0 110 80";

// Where a part of the corgi is drawn: its own units (the crosser's), placed at `s` and moved by (`ox`, `oy`).
type Place = { s: number; x: (n: number) => number; y: (n: number) => number; at: (x: number, y: number) => string };
const placed = (s: number, ox: number, oy: number): Place => {
  const x = (n: number) => r(ox + n * s);
  const y = (n: number) => r(oy + n * s);
  return { s, x, y, at: (px, py) => `${x(px)} ${y(py)}` };
};
const AS_DRAWN = placed(1, 0, 0);

// The corgi's gait, in the drawing's units: it runs `step` in one step of its legs, and lifts a paw `lift` as it swings
// forward (`legStep` in src/drawing.tsx). A leg's top is in the body at y 61, and its paw on the ground at y 77.
const GAIT: Gait = { step: 24, lift: 3.2, top: 61, foot: 77 };

// The legs step as far as the corgi has run, so a paw that is down stays where it is on the ground. Each frame of a
// crossing, they are set by where the drawing is on the screen, read from its box (`EachFrame`). The page's pass takes
// 9 s on every screen, and the flight's crossing 2.4 s at another size, so the corgi runs faster on a wider screen.
const stride = (group: SVGGElement) => {
  const drawing = group.ownerSVGElement as SVGSVGElement;
  const legs = [...group.querySelectorAll<SVGGElement>(".gdf-step")].map((leg) => ({
    leg,
    late: leg.classList.contains("gdf-step-b") ? 0.5 : 0,
  }));
  return () => {
    const { left, width, height } = drawing.getBoundingClientRect();
    if (!height) return;
    const view = drawing.viewBox.baseVal;
    const run = left / Math.min(width / view.width, height / view.height) / GAIT.step;
    for (const { leg, late } of legs) leg.setAttribute("transform", legStep((((run + late) % 1) + 1) % 1, GAIT));
  };
};

// A short leg with a white sock, its paw on the ground at y 77, its top hidden in the body. `pair`: which of the two
// pairs it steps with (none in a still picture).
const leg = (p: Place, x: number, fur: string, pair?: "a" | "b") => (
  <g className={pair ? `gdf-step gdf-step-${pair}` : undefined}>
    <rect
      x={p.x(x - 3.5)}
      y={p.y(61)}
      width={7 * p.s}
      height={14.6 * p.s}
      rx={3.2 * p.s}
      fill={fur}
      stroke={CORGI_DEEP}
      strokeWidth={p.s}
    />
    <rect
      x={p.x(x - 3.5)}
      y={p.y(69)}
      width={7 * p.s}
      height={6.6 * p.s}
      rx={2 * p.s}
      fill={CORGI_CREAM}
      stroke={CORGI_DEEP}
      strokeWidth={p.s}
    />
    <ellipse
      className="gdf-paw"
      cx={p.x(x + 0.8)}
      cy={p.y(75.6)}
      rx={4.4 * p.s}
      ry={1.4 * p.s}
      fill={CORGI_CREAM}
      stroke={CORGI_DEEP}
      strokeWidth={0.9 * p.s}
    />
  </g>
);

// The tail: a fluffy plume over the rump, its root at (24, 51), the right and the lowest point of its outline, so that
// it turns about its root by its own box.
const tail = (p: Place, className?: string) => (
  <g className={className}>
    <path
      d={`M${p.at(24, 51)} C${p.at(17, 50)} ${p.at(11, 45)} ${p.at(12, 38.6)} C${p.at(16, 40)} ${p.at(19, 43)} ${p.at(23.6, 47.4)} Z`}
      fill={CORGI}
      stroke={CORGI_DEEP}
      strokeWidth={p.s}
      strokeLinejoin="round"
    />
    <path
      d={`M${p.at(12, 38.6)} C${p.at(13.6, 40.6)} ${p.at(14.6, 41.4)} ${p.at(16.4, 42.4)}`}
      stroke={CORGI_CREAM}
      strokeWidth={1.4 * p.s}
      fill="none"
      strokeLinecap="round"
    />
  </g>
);

// An ear that pokes up through the helmet, its base down in it, about (x, 32).
const ear = (p: Place, x: number, fur: string, className?: string) => (
  <g className={className}>
    <path
      d={`M${p.at(x - 4, 32.4)} L${p.at(x - 0.6, 17)} L${p.at(x + 4.4, 31.4)} Z`}
      fill={fur}
      stroke={CORGI_DEEP}
      strokeWidth={p.s}
      strokeLinejoin="round"
    />
    <path d={`M${p.at(x - 2, 29.6)} L${p.at(x - 0.6, 21.4)} L${p.at(x + 2.2, 29)} Z`} fill={PINK} />
  </g>
);

// The ball in its mouth, its middle at (98.6, 51).
const BALL_AT: [number, number] = [98.6, 51];
const heldBall = (p: Place, className?: string) => (
  <g className={className}>{football(p.x(BALL_AT[0]), p.y(BALL_AT[1]), 15 * p.s, 8.4 * p.s, -12, 1.1 * p.s, false)}</g>
);

// The body, the head, and the helmet, with nothing that moves about a point of its own.
const corgiBody = (p: Place) => (
  <>
    <path
      className="gdf-body"
      d={`M${p.at(30, 49)} C${p.at(40, 44.6)} ${p.at(70, 44)} ${p.at(80, 46)} C${p.at(88, 48)} ${p.at(90, 58)} ${p.at(86, 65)} C${p.at(83, 70)} ${p.at(77, 70.4)} ${p.at(71, 70)} L${p.at(34, 70)} C${p.at(26, 70)} ${p.at(20, 66)} ${p.at(20.4, 59)} C${p.at(20.6, 54)} ${p.at(24, 50.4)} ${p.at(30, 49)} Z`}
      fill={CORGI}
      stroke={CORGI_DEEP}
      strokeWidth={1.2 * p.s}
      strokeLinejoin="round"
    />
    <path d={`M${p.at(38, 70)} C${p.at(46, 66.4)} ${p.at(64, 66.4)} ${p.at(72, 70)} Z`} fill={CORGI_CREAM} />
    <path
      d={`M${p.at(80.6, 50)} C${p.at(87.4, 52)} ${p.at(89, 59)} ${p.at(85.6, 65)} C${p.at(84, 68)} ${p.at(80.6, 69.4)} ${p.at(77.6, 69)} C${p.at(80.4, 63)} ${p.at(80.8, 56)} ${p.at(80.6, 50)} Z`}
      fill={CORGI_CREAM}
    />
    {/* The head, and its white blaze. */}
    <ellipse
      className="gdf-head"
      cx={p.x(88.6)}
      cy={p.y(41)}
      rx={11 * p.s}
      ry={10 * p.s}
      fill={CORGI}
      stroke={CORGI_DEEP}
      strokeWidth={1.2 * p.s}
    />
    <path
      d={`M${p.at(90.4, 33)} C${p.at(92.4, 37)} ${p.at(93.4, 41)} ${p.at(94.4, 44)} L${p.at(88.8, 45)} C${p.at(89, 40)} ${p.at(89.4, 36)} ${p.at(90.4, 33)} Z`}
      fill={CORGI_CREAM}
    />
  </>
);

// The muzzle over the ball, the eye, and the helmet over the head with its chin strap.
const corgiFace = (p: Place) => (
  <>
    <path
      d={`M${p.at(91.4, 41)} C${p.at(97.4, 38.4)} ${p.at(104.6, 40.4)} ${p.at(105.6, 44.6)} C${p.at(105.8, 47.4)} ${p.at(101, 48.6)} ${p.at(94, 48.2)} C${p.at(91.6, 47.6)} ${p.at(90.4, 44)} ${p.at(91.4, 41)} Z`}
      fill={CORGI_CREAM}
      stroke={CORGI_DEEP}
      strokeWidth={p.s}
      strokeLinejoin="round"
    />
    <ellipse cx={p.x(105)} cy={p.y(42.6)} rx={1.9 * p.s} ry={1.5 * p.s} fill={INK} />
    {eye(p.x(93.4), p.y(37.6), 1.7 * p.s)}
    <path
      className="gdf-helmet"
      d={`M${p.at(77.4, 44)} C${p.at(75.6, 31)} ${p.at(84, 24.4)} ${p.at(92, 25.6)} C${p.at(98.6, 26.6)} ${p.at(101.4, 31)} ${p.at(100.4, 35.4)} L${p.at(95.2, 35.6)} C${p.at(92, 32.6)} ${p.at(87, 33.6)} ${p.at(86, 38.4)} L${p.at(85, 44.6)} C${p.at(82.4, 46)} ${p.at(78.8, 46)} ${p.at(77.4, 44)} Z`}
      fill={CHALK}
      stroke={COAL}
      strokeWidth={1.2 * p.s}
      strokeLinejoin="round"
    />
    <path
      d={`M${p.at(78.6, 39)} C${p.at(79, 31)} ${p.at(85, 26.6)} ${p.at(92, 27)}`}
      stroke={TURF}
      strokeWidth={2.6 * p.s}
      fill="none"
      strokeLinecap="round"
    />
    <circle cx={p.x(81.4)} cy={p.y(40.2)} r={1.6 * p.s} fill={COAL_LIGHT} stroke={COAL} strokeWidth={0.6 * p.s} />
    <path
      d={`M${p.at(85.4, 43)} Q${p.at(89, 49)} ${p.at(94.6, 48.4)}`}
      stroke={COAL}
      strokeWidth={1.2 * p.s}
      fill="none"
      strokeLinecap="round"
    />
  </>
);

// Lines that streak behind it as it runs: each slides 6 back as it fades, and stays inside the box.
const streaks = (
  <>
    {[54, 60, 66].map((y, nth) => (
      <path
        key={y}
        className={`gdf-streak gdf-streak-${nth + 1}`}
        d={`M${20 - nth * 2} ${y} H${11 - nth * 2}`}
        stroke={CHALK}
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0"
      />
    ))}
  </>
);

export const corgi = (
  <EachFrame frame={stride}>
    {moves}
    {streaks}
    {leg(AS_DRAWN, 30, CORGI_FAR, "a")}
    {leg(AS_DRAWN, 72, CORGI_FAR, "b")}
    <g className="gdf-bob">
      {tail(AS_DRAWN, "gdf-tail")}
      {ear(AS_DRAWN, 84, CORGI_FAR, "gdf-ear-far")}
      {corgiBody(AS_DRAWN)}
      {heldBall(AS_DRAWN, "gdf-ball")}
      {corgiFace(AS_DRAWN)}
      {ear(AS_DRAWN, 92, CORGI, "gdf-ear-near")}
    </g>
    {leg(AS_DRAWN, 38, CORGI, "b")}
    {leg(AS_DRAWN, 80, CORGI, "a")}
  </EachFrame>
);

// ---- The TV with the game on, and a bowl of chips: the corner ----

export const tvCorner = (
  <>
    {moves}
    <g className="gdf-antenna">
      {limb("M31 15 L21 4.4", 0.9, STEEL, STEEL_DEEP)}
      {limb("M31 15 L42 5", 0.9, STEEL, STEEL_DEEP)}
      <circle cx="21" cy="4.4" r="1.7" fill={PYLON} stroke={PYLON_DEEP} strokeWidth="0.8" />
      <circle cx="42" cy="5" r="1.7" fill={PYLON} stroke={PYLON_DEEP} strokeWidth="0.8" />
    </g>
    <path d="M12 49 L8.6 58.4 M50 49 L53.4 58.4" stroke={WOOD_DEEP} strokeWidth="2.6" strokeLinecap="round" />
    <rect className="gdf-cabinet" x="5" y="14" width="52" height="36" rx="5" fill={WOOD} stroke={WOOD_DEEP} strokeWidth="1.3" />
    <ellipse cx="31" cy="14.4" rx="5" ry="2" fill={WOOD_LIGHT} stroke={WOOD_DEEP} strokeWidth="1" />
    {/* The screen: a field seen from behind the kicker, and the score at its top. */}
    <rect className="gdf-screen" x="9" y="18" width="37" height="28" rx="4" fill={FIELD} stroke={COAL_DEEP} strokeWidth="1.3" />
    <path d="M11 41.6 H44 M13.4 36.6 H41.6" stroke={TURF_LIGHT} strokeWidth="0.8" strokeLinecap="round" />
    <path
      className="gdf-post"
      d="M27.5 40.6 V33 M21.5 33 H33.5 M21.5 33 V27.4 M33.5 33 V27.4"
      stroke={CHEESE}
      strokeWidth="1.5"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <rect className="gdf-score" x="10.4" y="19.4" width="34.2" height="7" rx="1.6" fill={COAL} />
    {words("HOME", 16.2, 24.6, 4.4, 9.6, CHALK)}
    {words("7", 24.6, 25.4, 6.8, 3.8, CHEESE, "gdf-seven")}
    {words("10", 24.6, 25.4, 6.8, 6.4, CHEESE, "gdf-ten")}
    {words("AWAY", 33.4, 24.6, 4.4, 9.6, CHALK)}
    {words("3", 41.3, 25.4, 6.8, 3.8, CHEESE)}
    {/* The kick: from the foot of the screen, up and away through the posts. */}
    <g className="gdf-kick">{football(27.5, 43, 8, 4.8, -8, 0.9)}</g>
    <g className="gdf-good">
      <rect className="gdf-banner" x="13.2" y="33.4" width="29" height="10" rx="2.4" fill={COAL} stroke={CHEESE} strokeWidth="0.9" />
      {words("GOOD!", 27.7, 41.2, 7.6, 23, CHEESE)}
    </g>
    <rect className="gdf-flicker" x="9.6" y="18.6" width="35.8" height="26.8" rx="3.6" fill={COAL_LIGHT} />
    {/* The knobs and the speaker. */}
    <circle cx="51.2" cy="23.6" r="2.6" fill={COAL} stroke={COAL_DEEP} strokeWidth="0.8" />
    <path d="M51.2 21.6 V23.6" stroke={STEEL} strokeWidth="0.9" strokeLinecap="round" />
    <circle cx="51.2" cy="31.4" r="2.6" fill={COAL} stroke={COAL_DEEP} strokeWidth="0.8" />
    <path d="M50 30.2 L51.2 31.4" stroke={STEEL} strokeWidth="0.9" strokeLinecap="round" />
    <path d="M48.8 37.6 H53.6 M48.8 40.4 H53.6 M48.8 43.2 H53.6" stroke={WOOD_DEEP} strokeWidth="1" strokeLinecap="round" />
    {chipBowl(1.4, 52.4, 26, 10)}
  </>
);

// ---- The zebra referee, beside "Thank you" ----

// The shoulders: half an ellipse about (32, 63.4), its outline inside the box, and its top at x.
const SHOULDER = { x: 32, y: 63.4, rx: 21, ry: 17 };
const shoulderTop = (x: number) => r(SHOULDER.y - SHOULDER.ry * Math.sqrt(Math.max(0, 1 - ((x - SHOULDER.x) / SHOULDER.rx) ** 2)));

// A zebra seen from the front, its whistle in its mouth, both arms up: the referee's sign for a score. Its own stripes
// are its shirt.
const zebra = (
  <>
    {/* The arms, behind the shoulders, each turning on its shoulder. */}
    <g className="gdf-arm-left">
      {limb("M18 52 L7.6 31 L6.6 20", 4.6, ZEBRA, ZEBRA_STRIPE)}
      <path d="M10.9 43.7 L15.2 41.4 M7.1 36.3 L11.3 34.1" stroke={ZEBRA_STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <ellipse className="gdf-hoof" cx="6.6" cy="18.4" rx="3.2" ry="2.6" fill={ZEBRA_MUZZLE} stroke={ZEBRA_STRIPE} strokeWidth="0.9" />
    </g>
    <g className="gdf-arm-right">
      {limb("M46 52 L56.4 31 L57.4 20", 4.6, ZEBRA, ZEBRA_STRIPE)}
      <path d="M53.1 43.7 L48.8 41.4 M56.9 36.3 L52.7 34.1" stroke={ZEBRA_STRIPE} strokeWidth="1.8" strokeLinecap="round" />
      <ellipse className="gdf-hoof" cx="57.4" cy="18.4" rx="3.2" ry="2.6" fill={ZEBRA_MUZZLE} stroke={ZEBRA_STRIPE} strokeWidth="0.9" />
    </g>
    <path
      className="gdf-shoulders"
      d={`M${SHOULDER.x - SHOULDER.rx} ${SHOULDER.y} A${SHOULDER.rx} ${SHOULDER.ry} 0 0 1 ${SHOULDER.x + SHOULDER.rx} ${SHOULDER.y} Z`}
      fill={ZEBRA}
      stroke={ZEBRA_STRIPE}
      strokeWidth="1.1"
    />
    {[14, 21, 40, 47].map((x) => (
      <path key={x} d={`M${x} ${shoulderTop(x)} L${x + 3} ${shoulderTop(x + 3)} V${SHOULDER.y} H${x} Z`} fill={ZEBRA_STRIPE} />
    ))}
    <path d="M26 48.4 L32 55 L38 48.4" stroke={ZEBRA_STRIPE} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    {/* The whistle's cord, round its neck. */}
    <path d="M27.6 47.4 Q32 56 36.4 47.4" stroke={PYLON} strokeWidth="1" fill="none" strokeLinecap="round" />
    {/* The ears, the mane between them, and the head. */}
    <g className="gdf-twitch">
      <path
        d="M24.6 17.4 C20 13 19.4 7.4 20.6 4.6 C24 6.4 26.6 10.4 27.6 15.4 Z"
        fill={ZEBRA}
        stroke={ZEBRA_STRIPE}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path d="M22.6 12.6 C21.8 10.4 21.6 8.4 21.8 7.2 C23.4 8.6 24.6 10.8 25.2 13.4 Z" fill={PINK} />
    </g>
    <g>
      <path
        d="M39.4 17.4 C44 13 44.6 7.4 43.4 4.6 C40 6.4 37.4 10.4 36.4 15.4 Z"
        fill={ZEBRA}
        stroke={ZEBRA_STRIPE}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path d="M41.4 12.6 C42.2 10.4 42.4 8.4 42.2 7.2 C40.6 8.6 39.4 10.8 38.8 13.4 Z" fill={PINK} />
    </g>
    <path d="M28.4 13 L28.8 5.4 H35.2 L35.6 13 Z" fill={ZEBRA_STRIPE} />
    <path d="M29 9.2 H35 M28.8 6.8 H35.2" stroke={ZEBRA} strokeWidth="1" />
    <path
      className="gdf-head"
      d="M22.4 22 C22 13.4 26.4 10.4 32 10.4 C37.6 10.4 42 13.4 41.6 22 L40.8 35 C40.4 41 23.6 41 23.2 35 Z"
      fill={ZEBRA}
      stroke={ZEBRA_STRIPE}
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
    <path
      d="M22.6 19 Q26 19.6 27.4 22 M22.6 25 Q25.6 25.4 26.4 28 M23 31 Q25.4 31.4 26.2 33.6 M41.4 19 Q38 19.6 36.6 22 M41.4 25 Q38.4 25.4 37.6 28 M41 31 Q38.6 31.4 37.8 33.6 M29.4 13.4 Q32 16.4 34.6 13.4 M28.6 17.4 Q32 20.4 35.4 17.4"
      stroke={ZEBRA_STRIPE}
      strokeWidth="1.8"
      fill="none"
      strokeLinecap="round"
    />
    <g className="gdf-blink">{eyes(27.6, 36.4, 25.6, 2)}</g>
    <ellipse className="gdf-muzzle" cx="32" cy="38.4" rx="8.4" ry="5.8" fill={ZEBRA_MUZZLE} stroke={ZEBRA_STRIPE} strokeWidth="1" />
    <ellipse cx="29" cy="36.6" rx="1.2" ry="1.6" fill={ZEBRA_STRIPE} />
    <ellipse cx="35" cy="36.6" rx="1.2" ry="1.6" fill={ZEBRA_STRIPE} />
    {/* The whistle, in the corner of its mouth, and its sound. */}
    <rect x="34.6" y="40.4" width="7.6" height="3.6" rx="1.8" fill={STEEL} stroke={STEEL_DEEP} strokeWidth="0.8" />
    <circle cx="40" cy="42.2" r="1" fill={STEEL_DEEP} />
    <path
      className="gdf-tweet"
      d="M43.6 39.2 L46.2 37.4 M44.2 42.2 H47.4 M43.6 45.2 L46.2 47"
      stroke={PYLON}
      strokeWidth="1.3"
      strokeLinecap="round"
    />
  </>
);

export const zebraThanks = (
  <>
    {moves}
    {zebra}
  </>
);

// After a reply: the zebra stands behind a sideline sign that says what the reply means.
const sideline = (top: string, topLength: number, bottom: string, bottomLength: number) => (
  <>
    {moves}
    <g transform="translate(9.6 -3.4) scale(0.7)">{zebra}</g>
    <rect className="gdf-sign" x="3" y="38" width="58" height="24.4" rx="3" fill={CHALK} stroke={TURF_DEEP} strokeWidth="1.2" />
    <rect className="gdf-sign-edge" x="5.6" y="40.4" width="52.8" height="19.6" rx="2" fill="none" stroke={TURF} strokeWidth="0.9" />
    {words(top, 32, 48.6, 7.4, topLength, TURF_DEEP)}
    {words(bottom, 32, 56.8, 7.4, bottomLength, PIGSKIN_DEEP)}
  </>
);
export const seeYouAtKickoff = sideline("SEE YOU AT", 44, "KICKOFF!", 38);
export const nextGame = sideline("NEXT GAME,", 44, "THEN!", 24);

// ---- The link's picture and the email's: the corgi on the field ----

// The corgi a little over half size, on the turf in front of the posts. Its moving parts are drawn in the picture's own
// units, and the group that holds them is placed by no transform of its own, so each turns about a point given in them
// (index.tsx): the whole corgi about its back paw on the ground, the tail on its root, and the near ear on its base.
const PICTURE = placed(0.56, -2, 12.9);
export const kickoff = (
  <>
    <path
      d="M22 38 V22 M13 22 H31 M13 22 V8 M31 22 V8"
      stroke={CHEESE}
      strokeWidth="1.8"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M0 56 Q32 53.6 64 56 V64 H0 Z" fill={TURF} stroke={TURF_DEEP} strokeWidth="0.8" />
    <path d="M6 60.6 H58" stroke={CHALK} strokeWidth="1.4" strokeLinecap="round" />
    <g className="gdf-pic-corgi">
      {leg(PICTURE, 30, CORGI_FAR)}
      {leg(PICTURE, 72, CORGI_FAR)}
      {tail(PICTURE, "gdf-pic-tail")}
      {ear(PICTURE, 84, CORGI_FAR)}
      {corgiBody(PICTURE)}
      {heldBall(PICTURE, "gdf-pic-ball")}
      {corgiFace(PICTURE)}
      {ear(PICTURE, 92, CORGI, "gdf-pic-ear")}
      {leg(PICTURE, 38, CORGI)}
      {leg(PICTURE, 80, CORGI)}
    </g>
  </>
);

// ---- What falls ----

export const bigFootball = football(32, 32, 50, 28, -32, 1.6);
export const smallFootball = football(32, 32, 36, 20, 24, 1.4);

// A foam finger, number one up, that says GO!
export const foamFinger = (
  <g transform="rotate(-10 32 32)">
    <rect x="25" y="4" width="11" height="28" rx="5.5" fill={FOAM} stroke={TURF_DEEP} strokeWidth="1.3" />
    <ellipse cx="17.4" cy="38" rx="5" ry="7" transform="rotate(-24 17.4 38)" fill={FOAM} stroke={TURF_DEEP} strokeWidth="1.3" />
    <rect className="gdf-palm" x="16" y="26" width="31" height="25" rx="8" fill={FOAM} stroke={TURF_DEEP} strokeWidth="1.3" />
    <path d="M36 30 V26 M41 31 V27" stroke={TURF_DEEP} strokeWidth="1" strokeLinecap="round" />
    <rect x="18" y="50" width="27" height="9" rx="2" fill={CHALK} stroke={TURF_DEEP} strokeWidth="1.2" />
    {words("GO!", 31.4, 45.4, 11, 20, CHALK)}
  </g>
);

export const starPennant = pennant(
  13,
  9,
  48,
  12,
  COAL,
  COAL_DEEP,
  <>
    {star(17, 9, 5, CHEESE, CHEESE_DEEP, 0.8)}
    <path d="M27 4.6 L27 13.4 M33 5.8 L33 12.2" stroke={CHEESE} strokeWidth="1.6" strokeLinecap="round" />
  </>,
);

export const zigzagPennant = pennant(
  10,
  12,
  46,
  -14,
  PYLON,
  PYLON_DEEP,
  <path
    d="M6 9 L11 4.6 L16 9 L21 5.4 L26 9 L31 6.6 L36 9"
    stroke={CHALK}
    strokeWidth="2"
    fill="none"
    strokeLinejoin="round"
    strokeLinecap="round"
  />,
);

// A helmet seen from the side, facing right, with its face mask.
export const helmet = (
  <>
    <path
      d="M8 40 C6 20 20 8 36 9 C50 10 58 20 57 32 L44 33 C40 33 38 36 38 40 L37 48 C30 50 14 50 8 40 Z"
      fill={CHALK}
      stroke={COAL}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path d="M12 34 C12 20 22 11 36 11" stroke={TURF} strokeWidth="4.4" fill="none" strokeLinecap="round" />
    <circle cx="27" cy="34" r="3.6" fill={COAL_LIGHT} stroke={COAL} strokeWidth="1.2" />
    <path
      d="M44 33 C50 33 56 36 58 42 M42 40 H58 M40 47 C48 48 54 47 58 42"
      stroke={COAL}
      strokeWidth="2.6"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M50 33.4 V46.8" stroke={COAL} strokeWidth="2.2" strokeLinecap="round" />
  </>
);

export const whistle = (
  <>
    <path d="M20 26 C10 22 8 12 14 8 C20 4 30 8 34 18" stroke={PYLON} strokeWidth="2.2" fill="none" strokeLinecap="round" />
    <path
      d="M16 30 H40 V26 H50 V36 H40 C40 44 34 50 26 50 C18 50 12 44 12 38 C12 33 14 30 16 30 Z"
      fill={STEEL}
      stroke={STEEL_DEEP}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <circle cx="26" cy="39" r="5" fill={WHITE} stroke={STEEL_DEEP} strokeWidth="1.2" />
    <rect x="31" y="30" width="5" height="3" fill={COAL} />
    <circle cx="17" cy="29" r="3.4" fill="none" stroke={STEEL_DEEP} strokeWidth="1.6" />
  </>
);

export const pizza = (
  <g transform="rotate(16 32 32)">
    <path d="M32 58 L12 14 Q32 6 52 14 Z" fill={CHEESE} stroke={CHEESE_DEEP} strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M10 13 Q32 3 54 13 L52 17 Q32 9 12 17 Z" fill={CRUST} stroke={CRUST_DEEP} strokeWidth="1.3" strokeLinejoin="round" />
    {[
      [27, 22],
      [38, 25],
      [31, 37],
    ].map(([x, y]) => (
      <circle key={x} cx={x} cy={y} r="4.2" fill={TOMATO} stroke={TOMATO_DEEP} strokeWidth="1" />
    ))}
    <path d="M24 30 q2 4 0 7 M40 33 q-1 4 1 6" stroke={CHEESE_DEEP} strokeWidth="1" fill="none" strokeLinecap="round" />
  </g>
);

export const pretzel = (
  <>
    <path
      d="M32 50 C20 50 8 42 10 28 C12 16 26 14 30 24 C33 32 26 44 18 50 M32 50 C44 50 56 42 54 28 C52 16 38 14 34 24 C31 32 38 44 46 50"
      stroke={PIGSKIN_DEEP}
      strokeWidth="9.6"
      fill="none"
      strokeLinecap="round"
    />
    <path
      d="M32 50 C20 50 8 42 10 28 C12 16 26 14 30 24 C33 32 26 44 18 50 M32 50 C44 50 56 42 54 28 C52 16 38 14 34 24 C31 32 38 44 46 50"
      stroke={PIGSKIN_LIGHT}
      strokeWidth="7"
      fill="none"
      strokeLinecap="round"
    />
    {[
      [14, 30],
      [22, 21],
      [44, 21],
      [50, 33],
      [30, 49],
      [38, 48],
      [25, 40],
    ].map(([x, y]) => (
      <rect key={`${x}-${y}`} x={x - 0.8} y={y - 0.8} width="1.8" height="1.8" rx="0.3" fill={WHITE} />
    ))}
  </>
);

// A long sandwich, a hero, for the whole couch.
export const hero = (
  <g transform="rotate(-14 32 32)">
    <path d="M4 34 Q4 26 14 26 H50 Q60 26 60 34 Z" fill={CRUST} stroke={CRUST_DEEP} strokeWidth="1.3" strokeLinejoin="round" />
    <path
      d="M4 36 Q8 33 12 36 Q16 39 20 36 Q24 33 28 36 Q32 39 36 36 Q40 33 44 36 Q48 39 52 36 Q56 33 60 36"
      stroke={LETTUCE}
      strokeWidth="3"
      fill="none"
      strokeLinecap="round"
    />
    <rect x="6" y="37" width="52" height="3.4" rx="1.4" fill={TOMATO} stroke={TOMATO_DEEP} strokeWidth="0.8" />
    <rect x="6" y="40.6" width="52" height="2.8" rx="1.2" fill={CHEESE} stroke={CHEESE_DEEP} strokeWidth="0.8" />
    <path d="M4 43 H60 Q60 50 50 50 H14 Q4 50 4 43 Z" fill={CRUST} stroke={CRUST_DEEP} strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M16 29 l3 -1.4 M28 28.6 l3 -1.4 M40 29 l3 -1.4" stroke={CHEESE_LIGHT} strokeWidth="1.4" strokeLinecap="round" />
  </g>
);

// A nacho with cheese on it.
export const nacho = (
  <>
    <path d="M32 6 Q56 48 56 48 Q32 58 8 48 Q32 6 32 6 Z" fill={CHIP} stroke={CHIP_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <path
      d="M20 30 Q32 24 44 30 Q46 36 42 38 Q40 44 37 38 Q32 36 28 40 Q25 45 24 38 Q18 36 20 30 Z"
      fill={CHEESE}
      stroke={CHEESE_DEEP}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <circle cx="30" cy="44" r="2" fill={LETTUCE} />
    <circle cx="38" cy="47" r="1.8" fill={TOMATO} />
  </>
);

// A coach's clipboard with a play on it: X's, O's, and the way the ball goes.
export const clipboard = (
  <g transform="rotate(8 32 32)">
    <rect x="11" y="7" width="42" height="52" rx="3" fill={WOOD} stroke={WOOD_DEEP} strokeWidth="1.4" />
    <rect x="15" y="13" width="34" height="42" rx="1" fill={CHALK} stroke={WOOD_DEEP} strokeWidth="0.9" />
    <rect x="24" y="4" width="16" height="7" rx="2" fill={STEEL} stroke={STEEL_DEEP} strokeWidth="1.1" />
    <path
      d="M19 22 l4 4 M23 22 l-4 4 M30 22 l4 4 M34 22 l-4 4 M41 22 l4 4 M45 22 l-4 4"
      stroke={COAL}
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    {[21, 32, 43].map((x) => (
      <circle key={x} cx={x} cy="44" r="2.4" fill="none" stroke={TURF_DEEP} strokeWidth="1.5" />
    ))}
    <path d="M32 41 C30 34 38 32 42 28" stroke={PYLON} strokeWidth="1.5" fill="none" strokeLinecap="round" strokeDasharray="2.4 1.8" />
    <path d="M39.6 27.2 L42.8 27.6 L42.2 30.8" stroke={PYLON} strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </g>
);

export const megaphone = (
  <g transform="rotate(-18 32 32)">
    <g className="gdf-loud">
      <path d="M52 22 Q56 32 52 42" stroke={CHEESE_DEEP} strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </g>
    <g className="gdf-loud gdf-loud-late">
      <path d="M57 18 Q62 32 57 46" stroke={CHEESE_DEEP} strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </g>
    <path d="M10 28 L44 16 V48 L10 36 Z" fill={PYLON} stroke={PYLON_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M26 22.4 V41.6" stroke={CHALK} strokeWidth="3.4" />
    <ellipse cx="44" cy="32" rx="4" ry="16" fill={PYLON_DEEP} stroke={PYLON_DEEP} strokeWidth="1.2" />
    <rect x="6" y="27" width="6" height="10" rx="2" fill={COAL} />
    <path d="M24 38 L22 48" stroke={COAL} strokeWidth="3.4" strokeLinecap="round" />
  </g>
);

export const confetti = (
  <>
    {[
      [12, 14, 20, PYLON],
      [40, 10, -30, CHEESE],
      [24, 30, 50, TURF],
      [50, 34, 10, CHALK],
      [16, 48, -20, CHEESE],
      [38, 50, 70, PYLON],
    ].map(([x, y, deg, fill]) => (
      <rect
        key={`${x}-${y}`}
        x={Number(x) - 4}
        y={Number(y) - 2}
        width="8"
        height="4"
        rx="0.8"
        transform={`rotate(${deg} ${x} ${y})`}
        fill={String(fill)}
        stroke={COAL}
        strokeWidth="0.7"
      />
    ))}
    <g className="gdf-twinkle">{glint(32, 22, 6, CHEESE)}</g>
    <g className="gdf-twinkle gdf-twinkle-late">{glint(52, 52, 5, CHALK)}</g>
  </>
);

// A chipmunk peeks out of a bowl of chips, a chip in its paws: it says "Pass the chips!"
export const chipmunkInChips = (
  <>
    <ellipse cx="22.6" cy="14" rx="3.6" ry="4" fill={CHIPMUNK} stroke={CHIPMUNK_DEEP} strokeWidth="1" />
    <ellipse cx="41.4" cy="14" rx="3.6" ry="4" fill={CHIPMUNK} stroke={CHIPMUNK_DEEP} strokeWidth="1" />
    <ellipse cx="32" cy="25" rx="11" ry="10" fill={CHIPMUNK} stroke={CHIPMUNK_DEEP} strokeWidth="1.1" />
    <path d="M32 15.4 V23" stroke={CHIPMUNK_DEEP} strokeWidth="2" strokeLinecap="round" />
    <path
      d="M26.6 17 Q25.4 22 26.2 27 M37.4 17 Q38.6 22 37.8 27"
      stroke={CHIPMUNK_DEEP}
      strokeWidth="1.2"
      fill="none"
      strokeLinecap="round"
    />
    <ellipse cx="32" cy="29.4" rx="6.4" ry="4.6" fill={CHIPMUNK_LIGHT} />
    {eyes(27.8, 36.2, 23.6, 1.7)}
    <circle cx="32" cy="27.6" r="1.3" fill={INK} />
    {chip(32, 35, 1.4, 0)}
    <ellipse cx="27" cy="36.6" rx="2.6" ry="2" fill={CHIPMUNK} stroke={CHIPMUNK_DEEP} strokeWidth="0.8" />
    <ellipse cx="37" cy="36.6" rx="2.6" ry="2" fill={CHIPMUNK} stroke={CHIPMUNK_DEEP} strokeWidth="0.8" />
    {chipBowl(8, 38, 48, 18)}
  </>
);

// ---- The two by the maker's line ----

const LITTLE = placed(0.56, -2, 15);
export const littleCorgi = (
  <>
    {leg(LITTLE, 30, CORGI_FAR)}
    {leg(LITTLE, 72, CORGI_FAR)}
    {tail(LITTLE)}
    {ear(LITTLE, 84, CORGI_FAR)}
    {corgiBody(LITTLE)}
    {heldBall(LITTLE)}
    {corgiFace(LITTLE)}
    {ear(LITTLE, 92, CORGI)}
    {leg(LITTLE, 38, CORGI)}
    {leg(LITTLE, 80, CORGI)}
  </>
);

export const littleZebra = zebraThanks;

// ---- The small things that fall ----

export const small: ReactNode[] = [
  <g key="a">{football(32, 32, 52, 30, -30, 2)}</g>,
  <g key="b">{star(32, 33, 26, CHEESE, CHEESE_DEEP, 2)}</g>,
  <g key="c">
    <rect x="18" y="24" width="28" height="14" rx="2" transform="rotate(-24 32 31)" fill={PYLON} stroke={PYLON_DEEP} strokeWidth="2" />
  </g>,
  <g key="d">
    <path d="M14 14 L50 50 M50 14 L14 50" stroke={CHALK} strokeWidth="9" strokeLinecap="round" />
    <path d="M14 14 L50 50 M50 14 L14 50" stroke={COAL} strokeWidth="4" strokeLinecap="round" />
  </g>,
  <g key="e">
    <circle cx="32" cy="32" r="18" fill="none" stroke={CHALK} strokeWidth="11" />
    <circle cx="32" cy="32" r="18" fill="none" stroke={TURF_DEEP} strokeWidth="6" />
  </g>,
  <g key="f">{chip(32, 34, 4, 12)}</g>,
  <g key="g">
    <rect x="16" y="22" width="32" height="18" rx="2" transform="rotate(30 32 31)" fill={TURF} stroke={TURF_DEEP} strokeWidth="2" />
  </g>,
  <g key="h">{glint(32, 32, 28, CHEESE)}</g>,
];
