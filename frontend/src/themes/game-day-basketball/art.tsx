import type { ReactNode } from "react";
import { EachFrame, eye, eyes, type Gait, glint, legStep } from "../../drawing";

// Game day on the court: a kangaroo in a sweatband hops across, and dribbles a basketball as it goes: the ball goes down
// to the floor while its feet are down, and comes back up to its paw as it hops. A joey peeks out of its pouch. Once in
// each pass, in the middle of the screen, it dunks: it leaps with the ball held up in both paws, hangs at the top, slams
// the ball down to the floor, and lands as the ball bounces back up to its paw. In the opening flight it makes one long
// leap across the clouds, the ball up for the dunk. Basketballs, sneakers, orange slices, pom-poms, and court-side
// snacks fall, and a hamster in a high-top calls "Nothing but net!". In the corner, a ball arcs in and drops through the
// hoop: the net swishes, and the ball bounces on the floor. Beside "Thank you", a giraffe balances a basketball on its
// head.

const BALL = "#ef7a2a";
const BALL_DEEP = "#5a2406";
const BALL_LIGHT = "#f8b07a";
const ROO = "#c98450";
const ROO_FAR = "#a86a3c";
const ROO_DEEP = "#4e2a10";
const ROO_LIGHT = "#f4dcbc";
const BERRY = "#a3237f";
const BERRY_DEEP = "#55093f";
const AQUA = "#3ccad0";
const AQUA_DEEP = "#0b6066";
const AQUA_LIGHT = "#bff0f0";
const GIRAFFE = "#f4c45a";
const GIRAFFE_DEEP = "#6e4210";
const SPOT = "#b8682a";
const HORN = "#7a4a1c";
const HAMSTER = "#e8b07a";
const HAMSTER_DEEP = "#6a3a14";
const HAMSTER_LIGHT = "#fff1de";
const WOOD = "#e2b06e";
const WOOD_DEEP = "#7c5222";
const WOOD_LIGHT = "#f4d4a4";
const RIM = "#ef5a22";
const RIM_DEEP = "#7a2406";
const NET = "#ffffff";
const NET_DEEP = "#8a93a6";
const BOARD = "#f8fbff";
const BOARD_DEEP = "#5c6678";
const STEEL = "#cfd5dc";
const STEEL_DEEP = "#4f5866";
const ORANGE = "#ffa040";
const ORANGE_DEEP = "#9a4a06";
const PITH = "#fff4dc";
const GOLD = "#f7c531";
const GOLD_DEEP = "#7e5a06";
const PINK = "#f4a6a0";
const INK = "#2c2a33";
const WHITE = "#ffffff";

const r = (n: number) => +n.toFixed(2);

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, and each loop ends as it starts. A part
// turns about a point on itself: in the drawing's own units where no group above it moves or is placed, and otherwise
// by its own box (`fill-box`).
// - The kangaroo hops, set by `bound` below, not by a style: each frame of a crossing reads how far it has run. Its feet
//   are down for half of each hop and push back along the ground, so a foot that is down stays put; then it is in the
//   air. The ball goes down to the floor and back up while its feet are down, and rides under its paw while it is in
//   the air. Once in each pass, in the middle of the screen, it dunks: the leaper, in place of the hopper, is in the
//   air for two and a half hops' run; it holds the ball up, swings it down, and lets it go to the floor. The crosser
//   sets `rolls`, so the page does not rock it.
// - In the opening flight (`.flight-mascot`) only the leaper shows, in one long leap across the clouds.
// - The corner: in each 6 s, a ball arcs in from the left and drops through the hoop; the net swishes as it goes
//   through, and it bounces once on the floor and is gone.
// - Beside "Thank you": the giraffe blinks, flicks an ear, swishes its tail, and the ball wobbles on its head.
// - Falling: the trophy's glint and the pom-pom twinkle.
const moves = (
  <style>{`.gdh-leap { opacity: 0 }
.flight-mascot .gdh-hop, .flight-mascot .gdh-dribble { opacity: 0 }
.flight-mascot .gdh-leap { opacity: 1 }
.gdh-slam-lines, .gdh-thud { opacity: 0 }
.gdh-shot, .gdh-lines { opacity: 0 }
@media (prefers-reduced-motion: no-preference) {
.gdh-shot { animation: gdh-shot 6s linear infinite }
.gdh-shot-x { animation: gdh-shot-x 6s linear infinite }
.gdh-shot-y { animation: gdh-shot-y 6s linear infinite }
.gdh-net { transform-box: view-box; transform-origin: 48px 28px; animation: gdh-net 6s ease-out infinite }
.gdh-lines { animation: gdh-lines 6s linear infinite }
.gdh-blink { transform-box: fill-box; transform-origin: 50% 50%; animation: gdh-blink 4.4s ease-in-out infinite }
.gdh-flick { transform-box: fill-box; transform-origin: 100% 50%; animation: gdh-flick 4.4s ease-in-out infinite }
.gdh-swish { transform-box: fill-box; transform-origin: 100% 0%; animation: gdh-swish 2.2s ease-in-out infinite }
.gdh-wobble { transform-box: view-box; transform-origin: 44px 15.6px; animation: gdh-wobble 2.2s ease-in-out infinite }
.gdh-twinkle { transform-box: fill-box; transform-origin: 50% 50%; animation: gdh-twinkle 1.8s ease-in-out infinite }
.gdh-twinkle-late { animation-delay: -0.9s }
}
@keyframes gdh-shot { 0%, 9.9%, 76.1%, 100% { opacity: 0 } 10%, 70% { opacity: 1 } 76% { opacity: 0 } }
@keyframes gdh-shot-x { 0%, 10%, 100% { transform: translateX(0) } 40%, 76% { transform: translateX(38px) } }
@keyframes gdh-shot-y {
  0% { transform: translateY(0) }
  10% { transform: translateY(0); animation-timing-function: cubic-bezier(0.33, 0.67, 0.67, 1) }
  26% { transform: translateY(-34px); animation-timing-function: cubic-bezier(0.33, 0, 0.67, 0.33) }
  40% { transform: translateY(-21px); animation-timing-function: linear }
  48% { transform: translateY(-6px); animation-timing-function: cubic-bezier(0.33, 0, 0.67, 0.33) }
  56% { transform: translateY(9.4px); animation-timing-function: cubic-bezier(0.33, 0.67, 0.67, 1) }
  62% { transform: translateY(2.4px); animation-timing-function: cubic-bezier(0.33, 0, 0.67, 0.33) }
  68%, 76% { transform: translateY(9.4px) }
  100% { transform: translateY(0) }
}
@keyframes gdh-net { 0%, 43%, 100% { transform: none } 48% { transform: scaleY(1.28) skewX(-6deg) } 53% { transform: scaleY(0.92) skewX(5deg) } 58% { transform: scaleY(1.06) skewX(-2deg) } 64% { transform: none } }
@keyframes gdh-lines { 0%, 42%, 56%, 100% { opacity: 0 } 44%, 52% { opacity: 1 } }
@keyframes gdh-blink { 0%, 44%, 48%, 100% { transform: none } 46% { transform: scaleY(0.1) } }
@keyframes gdh-flick { 0%, 70%, 80%, 100% { transform: none } 74% { transform: rotate(-16deg) } 77% { transform: rotate(6deg) } }
@keyframes gdh-swish { 0%, 100% { transform: none } 30% { transform: rotate(10deg) } 60% { transform: rotate(-6deg) } }
@keyframes gdh-wobble { 0%, 100% { transform: rotate(-5deg) } 50% { transform: rotate(5deg) } }
@keyframes gdh-twinkle { 0%, 100% { transform: scale(0.7); opacity: 0.6 } 50% { transform: scale(1.15); opacity: 1 } }`}</style>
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

// A basketball about (x, y), radius `rad`, turned `deg`: orange, and its four dark seams: two across its middle, and two
// that curve in from its sides. Every seam ends 0.9 of the radius from the middle at most, and on a small ball nearer,
// so its round end, and the half of the ball's edge over it, stay inside the ball.
const basketball = (x: number, y: number, rad: number, deg = 0, edge = 1.2, className?: string) => {
  const at = (dx: number, dy: number) => `${r(x + dx * rad)} ${r(y + dy * rad)}`;
  const seam = Math.max(0.6, rad * 0.09);
  const end = Math.min(0.9, (rad - seam / 2 - edge / 2 - 0.08) / rad);
  const k = end / 0.9;
  return (
    <g className={className}>
      <circle className="gdh-hide" cx={x} cy={y} r={rad} fill={BALL} stroke={BALL_DEEP} strokeWidth={edge} />
      <path
        d={`M${at(-0.36, -0.5)} C${at(-0.1, -0.7)} ${at(0.3, -0.7)} ${at(0.5, -0.5)}`}
        stroke={BALL_LIGHT}
        strokeWidth={seam * 1.4}
        fill="none"
        strokeLinecap="round"
      />
      <g transform={deg ? `rotate(${deg} ${x} ${y})` : undefined}>
        <path
          className="gdh-seam"
          d={`M${at(-end, 0)} L${at(end, 0)} M${at(0, -end)} L${at(0, end)} M${at(-0.5 * k, -0.74 * k)} Q${at(-0.02, 0)} ${at(-0.5 * k, 0.74 * k)} M${at(0.5 * k, -0.74 * k)} Q${at(0.02, 0)} ${at(0.5 * k, 0.74 * k)}`}
          stroke={BALL_DEEP}
          strokeWidth={seam}
          fill="none"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
};

// A high-top sneaker seen from the side, its toe to the right, its sole on y; `s` 1 about 40 long.
const sneaker = (x: number, y: number, s: number, upper: string, edge: string) => {
  const at = (dx: number, dy: number) => `${r(x + dx * s)} ${r(y + dy * s)}`;
  return (
    <g>
      <path
        d={`M${at(0, -4)} L${at(0, -26)} C${at(0, -29)} ${at(4, -30)} ${at(9, -29)} L${at(14, -27)} C${at(17, -19)} ${at(24, -15)} ${at(34, -12)} C${at(40, -10.4)} ${at(41, -6)} ${at(40, -4)} Z`}
        fill={upper}
        stroke={edge}
        strokeWidth={1.2 * s}
        strokeLinejoin="round"
      />
      <path d={`M${at(0, -21)} L${at(13, -23)}`} stroke={AQUA} strokeWidth={2.4 * s} strokeLinecap="round" />
      <path
        d={`M${at(15, -22)} L${at(19, -24)} M${at(17.6, -19)} L${at(21.6, -21)} M${at(20.4, -16.4)} L${at(24.4, -18.4)}`}
        stroke={WHITE}
        strokeWidth={1.3 * s}
        strokeLinecap="round"
      />
      <circle cx={x + 6 * s} cy={y - 14 * s} r={3.4 * s} fill={WHITE} stroke={edge} strokeWidth={0.8 * s} />
      <path
        d={`M${at(-1, -4.4)} L${at(41, -4.4)} C${at(42.4, -4.4)} ${at(42.4, 0)} ${at(41, 0)} L${at(-1, 0)} C${at(-2.4, 0)} ${at(-2.4, -4.4)} ${at(-1, -4.4)} Z`}
        fill={WHITE}
        stroke={edge}
        strokeWidth={1.1 * s}
        strokeLinejoin="round"
      />
    </g>
  );
};

// An orange slice about (x, y), `s` 1 about 24 across, turned `deg`: a half round of peel, pith, and three segments.
const orangeSlice = (x: number, y: number, s: number, deg: number) => (
  <g transform={`rotate(${deg} ${x} ${y})`}>
    <path
      d={`M${r(x - 12 * s)} ${y} A${12 * s} ${12 * s} 0 0 0 ${r(x + 12 * s)} ${y} Z`}
      fill={ORANGE}
      stroke={ORANGE_DEEP}
      strokeWidth={1.1 * s}
      strokeLinejoin="round"
    />
    <path d={`M${r(x - 9.6 * s)} ${y} A${9.6 * s} ${9.6 * s} 0 0 0 ${r(x + 9.6 * s)} ${y} Z`} fill={PITH} />
    <path d={`M${r(x - 8.2 * s)} ${y} A${8.2 * s} ${8.2 * s} 0 0 0 ${r(x + 8.2 * s)} ${y} Z`} fill={ORANGE} />
    <path
      d={`M${x} ${r(y + 0.6 * s)} L${x} ${r(y + 7.6 * s)} M${x} ${r(y + 0.6 * s)} L${r(x - 5.6 * s)} ${r(y + 5 * s)} M${x} ${r(y + 0.6 * s)} L${r(x + 5.6 * s)} ${r(y + 5 * s)}`}
      stroke={PITH}
      strokeWidth={0.9 * s}
      strokeLinecap="round"
    />
  </g>
);

// ---- The kangaroo: the crosser ----

// The crosser's box; its feet are on the ground at y 98.
export const KANGAROO_BOX = "0 0 100 100";
const GROUND = 98;

// Where a part of the kangaroo is drawn: its own units (the crosser's), placed at `s` and moved by (`ox`, `oy`).
type Place = { s: number; x: (n: number) => number; y: (n: number) => number; at: (x: number, y: number) => string };
const placed = (s: number, ox: number, oy: number): Place => {
  const x = (n: number) => r(ox + n * s);
  const y = (n: number) => r(oy + n * s);
  return { s, x, y, at: (px, py) => `${x(px)} ${y(py)}` };
};
const AS_DRAWN = placed(1, 0, 0);

// The kangaroo's hop: it runs 48 in one hop. Its feet are down for the first half, and push back along the ground
// (`legStep` in src/drawing.tsx, with both legs together); a leg's top is in its haunch at y 80. In the second half it is
// in the air: its body rises `RISE` at the top, and its feet tuck up `lift` more. A hop this long is about 2.9 hops a
// second on a computer's screen and 1.5 on a narrow phone's.
const GAIT: Gait = { step: 48, lift: 4, top: 80, foot: GROUND };
const RISE = 10;
// The dunk. The leaper rises this far, the ball held up in both paws, its middle at `LEAP_BALL`.
const LEAP = 16;
const LEAP_BALL: [number, number] = [72, 25];
// It leaves the ground as a hop's feet-down half ends, and is in the air for `DUNK` hops' run: long enough to see at every
// width, as the kangaroo crosses a wide screen faster. Its parts, as shares of its time in the air: it rises to the top
// by `TOP`, and hangs there; from `SWING` both arms swing the ball down about the shoulder, `SWING_TO` degrees, and let go
// at `LET_GO`; the ball shoots down to the floor by `FLOOR`, stays there a moment, and from `BOUNCE` it bounces back up
// to the paw as the kangaroo lands. Speed lines follow the ball down, and lines burst out on the floor where it hits,
// until `THUD`.
const DUNK = 2.5;
const [TOP, SWING, LET_GO, FLOOR, BOUNCE, THUD] = [0.3, 0.55, 0.65, 0.75, 0.8, 0.88];
const SWING_TO = 110;
const SHOULDER: [number, number] = [66, 48];
// The ball: its middle at (77, 91) on the floor, radius 7, so its top is at 84; the paw's foot is at 60 with the kangaroo
// down. While its feet are down, the ball goes down to the floor and back up, its height over the floor from `GAP` to 0
// to `GAP`; in the air, it rides up and down under the paw.
const BALL_AT: [number, number] = [77, 91];
const BALL_R = 7;
const PAW_FOOT = 60;
const GAP = GROUND - 2 * BALL_R - PAW_FOOT;
// How far the tail swings either way, in degrees, about its root.
const TAIL_SWING = 5;
const TAIL_ROOT: [number, number] = [33, 82];

// Where the kangaroo is, at `at` of its hop, from 0 to 1: how far its body is up, and how far the ball is up.
const bodyUp = (at: number) => (at < 0.5 ? 0 : Math.sin(Math.PI * (2 * at - 1)));
const ballUp = (at: number) => (at < 0.5 ? GAP * Math.abs(Math.cos(2 * Math.PI * at)) : GAP + RISE * bodyUp(at));

// A point of the leaper turned `deg` about its shoulder.
const swung = (deg: number, [x, y]: [number, number]) => {
  const [cos, sin] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  const [dx, dy] = [x - SHOULDER[0], y - SHOULDER[1]];
  return [SHOULDER[0] + dx * cos - dy * sin, SHOULDER[1] + dx * sin + dy * cos];
};
// Where the ball is let go, from its place on the floor: forward, and up.
const THROW = (([x, y]) => [x - BALL_AT[0], BALL_AT[1] - (y - LEAP)])(swung(SWING_TO, LEAP_BALL));

// The dunk at `u` of its time in the air, from 0 to 1: how far up the leaper is (1: `LEAP`), how far its arms have swung,
// whether its paws still hold the ball, and the ball's place once let go, forward of and up off its place on the floor.
// It lands at 1, as the ball comes back up to the paw.
const dunkAt = (u: number) => {
  const up = u < TOP ? Math.sin((Math.PI / 2) * (u / TOP)) : u < LET_GO ? 1 : Math.cos((Math.PI / 2) * ((u - LET_GO) / (1 - LET_GO)));
  const swing = SWING_TO * Math.min(Math.max((u - SWING) / (LET_GO - SWING), 0), 1) ** 2;
  const falling = (u - LET_GO) / (FLOOR - LET_GO);
  const ball =
    u < FLOOR
      ? [THROW[0] * (1 - falling), THROW[1] * (1 - falling ** 2)]
      : [0, GAP * Math.sin((Math.PI / 2) * Math.max((u - BOUNCE) / (1 - BOUNCE), 0))];
  return { up, swing, held: u < LET_GO, ball, lines: u >= LET_GO && u < FLOOR, thud: u >= FLOOR && u < THUD };
};

// The kangaroo hops as far as it has run, so a foot that is down stays where it is on the ground. Each frame of a
// crossing its parts are set by where the drawing is on the screen, read from its box (`EachFrame` in src/drawing.tsx).
// The dunk is the time in the air whose middle is nearest the middle of the screen. In the opening flight, the leaper
// rises as it comes in toward the middle of the screen and comes down as it goes out.
const bound = (group: SVGGElement) => {
  const drawing = group.ownerSVGElement as SVGSVGElement;
  const all = (name: string) => [...group.querySelectorAll<SVGGElement>(name)];
  const [hoppers, legs, tails, dribble, leap, arms, leapBall, lines, thud] = [
    all(".gdh-hop"),
    all(".gdh-step"),
    all(".gdh-tail"),
    all(".gdh-dribble"),
    all(".gdh-leap"),
    all(".gdh-leap-arm"),
    all(".gdh-leap-ball"),
    all(".gdh-slam-lines"),
    all(".gdh-thud"),
  ];
  const seen = (parts: SVGGElement[], shows: boolean) => {
    for (const one of parts) one.style.opacity = shows ? "1" : "0";
  };
  const flight = Boolean(drawing.closest(".flight-mascot"));
  return () => {
    const { left, width, height } = drawing.getBoundingClientRect();
    if (!height) return;
    if (flight) {
      const across = Math.min(Math.max((left + width / 2) / innerWidth, 0), 1);
      for (const one of leap) one.setAttribute("transform", `translate(0 ${r(-LEAP * Math.sin(Math.PI * across))})`);
      return;
    }
    const view = drawing.viewBox.baseVal;
    const scale = Math.min(width / view.width, height / view.height);
    const run = left / scale / GAIT.step;
    const at = ((run % 1) + 1) % 1;
    const from = Math.round((innerWidth - width) / 2 / scale / GAIT.step - DUNK / 2 - 0.5) + 0.5;
    const u = (run - from) / DUNK;
    const dunk = u >= 0 && u < 1 ? dunkAt(u) : null;
    seen(hoppers, !dunk);
    seen(leap, Boolean(dunk));
    seen(leapBall, Boolean(dunk?.held));
    seen(dribble, !dunk?.held);
    seen(lines, Boolean(dunk?.lines));
    seen(thud, Boolean(dunk?.thud));
    for (const one of leap) one.setAttribute("transform", `translate(0 ${r(-LEAP * (dunk?.up ?? 0))})`);
    for (const one of [...arms, ...leapBall]) one.setAttribute("transform", `rotate(${r(dunk?.swing ?? 0)} ${SHOULDER[0]} ${SHOULDER[1]})`);
    for (const one of hoppers) one.setAttribute("transform", `translate(0 ${r(-RISE * bodyUp(at))})`);
    for (const leg of legs) leg.setAttribute("transform", legStep(at, GAIT));
    const swing = TAIL_SWING * Math.cos(2 * Math.PI * at);
    for (const tail of tails) tail.setAttribute("transform", `rotate(${swing.toFixed(2)} ${TAIL_ROOT[0]} ${TAIL_ROOT[1]})`);
    const [forward, up] = dunk?.ball ?? [0, ballUp(at)];
    for (const ball of dribble) ball.setAttribute("transform", `translate(${r(forward)} ${r(-up)})`);
  };
};

// The tail: thick at its root in the haunch, and tapering back to its tip, clear of the ground.
const tail = (p: Place, fur: string, className?: string) => (
  <g className={className}>
    <path
      d={`M${p.at(36, 77)} C${p.at(24, 78)} ${p.at(12, 83)} ${p.at(4.6, 89.4)} C${p.at(3.4, 90.6)} ${p.at(4.4, 92.4)} ${p.at(6.4, 91.8)} C${p.at(15, 89.6)} ${p.at(25, 87.6)} ${p.at(36, 86.4)} Z`}
      fill={fur}
      stroke={ROO_DEEP}
      strokeWidth={1.1 * p.s}
      strokeLinejoin="round"
    />
    <path d={`M${p.at(...TAIL_ROOT)} L${p.at(36, 82)}`} stroke={fur} strokeWidth={4 * p.s} strokeLinecap="round" />
  </g>
);

// A hind leg at mid-stance, straight under its haunch: its top hidden in the haunch, the shin down and back to its heel,
// and its long foot flat on the ground. `step`: it steps (none in a still picture).
const hindLeg = (p: Place, dx: number, fur: string, step: boolean) => (
  <g className={step ? "gdh-step" : undefined}>
    {limb(`M${p.at(43 + dx, 81)} L${p.at(37 + dx, 93)}`, 6.4 * p.s, fur, ROO_DEEP)}
    <path
      className="gdh-foot"
      d={`M${p.at(33 + dx, 95)} C${p.at(33 + dx, 92)} ${p.at(38 + dx, 91.4)} ${p.at(42 + dx, 92.4)} L${p.at(55 + dx, 95.2)} C${p.at(58 + dx, 95.8)} ${p.at(58.6 + dx, 98)} ${p.at(56 + dx, 98)} L${p.at(35 + dx, 98)} C${p.at(33.4 + dx, 98)} ${p.at(32.6 + dx, 96.6)} ${p.at(33 + dx, 95)} Z`}
      fill={fur}
      stroke={ROO_DEEP}
      strokeWidth={1.1 * p.s}
      strokeLinejoin="round"
    />
  </g>
);

// The head, facing right, about (cx, cy), turned `deg`: two tall ears, a long snout and its nose, an eye, and an aqua
// sweatband round the brow.
const head = (p: Place, cx: number, cy: number, deg = 0) => (
  <g transform={deg ? `rotate(${deg} ${p.x(cx)} ${p.y(cy)})` : undefined}>
    <path
      d={`M${p.at(cx - 7, cy - 5)} C${p.at(cx - 13, cy - 13)} ${p.at(cx - 14, cy - 20)} ${p.at(cx - 12, cy - 23)} C${p.at(cx - 8, cy - 20)} ${p.at(cx - 3, cy - 13)} ${p.at(cx - 2, cy - 6)} Z`}
      fill={ROO_FAR}
      stroke={ROO_DEEP}
      strokeWidth={p.s}
      strokeLinejoin="round"
    />
    <path
      className="gdh-roo-head"
      d={`M${p.at(cx - 8, cy + 2)} C${p.at(cx - 9, cy - 6)} ${p.at(cx - 2, cy - 9)} ${p.at(cx + 4, cy - 7)} C${p.at(cx + 9, cy - 6)} ${p.at(cx + 15, cy - 1)} ${p.at(cx + 17, cy + 2)} C${p.at(cx + 18, cy + 5)} ${p.at(cx + 15, cy + 7)} ${p.at(cx + 11, cy + 7)} C${p.at(cx + 6, cy + 7.4)} ${p.at(cx + 2, cy + 8)} ${p.at(cx - 2, cy + 7.6)} C${p.at(cx - 6, cy + 7)} ${p.at(cx - 8, cy + 5)} ${p.at(cx - 8, cy + 2)} Z`}
      fill={ROO}
      stroke={ROO_DEEP}
      strokeWidth={1.2 * p.s}
      strokeLinejoin="round"
    />
    <path
      d={`M${p.at(cx - 3, cy - 6)} C${p.at(cx - 7, cy - 14)} ${p.at(cx - 7, cy - 21)} ${p.at(cx - 4, cy - 24)} C${p.at(cx, cy - 20)} ${p.at(cx + 3, cy - 13)} ${p.at(cx + 2.4, cy - 6.4)} Z`}
      fill={ROO}
      stroke={ROO_DEEP}
      strokeWidth={p.s}
      strokeLinejoin="round"
    />
    <path
      d={`M${p.at(cx - 3, cy - 8)} C${p.at(cx - 5, cy - 14)} ${p.at(cx - 4.6, cy - 18)} ${p.at(cx - 3.6, cy - 20)}`}
      stroke={PINK}
      strokeWidth={1.6 * p.s}
      fill="none"
      strokeLinecap="round"
    />
    <path
      d={`M${p.at(cx - 8.4, cy - 1.6)} C${p.at(cx - 4, cy - 7)} ${p.at(cx + 4, cy - 7.6)} ${p.at(cx + 8, cy - 5)} L${p.at(cx + 9, cy - 1.6)} C${p.at(cx + 4, cy - 4)} ${p.at(cx - 3, cy - 3.4)} ${p.at(cx - 7.6, cy + 1.6)} Z`}
      fill={AQUA}
      stroke={AQUA_DEEP}
      strokeWidth={0.9 * p.s}
      strokeLinejoin="round"
    />
    {eye(p.x(cx + 4.6), p.y(cy + 0.6), 1.8 * p.s)}
    <ellipse cx={p.x(cx + 16.4)} cy={p.y(cy + 2)} rx={1.8 * p.s} ry={1.4 * p.s} fill={INK} />
    <path
      d={`M${p.at(cx + 10, cy + 5.4)} Q${p.at(cx + 12.6, cy + 6.8)} ${p.at(cx + 15, cy + 5.4)}`}
      stroke={ROO_DEEP}
      strokeWidth={0.8 * p.s}
      fill="none"
      strokeLinecap="round"
    />
  </g>
);

// A joey's head peeking out of the pouch at (cx, cy), and the pouch's front, over its chin.
const joey = (p: Place, cx: number, cy: number) => (
  <>
    <g className="gdh-joey">
      <path
        d={`M${p.at(cx - 2, cy - 2)} L${p.at(cx - 3.6, cy - 7)} L${p.at(cx, cy - 3)} Z`}
        fill={ROO}
        stroke={ROO_DEEP}
        strokeWidth={0.7 * p.s}
        strokeLinejoin="round"
      />
      <circle className="gdh-joey-head" cx={p.x(cx)} cy={p.y(cy)} r={3.6 * p.s} fill={ROO} stroke={ROO_DEEP} strokeWidth={0.8 * p.s} />
      <path
        d={`M${p.at(cx + 1, cy - 2.6)} L${p.at(cx + 1.4, cy - 7.6)} L${p.at(cx + 3, cy - 2.4)} Z`}
        fill={ROO}
        stroke={ROO_DEEP}
        strokeWidth={0.7 * p.s}
        strokeLinejoin="round"
      />
      <circle cx={p.x(cx + 1.6)} cy={p.y(cy - 0.6)} r={0.9 * p.s} fill={INK} />
      <ellipse cx={p.x(cx + 3.6)} cy={p.y(cy + 0.6)} rx={0.9 * p.s} ry={0.7 * p.s} fill={INK} />
    </g>
    <path
      className="gdh-pouch"
      d={`M${p.at(cx - 8, cy + 1.4)} Q${p.at(cx, cy + 4.6)} ${p.at(cx + 6, cy)} L${p.at(cx + 4, cy + 10)} Q${p.at(cx - 2, cy + 13)} ${p.at(cx - 8, cy + 9)} Z`}
      fill={ROO_LIGHT}
      stroke={ROO_DEEP}
      strokeWidth={0.9 * p.s}
      strokeLinejoin="round"
    />
  </>
);

// The kangaroo on its feet: leaning forward a little, its haunch low, its tail out behind, a joey in its pouch; the far
// leg and arm behind its body. The near arm, which dribbles, is drawn on its own (`dribbler`), so the ball can go
// between them.
const hopper = (p: Place, moving: boolean) => (
  <>
    {tail(p, ROO, moving ? "gdh-tail" : undefined)}
    {hindLeg(p, -6, ROO_FAR, moving)}
    {limb(`M${p.at(60, 52)} L${p.at(65, 59)} L${p.at(70, 58)}`, 4 * p.s, ROO_FAR, ROO_DEEP)}
    <circle cx={p.x(70.6)} cy={p.y(57.6)} r={2.2 * p.s} fill={ROO_FAR} stroke={ROO_DEEP} strokeWidth={0.8 * p.s} />
    <path
      className="gdh-body"
      d={`M${p.at(29, 84)} C${p.at(24, 72)} ${p.at(34, 56)} ${p.at(50, 50)} C${p.at(56, 47)} ${p.at(60, 41)} ${p.at(66, 40)} L${p.at(72, 45)} C${p.at(70, 53)} ${p.at(68, 63)} ${p.at(63, 73)} C${p.at(60, 81)} ${p.at(56, 88)} ${p.at(48, 89)} C${p.at(40, 90)} ${p.at(32, 89)} ${p.at(29, 84)} Z`}
      fill={ROO}
      stroke={ROO_DEEP}
      strokeWidth={1.2 * p.s}
      strokeLinejoin="round"
    />
    <path
      d={`M${p.at(66, 48)} C${p.at(68, 57)} ${p.at(66, 70)} ${p.at(60, 80)} C${p.at(56, 86)} ${p.at(52, 87)} ${p.at(50, 86)} C${p.at(56, 78)} ${p.at(61, 64)} ${p.at(66, 48)} Z`}
      fill={ROO_LIGHT}
    />
    {joey(p, 59, 70)}
    {hindLeg(p, 0, ROO, moving)}
    {head(p, 70, 36)}
  </>
);

// The near arm, from its shoulder in the body down and forward to its paw, which dribbles; an aqua wristband.
const dribbler = (p: Place) => (
  <>
    {limb(`M${p.at(64, 52)} L${p.at(70, 56)} L${p.at(75, 56.4)}`, 4.4 * p.s, ROO, ROO_DEEP)}
    <path d={`M${p.at(71.6, 53.6)} L${p.at(71.6, 58.8)}`} stroke={AQUA} strokeWidth={2.4 * p.s} strokeLinecap="round" />
    <circle
      className="gdh-paw"
      cx={p.x(BALL_AT[0])}
      cy={p.y(PAW_FOOT - 2.6)}
      r={2.6 * p.s}
      fill={ROO}
      stroke={ROO_DEEP}
      strokeWidth={0.8 * p.s}
    />
  </>
);

// The leaper: up for the dunk, its body stretched up and forward, the ball held high in both paws, its legs and long
// feet trailing down behind, its toes at the ground at y 98, and its tail straight out behind. `arm` and `farArm` name
// the groups of its near arm, and of its far arm and paw, which the dunk swings down.
const leaper = (p: Place, arm?: string, tailClass?: string, farArm?: string) => (
  <>
    <g className={tailClass}>
      <path
        d={`M${p.at(36, 74)} C${p.at(26, 77)} ${p.at(14, 82)} ${p.at(6, 87)} C${p.at(4.6, 88)} ${p.at(5.4, 90)} ${p.at(7.4, 89.6)} C${p.at(16, 87.4)} ${p.at(26, 84.6)} ${p.at(37, 83)} Z`}
        fill={ROO}
        stroke={ROO_DEEP}
        strokeWidth={1.1 * p.s}
        strokeLinejoin="round"
      />
    </g>
    {limb(`M${p.at(38, 80)} L${p.at(32, 88)}`, 6 * p.s, ROO_FAR, ROO_DEEP)}
    <path
      d={`M${p.at(30, 86)} C${p.at(32, 84.4)} ${p.at(35, 85)} ${p.at(35.4, 87.4)} L${p.at(31.4, 96.6)} C${p.at(30.6, 98.4)} ${p.at(28, 98.4)} ${p.at(27.8, 96.6)} L${p.at(29, 88.6)} C${p.at(29.2, 87.6)} ${p.at(29.4, 86.6)} ${p.at(30, 86)} Z`}
      fill={ROO_FAR}
      stroke={ROO_DEEP}
      strokeWidth={1.1 * p.s}
      strokeLinejoin="round"
    />
    <g className={farArm}>{limb(`M${p.at(64, 46)} L${p.at(64, 36)} L${p.at(66.4, 29)}`, 4 * p.s, ROO_FAR, ROO_DEEP)}</g>
    <path
      className="gdh-leap-body"
      d={`M${p.at(31, 80)} C${p.at(29, 68)} ${p.at(40, 58)} ${p.at(52, 52)} C${p.at(56, 49)} ${p.at(58, 44)} ${p.at(61, 40)} L${p.at(70, 44)} C${p.at(67, 52)} ${p.at(64, 61)} ${p.at(60, 69)} C${p.at(56, 79)} ${p.at(50, 85)} ${p.at(42, 85.6)} C${p.at(36, 86)} ${p.at(32, 84)} ${p.at(31, 80)} Z`}
      fill={ROO}
      stroke={ROO_DEEP}
      strokeWidth={1.2 * p.s}
      strokeLinejoin="round"
    />
    <path
      d={`M${p.at(66, 48)} C${p.at(66, 58)} ${p.at(62, 70)} ${p.at(55, 79)} C${p.at(52, 82)} ${p.at(49, 83)} ${p.at(47, 82)} C${p.at(55, 72)} ${p.at(61, 60)} ${p.at(66, 48)} Z`}
      fill={ROO_LIGHT}
    />
    {joey(p, 57, 66)}
    {limb(`M${p.at(44, 80)} L${p.at(38, 88)}`, 6.4 * p.s, ROO, ROO_DEEP)}
    <path
      className="gdh-leap-foot"
      d={`M${p.at(36, 86)} C${p.at(38, 84.4)} ${p.at(41, 85)} ${p.at(41.4, 87.4)} L${p.at(37.4, 96.6)} C${p.at(36.6, 98.4)} ${p.at(34, 98.4)} ${p.at(33.8, 96.6)} L${p.at(35, 88.6)} C${p.at(35.2, 87.6)} ${p.at(35.4, 86.6)} ${p.at(36, 86)} Z`}
      fill={ROO}
      stroke={ROO_DEEP}
      strokeWidth={1.1 * p.s}
      strokeLinejoin="round"
    />
    {head(p, 62, 38, -24)}
    {basketball(p.x(LEAP_BALL[0]), p.y(LEAP_BALL[1]), BALL_R * p.s, 18, 1.1 * p.s, "gdh-leap-ball")}
    <g className={farArm}>
      <circle
        className="gdh-leap-paw"
        cx={p.x(66.6)}
        cy={p.y(28.6)}
        r={2.4 * p.s}
        fill={ROO_FAR}
        stroke={ROO_DEEP}
        strokeWidth={0.8 * p.s}
      />
    </g>
    <g className={arm}>
      {limb(`M${p.at(66, 48)} L${p.at(72, 40)} L${p.at(76.6, 31.6)}`, 4.4 * p.s, ROO, ROO_DEEP)}
      <path d={`M${p.at(72.6, 39)} L${p.at(76.4, 41.6)}`} stroke={AQUA} strokeWidth={2.4 * p.s} strokeLinecap="round" />
      <circle className="gdh-leap-paw" cx={p.x(77.4)} cy={p.y(29.6)} r={2.6 * p.s} fill={ROO} stroke={ROO_DEEP} strokeWidth={0.8 * p.s} />
    </g>
  </>
);

// Lines `width` wide, white with a dark edge, so they show on a light page and on a dark one.
const outlined = (d: string, width: number) => (
  <>
    <path d={d} stroke={ROO_DEEP} strokeWidth={width + 1.4} fill="none" strokeLinecap="round" />
    <path d={d} stroke={WHITE} strokeWidth={width} fill="none" strokeLinecap="round" />
  </>
);
// The dunk's speed lines, over the ball as it shoots down; and the burst on the floor where it hits.
const SLAM_LINES = "M71.6 80.4 V71 M77 79.6 V66 M82.4 80.4 V71";
const THUD_LINES = "M67.6 96.6 L62.4 94.2 M69.4 91.6 L65.4 87.6 M86.4 96.6 L91.6 94.2 M84.6 91.6 L88.6 87.6";

export const kangaroo = (
  <>
    {moves}
    <EachFrame frame={bound}>
      <g className="gdh-hop">{hopper(AS_DRAWN, true)}</g>
      <g className="gdh-dribble">
        {basketball(BALL_AT[0], BALL_AT[1], BALL_R, 18, 1.1, "gdh-ball")}
        <g className="gdh-slam-lines">{outlined(SLAM_LINES, 1.2)}</g>
      </g>
      <g className="gdh-thud">{outlined(THUD_LINES, 1.2)}</g>
      <g className="gdh-hop">{dribbler(AS_DRAWN)}</g>
      <g className="gdh-leap">{leaper(AS_DRAWN, "gdh-leap-arm", undefined, "gdh-leap-arm")}</g>
    </EachFrame>
  </>
);

// ---- The hoop: the corner ----

// The ball's start, low on the left; the moves carry it up, over, and down through the rim at x 48.
const SHOT_FROM: [number, number] = [10, 43];

export const hoop = (
  <>
    {moves}
    {/* The stand: a post on the right, its foot on the floor, and an arm out to the backboard. */}
    <rect x="0.6" y="58" width="62.8" height="5.4" rx="1.4" fill={WOOD} stroke={WOOD_DEEP} strokeWidth="1" />
    <path d="M6 60.6 H22 M30 60.6 H44 M52 60.6 H60" stroke={WOOD_LIGHT} strokeWidth="0.9" strokeLinecap="round" />
    <path d="M58 26 V57" stroke={STEEL_DEEP} strokeWidth="4" strokeLinecap="round" />
    <path d="M58 26 V57" stroke={STEEL} strokeWidth="2.2" strokeLinecap="round" />
    <rect x="52" y="55" width="11" height="4" rx="1.2" fill={STEEL} stroke={STEEL_DEEP} strokeWidth="0.9" />
    {/* The backboard, its square over the rim. */}
    <rect className="gdh-board" x="32" y="2" width="30" height="24" rx="1.6" fill={BOARD} stroke={BOARD_DEEP} strokeWidth="1.2" />
    <rect x="41" y="11" width="14" height="11" fill="none" stroke={BERRY} strokeWidth="1.4" />
    {/* The back of the rim, behind the ball. */}
    <path d="M38.6 28 A9.4 2.6 0 0 1 57.4 28" stroke={RIM_DEEP} strokeWidth="1.8" fill="none" />
    {/* The ball that is shot: it arcs in from the left, drops through the rim, and bounces on the floor. */}
    <g className="gdh-shot">
      <g className="gdh-shot-x">
        <g className="gdh-shot-y">{basketball(SHOT_FROM[0], SHOT_FROM[1], 5.6, 20, 1, "gdh-shot-ball")}</g>
      </g>
    </g>
    {/* The net, in front of the ball, and the front of the rim. */}
    <g className="gdh-net">
      <path
        d="M38.6 28 L42 40 M42.6 28.6 L45 40 M46.8 28.8 L48 40 M51 28.8 L51 40 M54 28.6 L52.4 40 M57.4 28 L54 40 M39.6 32 L56.4 32 M40.8 36 L55.2 36 M42 40 L54 40"
        stroke={NET_DEEP}
        strokeWidth="1.6"
        fill="none"
        strokeLinecap="round"
      />
      <path
        className="gdh-net-line"
        d="M38.6 28 L42 40 M42.6 28.6 L45 40 M46.8 28.8 L48 40 M51 28.8 L51 40 M54 28.6 L52.4 40 M57.4 28 L54 40 M39.6 32 L56.4 32 M40.8 36 L55.2 36 M42 40 L54 40"
        stroke={NET}
        strokeWidth="0.8"
        fill="none"
        strokeLinecap="round"
      />
    </g>
    <path className="gdh-rim-front" d="M38.6 28 A9.4 2.6 0 0 0 57.4 28" stroke={RIM} strokeWidth="2.2" fill="none" strokeLinecap="round" />
    <path
      d="M38.6 28 A9.4 2.6 0 0 0 57.4 28"
      stroke={RIM_DEEP}
      strokeWidth="0.6"
      fill="none"
      strokeLinecap="round"
      transform="translate(0 1.2)"
    />
    {/* Swish: lines beside the net as the ball goes through. */}
    <path
      className="gdh-lines"
      d="M33 32 L28 30 M33.6 36 L28.4 37 M62 32 L59.4 33"
      stroke={AQUA_DEEP}
      strokeWidth="1.4"
      strokeLinecap="round"
    />
  </>
);

// ---- The giraffe with a ball on its head, beside "Thank you" ----

// Where the ball rests on the giraffe's head, between its two horns: the point it wobbles about.
const BALL_REST: [number, number] = [44, 15.6];

const giraffe = (
  <>
    {/* Its tail, from its rump, with a dark tuft. */}
    <g className="gdh-swish">
      <path d="M11.4 47.6 C6 48 4.4 52 4.6 56" stroke={GIRAFFE_DEEP} strokeWidth="1.4" fill="none" strokeLinecap="round" />
      <path d="M4.6 54 C3 56 3.4 59 4.8 60 C6.4 59 6.8 56 5.4 54 Z" fill={GIRAFFE_DEEP} />
    </g>
    {/* Its legs: the far two behind its body, darker; the near two in front. */}
    {limb("M17 54 L16.4 61.2", 3.6, SPOT, GIRAFFE_DEEP)}
    {limb("M32 54 L33 61.2", 3.6, SPOT, GIRAFFE_DEEP)}
    <path
      className="gdh-giraffe-body"
      d="M10 47 C10 41 16 38.6 24 38.6 C30 38.6 34 39 37 42 C40 45 39 52 35 54.6 C30 57.6 16 57.6 12 55 C10 53.4 10 50 10 47 Z"
      fill={GIRAFFE}
      stroke={GIRAFFE_DEEP}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    {[
      [17, 45, 3.2],
      [25, 43.4, 3],
      [31, 48, 2.8],
      [20.4, 51.4, 2.6],
      [13.4, 50.4, 1.8],
    ].map(([x, y, rad]) => (
      <circle key={`b${x}`} cx={x} cy={y} r={rad} fill={SPOT} />
    ))}
    {limb("M14 54 L13.6 61.2", 3.8, GIRAFFE, GIRAFFE_DEEP)}
    {limb("M29 55 L29.6 61.2", 3.8, GIRAFFE, GIRAFFE_DEEP)}
    {/* Its long neck, up from its shoulders to its head, with a dark mane down its back. */}
    <path
      className="gdh-giraffe-neck"
      d="M30 42 C32 34 36 26 40 21 L47 22 C44 28 41 36 38 46 Z"
      fill={GIRAFFE}
      stroke={GIRAFFE_DEEP}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path
      d="M30.6 41 C32.6 33.6 36.4 26.4 40.2 21.6"
      stroke={GIRAFFE_DEEP}
      strokeWidth="1.8"
      fill="none"
      strokeLinecap="round"
      strokeDasharray="1.2 1"
    />
    {[
      [37.4, 37, 2.2],
      [40, 30, 2],
      [42.6, 24.6, 1.5],
    ].map(([x, y, rad]) => (
      <circle key={`n${x}`} cx={x} cy={y} r={rad} fill={SPOT} />
    ))}
    {/* Its head, facing right; two horns with round dark tips; a far ear and a near one that flicks. */}
    <path d="M38.4 19.6 L34 17.4 L37.4 22 Z" fill={GIRAFFE} stroke={GIRAFFE_DEEP} strokeWidth="0.9" strokeLinejoin="round" />
    <path d="M41.4 20 L41 16.6 M46.6 20 L47 16.6" stroke={GIRAFFE_DEEP} strokeWidth="2.6" strokeLinecap="round" />
    <path d="M41.4 20 L41 16.6 M46.6 20 L47 16.6" stroke={GIRAFFE} strokeWidth="1.4" strokeLinecap="round" />
    <circle className="gdh-horn" cx="41" cy="16.4" r="1.5" fill={HORN} />
    <circle className="gdh-horn" cx="47" cy="16.4" r="1.5" fill={HORN} />
    <path
      className="gdh-giraffe-head"
      d="M38.6 22 C38.6 18.8 41.6 18 45 18.4 C49 18.8 54 21 56.4 24 C58 26.4 56.6 29.4 53.4 29.4 C49.4 29.4 44 28.6 41.2 27 C39.4 26 38.6 24 38.6 22 Z"
      fill={GIRAFFE}
      stroke={GIRAFFE_DEEP}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path
      d="M51 26 C52.4 24.6 55 24.6 56.4 25.4 C57 27.6 55.4 29.4 53.2 29.2 C51.8 29 50.6 27.6 51 26 Z"
      fill={GIRAFFE_DEEP}
      opacity="0.35"
    />
    <circle cx="54.4" cy="25.4" r="0.8" fill={INK} />
    <g className="gdh-blink">
      <circle cx="46" cy="22.6" r="1.5" fill={INK} />
      <circle cx="46.5" cy="22.1" r="0.55" fill={WHITE} />
    </g>
    <path d="M48 28 Q50.4 28.8 52.6 28" stroke={GIRAFFE_DEEP} strokeWidth="0.7" fill="none" strokeLinecap="round" />
    <g className="gdh-flick">
      <path d="M40 21.6 L35 21 L39.6 23.6 Z" fill={GIRAFFE} stroke={GIRAFFE_DEEP} strokeWidth="0.9" strokeLinejoin="round" />
    </g>
    {/* An aqua sweatband round its neck. */}
    <path d="M39 27.4 L46.4 28.4 L45.4 31.4 L38 30.4 Z" fill={AQUA} stroke={AQUA_DEEP} strokeWidth="0.8" strokeLinejoin="round" />
    {/* The ball, resting on its horns, and wobbling about where it rests. */}
    <g className="gdh-wobble">{basketball(BALL_REST[0], BALL_REST[1] - 7.4, 7.4, 16, 1.1, "gdh-held-ball")}</g>
  </>
);

export const giraffeThanks = (
  <>
    {moves}
    {giraffe}
  </>
);

// After a reply: the giraffe, smaller, over a court-side banner that says what the reply means. A dashed aqua line runs
// round the banner, inside its edge.
const banner = (top: string, topLength: number, bottom: string, bottomLength: number) => (
  <>
    {moves}
    <g transform="translate(9 0.8) scale(0.72)">{giraffe}</g>
    <path
      className="gdh-banner"
      d="M3 37 H61 L58.4 49.6 L61 62 H3 L5.6 49.6 Z"
      fill={BERRY_DEEP}
      stroke={BERRY_DEEP}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path
      className="gdh-banner-edge"
      d="M7.4 39.6 H56.6 L54.4 49.6 L56.6 59.4 H7.4 L9.6 49.6 Z"
      fill="none"
      stroke={AQUA}
      strokeWidth="0.9"
      strokeDasharray="2 1.4"
      strokeLinejoin="round"
    />
    {words(top, 32, 48.4, 7.2, topLength, WHITE)}
    {words(bottom, 32, 56.8, 7.2, bottomLength, AQUA_LIGHT)}
  </>
);
export const seeYouAtTipOff = banner("SEE YOU AT", 40, "TIP-OFF!", 36);
export const nextGame = banner("NEXT GAME,", 40, "FOR SURE!", 38);

// ---- The link's picture and the email's: the dunk ----

// The leaper a little over half size, up at the hoop on the right, over a strip of court. Its moving parts are drawn in
// the picture's own units, and the group that holds them is placed by no transform of its own, so each turns about a
// point given in them (index.tsx): the whole kangaroo about its toes, the arm on its shoulder, the tail on its root, and
// the net on its rim.
const PICTURE = placed(0.5, 10, 4.5);
export const theDunk = (
  <>
    <rect x="0" y="56" width="64" height="8" fill={WOOD} stroke={WOOD_DEEP} strokeWidth="0.8" />
    <path d="M4 60 H20 M28 60 H44 M52 60 H62" stroke={WOOD_LIGHT} strokeWidth="0.8" strokeLinecap="round" />
    <path d="M60 22 V56" stroke={STEEL_DEEP} strokeWidth="3" strokeLinecap="round" />
    <path d="M60 22 V56" stroke={STEEL} strokeWidth="1.6" strokeLinecap="round" />
    <rect x="44" y="4" width="18" height="18" rx="1.2" fill={BOARD} stroke={BOARD_DEEP} strokeWidth="1" />
    <rect x="49" y="10" width="9" height="8" fill="none" stroke={BERRY} strokeWidth="1.1" />
    <path d="M42 23 A6.4 1.8 0 0 1 54.8 23" stroke={RIM_DEEP} strokeWidth="1.4" fill="none" />
    <g className="gdh-pic-roo">{leaper(PICTURE, "gdh-pic-arm", "gdh-pic-tail")}</g>
    <g className="gdh-pic-net">
      <path
        d="M42 23 L44.4 32 L52.4 32 L54.8 23 M45 23.6 L46.6 32 M48.4 23.8 L48.4 32 M51.8 23.6 L50.2 32 M42.8 26 L54 26 M43.6 29 L53.2 29"
        stroke={NET_DEEP}
        strokeWidth="1.3"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M42 23 L44.4 32 L52.4 32 L54.8 23 M45 23.6 L46.6 32 M48.4 23.8 L48.4 32 M51.8 23.6 L50.2 32 M42.8 26 L54 26 M43.6 29 L53.2 29"
        stroke={NET}
        strokeWidth="0.6"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
    <path d="M42 23 A6.4 1.8 0 0 0 54.8 23" stroke={RIM} strokeWidth="1.8" fill="none" strokeLinecap="round" />
  </>
);

// ---- What falls ----

export const bigBasketball = basketball(32, 32, 24, -24, 1.6);
export const smallBasketball = basketball(32, 32, 17, 30, 1.4);

export const highTop = <g transform="rotate(-10 32 32)">{sneaker(12, 50, 1, BERRY, BERRY_DEEP)}</g>;

export const orangeSlices = (
  <>
    {orangeSlice(24, 30, 1.1, -20)}
    {orangeSlice(40, 38, 1, 24)}
  </>
);

// A pom-pom of berry and aqua strands on a short white handle: the strands' ends, round its middle.
const STRANDS = Array.from({ length: 14 }, (_, nth) => [
  r(32 + Math.cos((nth / 7) * Math.PI) * 17),
  r(26 + Math.sin((nth / 7) * Math.PI) * 15),
]);
export const pomPom = (
  <>
    <rect x="28.4" y="40" width="7.2" height="18" rx="3" fill={WHITE} stroke={INK} strokeWidth="1.2" />
    {STRANDS.map(([x, y], nth) => (
      <path key={`e${x}-${y}`} d={`M32 30 L${x} ${y}`} stroke={nth % 2 ? AQUA_DEEP : BERRY_DEEP} strokeWidth="5.6" strokeLinecap="round" />
    ))}
    {STRANDS.map(([x, y], nth) => (
      <path key={`f${x}-${y}`} d={`M32 30 L${x} ${y}`} stroke={nth % 2 ? AQUA : BERRY} strokeWidth="3.6" strokeLinecap="round" />
    ))}
    <g className="gdh-twinkle">{glint(46, 14, 4.4)}</g>
  </>
);

// A plain tank-top jersey: berry, with aqua trim and a star. No number and no name.
export const jersey = (
  <>
    <path
      d="M20 8 L26 8 C27 14 37 14 38 8 L44 8 C44 14 46 20 52 22 L50 56 C42 58 22 58 14 56 L12 22 C18 20 20 14 20 8 Z"
      fill={BERRY}
      stroke={BERRY_DEEP}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M26.6 9.6 C28 15.6 36 15.6 37.4 9.6" stroke={AQUA} strokeWidth="2.2" fill="none" strokeLinecap="round" />
    <path
      d="M44.6 10 C45 15.6 47.6 20 51 21.6 M19.4 10 C19 15.6 16.4 20 13 21.6"
      stroke={AQUA}
      strokeWidth="2.2"
      fill="none"
      strokeLinecap="round"
    />
    <path
      d="M32 24 L34.6 30.4 L41.4 30.8 L36.2 35 L38 41.6 L32 37.8 L26 41.6 L27.8 35 L22.6 30.8 L29.4 30.4 Z"
      fill={AQUA}
      stroke={AQUA_DEEP}
      strokeWidth="1"
      strokeLinejoin="round"
    />
  </>
);

// A gold cup with two handles, a basketball on its lid.
export const trophy = (
  <>
    <path d="M18 18 C10 18 10 30 20 32 M46 18 C54 18 54 30 44 32" stroke={GOLD_DEEP} strokeWidth="3.6" fill="none" strokeLinecap="round" />
    <path d="M18 18 C10 18 10 30 20 32 M46 18 C54 18 54 30 44 32" stroke={GOLD} strokeWidth="2" fill="none" strokeLinecap="round" />
    <path d="M17 16 H47 C47 30 40 38 32 38 C24 38 17 30 17 16 Z" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <rect x="29" y="38" width="6" height="8" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="1.2" />
    <rect x="20" y="46" width="24" height="8" rx="1.6" fill={WOOD} stroke={WOOD_DEEP} strokeWidth="1.2" />
    {basketball(32, 9.6, 6.4, 20, 1)}
    <g className="gdh-twinkle gdh-twinkle-late">{glint(24, 24, 4)}</g>
  </>
);

// A cupcake with orange icing drawn as a basketball.
export const cupcake = (
  <>
    <path d="M16 34 H48 L44 56 H20 Z" fill={AQUA} stroke={AQUA_DEEP} strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M22 36 L24 54 M29 36 L30 54 M35 36 L34 54 M42 36 L40 54" stroke={AQUA_DEEP} strokeWidth="1" />
    <path d="M14 34 C12 24 20 14 32 14 C44 14 52 24 50 34 Z" fill={BALL} stroke={BALL_DEEP} strokeWidth="1.3" strokeLinejoin="round" />
    <path
      d="M32 15.6 V32.6 M16 28 C24 25 40 25 48 28 M22 18 C26 22 26 28 24 33 M42 18 C38 22 38 28 40 33"
      stroke={BALL_DEEP}
      strokeWidth="1.1"
      fill="none"
      strokeLinecap="round"
    />
  </>
);

// An aqua terry wristband, standing on its end: a short tube with ribs, and a berry stripe round it.
export const sweatband = (
  <>
    <path d="M10 28 V36 C10 46 54 46 54 36 V28 Z" fill={AQUA} stroke={AQUA_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <path
      d="M16 33.6 V40.4 M24 35 V42.6 M32 35.4 V43.2 M40 35 V42.6 M48 33.6 V40.4"
      stroke={AQUA_DEEP}
      strokeWidth="1"
      strokeLinecap="round"
    />
    <path d="M10.6 32.6 C18 39.6 46 39.6 53.4 32.6" stroke={BERRY} strokeWidth="2.6" fill="none" />
    <ellipse cx="32" cy="28" rx="22" ry="8" fill={AQUA_LIGHT} stroke={AQUA_DEEP} strokeWidth="1.4" />
    <ellipse cx="32" cy="28.6" rx="16" ry="5" fill={AQUA_DEEP} />
  </>
);

// A bowl of cheese puffs.
export const cheesePuffs = (
  <>
    {[
      [20, 30, 5, -20],
      [28, 26, 5.4, 30],
      [36, 27, 5, -10],
      [44, 30, 5.2, 40],
      [26, 32, 4.6, 70],
      [38, 32, 4.8, -50],
    ].map(([x, y, rad, deg]) => (
      <ellipse
        key={`${x}-${y}`}
        cx={x}
        cy={y}
        rx={rad}
        ry={rad * 0.55}
        transform={`rotate(${deg} ${x} ${y})`}
        fill={ORANGE}
        stroke={ORANGE_DEEP}
        strokeWidth="1"
      />
    ))}
    <path
      d="M10 34 H54 C54 46 44 54 32 54 C20 54 10 46 10 34 Z"
      fill={BERRY}
      stroke={BERRY_DEEP}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M14 40 H50" stroke={AQUA} strokeWidth="2" strokeLinecap="round" />
  </>
);

// A hamster in a high-top sneaker: it calls "Nothing but net!"
export const hamsterInSneaker = (
  <>
    <circle cx="24" cy="16" r="4.6" fill={HAMSTER} stroke={HAMSTER_DEEP} strokeWidth="1" />
    <circle cx="24" cy="16" r="2.4" fill={PINK} />
    <circle cx="40" cy="16" r="4.6" fill={HAMSTER} stroke={HAMSTER_DEEP} strokeWidth="1" />
    <circle cx="40" cy="16" r="2.4" fill={PINK} />
    <ellipse className="gdh-hamster-head" cx="32" cy="27" rx="12" ry="10" fill={HAMSTER} stroke={HAMSTER_DEEP} strokeWidth="1.1" />
    <ellipse cx="32" cy="31" rx="7.4" ry="5.6" fill={HAMSTER_LIGHT} />
    {eyes(27.6, 36.4, 25, 1.7)}
    <ellipse cx="32" cy="29.4" rx="1.6" ry="1.2" fill={PINK} stroke={HAMSTER_DEEP} strokeWidth="0.6" />
    <path d="M29.4 32 Q32 34 34.6 32" stroke={HAMSTER_DEEP} strokeWidth="0.9" fill="none" strokeLinecap="round" />
    <circle cx="21.4" cy="33" r="2.6" fill={HAMSTER} stroke={HAMSTER_DEEP} strokeWidth="0.9" />
    <circle cx="42.6" cy="33" r="2.6" fill={HAMSTER} stroke={HAMSTER_DEEP} strokeWidth="0.9" />
    {sneaker(10, 60, 1.05, BERRY, BERRY_DEEP)}
  </>
);

// ---- The two by the maker's line ----

// The kangaroo on its feet, the ball under its paw.
const LITTLE = placed(0.62, 2, 1.6);
export const littleKangaroo = (
  <>
    {hopper(LITTLE, false)}
    {basketball(LITTLE.x(BALL_AT[0]), LITTLE.y(BALL_AT[1] - GAP), BALL_R * LITTLE.s, 18, 0.8)}
    {dribbler(LITTLE)}
  </>
);

export const littleGiraffe = giraffeThanks;

// ---- The small things that fall ----

export const small: ReactNode[] = [
  <g key="a">{basketball(32, 32, 26, 20, 2.4)}</g>,
  <g key="b">{orangeSlice(32, 26, 2.2, 0)}</g>,
  <g key="c">
    <path
      d="M32 8 L38 24 L55 24 L41 34 L46 51 L32 41 L18 51 L23 34 L9 24 L26 24 Z"
      fill={AQUA}
      stroke={AQUA_DEEP}
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
  </g>,
  <g key="d">
    <ellipse cx="32" cy="32" rx="22" ry="16" fill="none" stroke={BERRY} strokeWidth="8" />
  </g>,
  <g key="e">{sneaker(10, 46, 1.1, BERRY, BERRY_DEEP)}</g>,
  <g key="f">
    <rect x="12" y="24" width="40" height="16" rx="3" transform="rotate(-20 32 32)" fill={BALL} stroke={BALL_DEEP} strokeWidth="2" />
  </g>,
  <g key="g">
    <path
      d="M10 40 L18 26 L26 40 L34 26 L42 40 L50 26"
      stroke={AQUA}
      strokeWidth="6"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </g>,
  <g key="h">{glint(32, 32, 28, GOLD)}</g>,
];
