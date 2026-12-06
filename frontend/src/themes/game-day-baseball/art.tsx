import type { ReactNode } from "react";
import { EachFrame, eye, eyes, type Gait, glint, legStep } from "../../drawing";

// Game day at the ballpark: a raccoon in a ball cap runs across, and once in each pass it slides feet first in a cloud
// of infield dust, and springs up and runs on. In the opening flight it slides the whole way across the clouds.
// Baseballs, peanuts, ball caps, popcorn, and ballpark snacks fall, and a sparrow in a bag of peanuts calls "Get your
// peanuts!". In the corner, three mice on the bleachers do the wave, one with a foam finger, and a kernel pops out of
// the popcorn. Beside "Thank you", a squirrel crouches as the catcher, in a catcher's mask, and tosses a baseball up out
// of its mitt.

const SEAT = "#1f55c8";
const SEAT_DEEP = "#123a8f";
const SEAT_LIGHT = "#8fb0f0";
const KETCHUP = "#c8381e";
const KETCHUP_DEEP = "#7e1f0e";
const MUSTARD = "#f7c531";
const MUSTARD_DEEP = "#8a6406";
const POPCORN = "#fff4cc";
const BUTTER = "#ffe58a";
const CLAY = "#c8814a";
const CLAY_DEEP = "#7a4520";
const CLAY_LIGHT = "#e8b88a";
const DUST = "#e3c29a";
const DUST_DEEP = "#a8774a";
const HIDE = "#fbf8f0";
const HIDE_DEEP = "#8a8378";
const STITCH = "#d0312d";
const COON = "#8d929c";
const COON_FAR = "#737882";
const COON_DEEP = "#33363d";
const COON_LIGHT = "#e4e6ea";
const MASK = "#2a2c33";
const SQUIRREL = "#d9772e";
const SQUIRREL_DEEP = "#6e3410";
const SQUIRREL_LIGHT = "#fbe3c4";
const MITT = "#8a4a22";
const MITT_DEEP = "#3f1e0a";
const MITT_LIGHT = "#c27a42";
const WOOD = "#dba660";
const WOOD_DEEP = "#7a5220";
const WOOD_LIGHT = "#f2cf94";
const MOUSE = "#b3a698";
const MOUSE_DEEP = "#4f4438";
const PEANUT = "#d9b27a";
const PEANUT_DEEP = "#7e5a2c";
const PAPER = "#ead6ae";
const PAPER_DEEP = "#8a6a3a";
const SPARROW = "#a8723e";
const SPARROW_DEEP = "#4f3014";
const SAUSAGE = "#b9482c";
const BUN = "#e8b06a";
const CANDY_PINK = "#f7a8c8";
const CANDY_BLUE = "#a8d0f7";
const CLOUD = "#f4f6fb";
const CLOUD_DEEP = "#9aa3b5";
const STEEL = "#cfd5dc";
const STEEL_DEEP = "#5d6670";
const PINK = "#f4a6a0";
const INK = "#2c2a33";
const WHITE = "#ffffff";

const r = (n: number) => +n.toFixed(2);

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, and each loop ends as it starts. A part
// turns about a point on itself: in the drawing's own units where no group above it moves or is placed, and otherwise
// by its own box (`fill-box`).
// - The raccoon runs upright. Its legs step and its arms swing as far as it has run, set by `stride` below, not by a
//   style: a leg pushes back along the ground while the other swings forward, so a foot is always on the ground, and a
//   foot that is down stays put. The crosser sets `rolls`, so the page does not rock it. Its tail swishes. Once in each
//   pass it slides feet first in a cloud of dust, and gets up and runs on: the running raccoon gives way to the sliding
//   one. That move runs with the pass (`.go`, the page's 9 s `strut` in styles.css), so its 9 s must stay the pass's.
// - In the opening flight (`.flight-mascot`) the raccoon slides the whole way, and puffs of cloud fly up behind it.
// - The corner: in each 5 s, the three mice on the bleachers stand up in turn, arms up, and sit down: the wave. The
//   middle one pumps its foam finger on its shoulder once the wave has gone by: its mouse sits still then, so the
//   shoulder (38, 30) is where it is drawn. A kernel pops up out of the popcorn and drops back, twice in the turn.
// - Beside "Thank you": the squirrel blinks, swishes its tail, twitches an ear, and tosses the ball up out of its mitt
//   and catches it.
// - Falling: the cotton candy and the ticket's glint twinkle.
const moves = (
  <style>{`.gdb-slide, .gdb-trail, .gdb-pop, .gdb-dust { opacity: 0 }
.flight-mascot .gdb-run { opacity: 0 }
.flight-mascot .gdb-slide { opacity: 1 }
@media (prefers-reduced-motion: no-preference) {
.gdb-tail { transform-box: view-box; transform-origin: 39px 67px; animation: gdb-tail 0.5s ease-in-out infinite alternate }
.go .gdb-run { animation: gdb-run 9s linear both }
.go .gdb-slide { animation: gdb-slide 9s linear both }
.go .gdb-dust { transform-box: fill-box; transform-origin: 50% 100%; animation: gdb-dust 9s ease-out both }
.go .gdb-dust-2 { animation-name: gdb-dust-2 }
.gdb-wave { transform-box: view-box; transform-origin: 44px 68px; animation: gdb-wave 0.6s ease-in-out infinite alternate }
.flight-mascot .gdb-trail { opacity: 1 }
.flight-mascot .gdb-puff { transform-box: fill-box; transform-origin: 50% 100%; animation: gdb-puff 0.45s ease-out infinite }
.flight-mascot .gdb-puff-2 { animation-delay: -0.15s }
.flight-mascot .gdb-puff-3 { animation-delay: -0.3s }
.gdb-fan { animation: gdb-stand 5s ease-in-out infinite }
.gdb-fan-2 { animation-delay: 0.35s }
.gdb-fan-3 { animation-delay: 0.7s }
.gdb-arm-left { transform-box: fill-box; transform-origin: 50% 0%; animation: gdb-arm-left 5s ease-in-out infinite }
.gdb-arm-right { transform-box: fill-box; transform-origin: 50% 0%; animation: gdb-arm-right 5s ease-in-out infinite }
.gdb-fan-2 .gdb-arm-left { animation-delay: 0.35s }
.gdb-fan-3 .gdb-arm-left, .gdb-fan-3 .gdb-arm-right { animation-delay: 0.7s }
.gdb-pump { transform-box: view-box; transform-origin: 38px 30px; animation: gdb-pump 5s ease-in-out infinite }
.gdb-pop { animation: gdb-pop 2.5s ease-in-out infinite }
.gdb-blink { transform-box: fill-box; transform-origin: 50% 50%; animation: gdb-blink 4.4s ease-in-out infinite }
.gdb-swish { transform-box: fill-box; transform-origin: 100% 100%; animation: gdb-swish 2.2s ease-in-out infinite }
.gdb-twitch { transform-box: fill-box; transform-origin: 50% 100%; animation: gdb-twitch 4.4s ease-in-out infinite }
.gdb-toss { animation: gdb-toss 2.4s ease-in-out infinite }
.gdb-twinkle { transform-box: fill-box; transform-origin: 50% 50%; animation: gdb-twinkle 1.8s ease-in-out infinite }
.gdb-twinkle-late { animation-delay: -0.9s }
}
@keyframes gdb-tail { from { transform: rotate(-6deg) } to { transform: rotate(7deg) } }
@keyframes gdb-run { 0%, 41.9%, 56.1%, 100% { opacity: 1 } 42%, 56% { opacity: 0 } }
@keyframes gdb-slide { 0%, 41.9%, 56.1%, 100% { opacity: 0 } 42%, 56% { opacity: 1 } }
@keyframes gdb-dust { 0%, 41.5% { transform: scale(0.2); opacity: 0 } 43% { transform: scale(0.8); opacity: 1 } 52% { transform: none; opacity: 0.9 } 58%, 100% { transform: scale(0.9); opacity: 0 } }
@keyframes gdb-dust-2 { 0%, 46% { transform: scale(0.2); opacity: 0 } 48% { transform: scale(0.7); opacity: 1 } 55% { transform: none; opacity: 0.9 } 60%, 100% { transform: scale(0.9); opacity: 0 } }
@keyframes gdb-wave { from { transform: rotate(-8deg) } to { transform: rotate(10deg) } }
@keyframes gdb-puff { 0% { transform: scale(0.3); opacity: 0 } 25% { opacity: 1 } 100% { transform: scale(1); opacity: 0 } }
@keyframes gdb-stand { 0%, 26%, 100% { transform: none } 7%, 13% { transform: translateY(-7px) } }
@keyframes gdb-arm-left { 0%, 26%, 100% { transform: none } 7%, 13% { transform: rotate(160deg) } }
@keyframes gdb-arm-right { 0%, 26%, 100% { transform: none } 7%, 13% { transform: rotate(-160deg) } }
@keyframes gdb-pump { 0%, 36%, 60%, 100% { transform: none } 42% { transform: rotate(12deg) } 48% { transform: rotate(2deg) } 54% { transform: rotate(12deg) } }
@keyframes gdb-pop { 0%, 40%, 100% { transform: none; opacity: 0 } 44% { transform: none; opacity: 1 } 62% { transform: translateY(-11px); opacity: 1 } 80% { transform: none; opacity: 1 } 84% { transform: none; opacity: 0 } }
@keyframes gdb-blink { 0%, 44%, 48%, 100% { transform: none } 46% { transform: scaleY(0.1) } }
@keyframes gdb-swish { 0%, 100% { transform: none } 30% { transform: rotate(-8deg) } 50% { transform: rotate(5deg) } 70% { transform: rotate(-3deg) } }
@keyframes gdb-twitch { 0%, 70%, 80%, 100% { transform: none } 74% { transform: rotate(-14deg) } 77% { transform: rotate(6deg) } }
@keyframes gdb-toss { 0%, 40%, 100% { transform: none } 58% { transform: translateY(-9px) } 74% { transform: none } 78% { transform: translateY(0.8px) } 84% { transform: none } }
@keyframes gdb-twinkle { 0%, 100% { transform: scale(0.7); opacity: 0.6 } 50% { transform: scale(1.15); opacity: 1 } }`}</style>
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

// A baseball about (x, y), radius `rad`, turned `deg`: white hide, and two red seams that bow in toward the middle, each
// with its stitches across it. A seam's ends are 0.86 of the radius from the middle, and a stitch reaches 0.1 of the
// radius either side of the seam, so every stitch ends inside the hide, clear of its edge.
const SEAM_END: [number, number] = [-0.5, 0.7];
const SEAM_BOW = -0.04;
const baseball = (x: number, y: number, rad: number, deg = 0, edge = 1.2) => {
  // A point on the left seam at t from its top to its bottom, and the way across it there; the right seam mirrors it.
  const along = (t: number) => {
    const [ex, ey] = SEAM_END;
    const px = (1 - t) ** 2 * ex + 2 * (1 - t) * t * SEAM_BOW + t ** 2 * ex;
    const py = (1 - t) ** 2 * -ey + t ** 2 * ey;
    const [dx, dy] = [2 * (1 - t) * (SEAM_BOW - ex) + 2 * t * (ex - SEAM_BOW), 2 * (1 - t) * ey + 2 * t * ey];
    const length = Math.hypot(dx, dy);
    return { px, py, across: [-dy / length, dx / length] };
  };
  const seams = [1, -1]
    .map(
      (side) =>
        `M${r(side * SEAM_END[0] * rad)} ${r(-SEAM_END[1] * rad)} Q${r(side * SEAM_BOW * rad)} 0 ${r(side * SEAM_END[0] * rad)} ${r(SEAM_END[1] * rad)}`,
    )
    .join(" ");
  const stitches = [1, -1]
    .flatMap((side) =>
      [0.14, 0.32, 0.5, 0.68, 0.86].map((t) => {
        const { px, py, across } = along(t);
        const reach = 0.1;
        return `M${r(side * (px - across[0] * reach) * rad)} ${r((py - across[1] * reach) * rad)} L${r(side * (px + across[0] * reach) * rad)} ${r((py + across[1] * reach) * rad)}`;
      }),
    )
    .join(" ");
  const line = Math.max(rad * 0.07, 0.5);
  return (
    <g transform={`translate(${x} ${y}) rotate(${deg})`}>
      <circle className="gdb-hide" r={rad} fill={HIDE} stroke={HIDE_DEEP} strokeWidth={edge} />
      <path className="gdb-seam" d={`${seams} ${stitches}`} stroke={STITCH} strokeWidth={line} fill="none" strokeLinecap="round" />
    </g>
  );
};

// A peanut in its shell about (x, y), `s` 1 about 22 long, turned `deg`: two round lobes with a waist, and its net.
const peanut = (x: number, y: number, s: number, deg: number) => (
  <g transform={`translate(${x} ${y}) rotate(${deg}) scale(${s})`}>
    <path
      d="M-11 0 C-11 -6 -5 -7 -2 -4 C0 -2.6 0 -2.6 2 -4 C5 -7 11 -6 11 0 C11 6 5 7 2 4 C0 2.6 0 2.6 -2 4 C-5 7 -11 6 -11 0 Z"
      fill={PEANUT}
      stroke={PEANUT_DEEP}
      strokeWidth={1.2 / s}
      strokeLinejoin="round"
    />
    <path
      d="M-7.4 -3 V3 M-4 -3.6 V3.6 M4 -3.6 V3.6 M7.4 -3 V3 M-9 -1 H-2.6 M-9 1.4 H-2.6 M2.6 -1 H9 M2.6 1.4 H9"
      stroke={PEANUT_DEEP}
      strokeWidth={0.7 / s}
      strokeLinecap="round"
      opacity="0.7"
    />
  </g>
);

// A puff of popcorn about (x, y), `s` 1 about 10 across.
const kernel = (x: number, y: number, s: number) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path
      d="M-4.6 1.4 C-6.4 -1 -4 -4.4 -1.6 -3.6 C-1 -6 3 -6 3.4 -3.4 C6 -3.4 6.4 0.4 4.4 1.6 C5 4.6 1.4 5.6 0 3.8 C-1.6 5.4 -5.4 4.4 -4.6 1.4 Z"
      fill={POPCORN}
      stroke={MUSTARD_DEEP}
      strokeWidth={0.9 / s}
      strokeLinejoin="round"
    />
    <circle cx="0.6" cy="0.4" r="1.3" fill={BUTTER} />
  </g>
);

// A ball cap seen from the side, its bill to the right, sitting on y; `s` 1 about 30 long from its back to the bill's tip.
const cap = (x: number, y: number, s: number, crown: string, edge: string) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-15 0 C-15 -11 -6 -15 0 -15 C7 -15 12 -10 12 0 Z" fill={crown} stroke={edge} strokeWidth={1.2 / s} strokeLinejoin="round" />
    <path d="M-3.6 -14.6 C-2 -10 -1.6 -5 -1.8 0" stroke={edge} strokeWidth={0.8 / s} fill="none" opacity="0.6" />
    <path
      d="M10 -1.6 C14 -2.6 18 -1.8 20 0 C16 1.6 12 1.6 10 0.8 Z"
      fill={crown}
      stroke={edge}
      strokeWidth={1.1 / s}
      strokeLinejoin="round"
    />
    <ellipse cx="-0.4" cy="-15" rx="2.2" ry="1.2" fill={edge} />
  </g>
);

// A popcorn bucket, its rim from x to x + w at y, `deep` down: red and white stripes, each a band of the bucket's own
// sides, so none reaches past them, and popcorn heaped over the rim.
const bucket = (x: number, y: number, w: number, deep: number, heap = true) => {
  const taper = w * 0.14;
  const at = (share: number, down: number) => r(x + taper * (down / deep) + (w - 2 * taper * (down / deep)) * share);
  const bands = [0, 1, 2, 3, 4].map((nth) => {
    const [a, b] = [nth / 5, (nth + 1) / 5];
    return (
      <path
        key={nth}
        className="gdb-band"
        d={`M${at(a, 0)} ${y} L${at(b, 0)} ${y} L${at(b, deep)} ${y + deep} L${at(a, deep)} ${y + deep} Z`}
        fill={nth % 2 ? WHITE : KETCHUP}
      />
    );
  });
  return (
    <>
      {heap && (
        <>
          {kernel(x + w * 0.2, y - 1.4, w / 30)}
          {kernel(x + w * 0.5, y - 3.2, w / 26)}
          {kernel(x + w * 0.8, y - 1.6, w / 30)}
          {kernel(x + w * 0.34, y - 4.6, w / 34)}
          {kernel(x + w * 0.66, y - 4.8, w / 34)}
        </>
      )}
      {bands}
      <path
        className="gdb-bucket"
        d={`M${x} ${y} H${x + w} L${r(x + w - taper)} ${y + deep} H${r(x + taper)} Z`}
        fill="none"
        stroke={KETCHUP_DEEP}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </>
  );
};

// ---- The raccoon in its cap: the crosser ----

// The crosser's box; its feet are on the ground at y 98.
export const RACCOON_BOX = "0 0 100 100";
const GROUND = 98;

// Where a part of the raccoon is drawn: its own units (the crosser's), placed at `s` and moved by (`ox`, `oy`).
type Place = { s: number; x: (n: number) => number; y: (n: number) => number; at: (x: number, y: number) => string };
const placed = (s: number, ox: number, oy: number): Place => {
  const x = (n: number) => r(ox + n * s);
  const y = (n: number) => r(oy + n * s);
  return { s, x, y, at: (px, py) => `${x(px)} ${y(py)}` };
};
const AS_DRAWN = placed(1, 0, 0);

// The raccoon's gait: it runs 40 in one step of its legs (`legStep` in src/drawing.tsx), and lifts a foot 5 as it
// swings it forward. A leg's top is in the body at y 72, and its foot on the ground. A step this long reads as a run at
// every width: about 3.5 steps a second on a computer's screen and 1.3 on a narrow phone's.
const GAIT: Gait = { step: 40, lift: 5, top: 72, foot: GROUND };
// How far an arm swings either way, in degrees, about its shoulder; the near one with the far leg, and the far one with
// the near leg, as a runner's do.
const SWING = 32;

// The legs step as far as the raccoon has run, so a foot that is down stays where it is on the ground, and the arms
// swing with them. Each frame of a crossing they are set by where the drawing is on the screen, read from its box
// (`EachFrame` in src/drawing.tsx).
const stride = (group: SVGGElement) => {
  const drawing = group.ownerSVGElement as SVGSVGElement;
  const legs = [...group.querySelectorAll<SVGGElement>(".gdb-step")].map((leg) => ({
    leg,
    late: leg.classList.contains("gdb-step-b") ? 0.5 : 0,
  }));
  const arms = [...group.querySelectorAll<SVGGElement>(".gdb-swing")].map((arm) => ({
    arm,
    late: arm.classList.contains("gdb-swing-b") ? 0.5 : 0,
    shoulder: (arm.dataset.shoulder ?? "0 0").split(" ").map(Number),
  }));
  return () => {
    const { left, width, height } = drawing.getBoundingClientRect();
    if (!height) return;
    const view = drawing.viewBox.baseVal;
    const run = left / Math.min(width / view.width, height / view.height) / GAIT.step;
    for (const { leg, late } of legs) leg.setAttribute("transform", legStep((((run + late) % 1) + 1) % 1, GAIT));
    for (const { arm, late, shoulder } of arms) {
      const turn = SWING * Math.cos(2 * Math.PI * (run + late));
      arm.setAttribute("transform", `rotate(${turn.toFixed(2)} ${shoulder[0]} ${shoulder[1]})`);
    }
  };
};

// A leg, upright, its foot on the ground, its top hidden in the body; `pair`: which of the two it steps with (none in a
// still picture). A raccoon's legs are dark below the knee, as if in socks.
const leg = (p: Place, x: number, fur: string, pair?: "a" | "b") => (
  <g className={pair ? `gdb-step gdb-step-${pair}` : undefined}>
    <rect x={p.x(x - 3.6)} y={p.y(72)} width={7.2 * p.s} height={22 * p.s} rx={3.4 * p.s} fill={fur} stroke={COON_DEEP} strokeWidth={p.s} />
    <rect x={p.x(x - 3.6)} y={p.y(86)} width={7.2 * p.s} height={9 * p.s} rx={2.6 * p.s} fill={MASK} stroke={COON_DEEP} strokeWidth={p.s} />
    <ellipse
      className="gdb-foot"
      cx={p.x(x + 1.4)}
      cy={p.y(96.3)}
      rx={4.8 * p.s}
      ry={1.7 * p.s}
      fill={MASK}
      stroke={COON_DEEP}
      strokeWidth={0.9 * p.s}
    />
  </g>
);

// An arm, hanging from its shoulder at (x, 51), its paw dark; it swings about the shoulder.
const arm = (p: Place, x: number, fur: string, pair?: "a" | "b") => (
  <g className={pair ? `gdb-swing gdb-swing-${pair}` : undefined} data-shoulder={pair ? `${p.x(x)} ${p.y(51)}` : undefined}>
    {limb(`M${p.at(x, 51)} L${p.at(x + 3, 60)} L${p.at(x + 7, 64)}`, 5 * p.s, fur, COON_DEEP)}
    <circle cx={p.x(x + 7.6)} cy={p.y(64.6)} r={2.8 * p.s} fill={MASK} stroke={COON_DEEP} strokeWidth={0.8 * p.s} />
  </g>
);

// The ringed tail: its root in the body, and five rings that sweep back. Each ring is a whole shape of its own, so its
// dark bands stay inside the tail. Running, its root is at (39, 67), and it sweeps back and up.
const TAIL_RINGS: [number, number, number][] = [
  [34, 67.4, 6.2],
  [28.4, 66, 6.4],
  [22.8, 63.6, 6.4],
  [17.6, 60.4, 6],
  [13.2, 56.6, 5.2],
];
const ringedTail = (p: Place, className?: string, rings = TAIL_RINGS, root: [number, number] = [39, 67]) => (
  <g className={className}>
    {rings.map(([x, y, rad]) => (
      <circle key={`e${x}`} cx={p.x(x)} cy={p.y(y)} r={(rad + 0.7) * p.s} fill={COON_DEEP} />
    ))}
    {rings.map(([x, y, rad], nth) => (
      <circle key={`f${x}`} cx={p.x(x)} cy={p.y(y)} r={rad * p.s} fill={nth % 2 ? MASK : COON} />
    ))}
    <path d={`M${p.at(...root)} L${p.at(rings[0][0], rings[0][1])}`} stroke={COON} strokeWidth={rings[0][2] * p.s} strokeLinecap="round" />
  </g>
);

// The head seen from the side, facing right, about (cx, cy): the fur, the dark mask over the eye, the pale muzzle, the
// nose, a far ear behind the cap, and the cap with its bill forward.
const head = (p: Place, cx: number, cy: number) => (
  <>
    <path
      d={`M${p.at(cx - 9, cy - 9)} L${p.at(cx - 6.6, cy - 17)} L${p.at(cx - 1.6, cy - 10.6)} Z`}
      fill={COON_FAR}
      stroke={COON_DEEP}
      strokeWidth={p.s}
      strokeLinejoin="round"
    />
    <circle className="gdb-head" cx={p.x(cx)} cy={p.y(cy)} r={11.4 * p.s} fill={COON} stroke={COON_DEEP} strokeWidth={1.2 * p.s} />
    <path
      d={`M${p.at(cx - 9, cy + 4)} C${p.at(cx - 6, cy + 9)} ${p.at(cx + 2, cy + 11)} ${p.at(cx + 8, cy + 8)} L${p.at(cx + 4, cy + 3)} Z`}
      fill={COON_LIGHT}
    />
    <path
      d={`M${p.at(cx - 4, cy - 1)} C${p.at(cx - 1, cy - 5)} ${p.at(cx + 7, cy - 5.4)} ${p.at(cx + 10.6, cy - 2.4)} C${p.at(cx + 9, cy + 2.4)} ${p.at(cx + 1, cy + 3.4)} ${p.at(cx - 4, cy - 1)} Z`}
      fill={MASK}
    />
    {eye(p.x(cx + 5.4), p.y(cy - 1.6), 1.8 * p.s, WHITE)}
    <circle cx={p.x(cx + 5.4)} cy={p.y(cy - 1.6)} r={1.1 * p.s} fill={INK} />
    <path
      d={`M${p.at(cx + 6, cy + 1)} C${p.at(cx + 12, cy - 1)} ${p.at(cx + 18, cy + 1.6)} ${p.at(cx + 18.6, cy + 4.6)} C${p.at(cx + 17, cy + 7.6)} ${p.at(cx + 10, cy + 8)} ${p.at(cx + 5.6, cy + 6.4)} Z`}
      fill={COON_LIGHT}
      stroke={COON_DEEP}
      strokeWidth={p.s}
      strokeLinejoin="round"
    />
    <ellipse cx={p.x(cx + 18.2)} cy={p.y(cy + 3.4)} rx={2 * p.s} ry={1.6 * p.s} fill={INK} />
    <path
      d={`M${p.at(cx + 13, cy + 6.4)} Q${p.at(cx + 15, cy + 7.6)} ${p.at(cx + 17, cy + 6.6)}`}
      stroke={COON_DEEP}
      strokeWidth={0.8 * p.s}
      fill="none"
      strokeLinecap="round"
    />
    <g transform={`translate(${p.x(cx + 1)} ${p.y(cy - 6.6)}) scale(${p.s * 0.82})`}>{cap(0, 0, 1, SEAT, SEAT_DEEP)}</g>
  </>
);

// The running raccoon: upright, leaning in a little, the far leg and arm behind the body.
const runner = (p: Place, moving: boolean) => (
  <>
    {ringedTail(p, moving ? "gdb-tail" : undefined)}
    {arm(p, 50, COON_FAR, moving ? "a" : undefined)}
    {leg(p, 45, COON_FAR, moving ? "a" : undefined)}
    <path
      className="gdb-body"
      d={`M${p.at(40, 78)} C${p.at(34, 66)} ${p.at(38, 48)} ${p.at(52, 44)} C${p.at(62, 42)} ${p.at(68, 52)} ${p.at(64, 66)} C${p.at(62, 74)} ${p.at(58, 79)} ${p.at(50, 80)} C${p.at(46, 80.4)} ${p.at(42, 80)} ${p.at(40, 78)} Z`}
      fill={COON}
      stroke={COON_DEEP}
      strokeWidth={1.2 * p.s}
      strokeLinejoin="round"
    />
    <path
      d={`M${p.at(54, 50)} C${p.at(62, 52)} ${p.at(62, 68)} ${p.at(56, 76)} C${p.at(52, 72)} ${p.at(52, 58)} ${p.at(54, 50)} Z`}
      fill={COON_LIGHT}
    />
    {leg(p, 53, COON, moving ? "b" : undefined)}
    {head(p, 62, 34)}
    {arm(p, 56, COON, moving ? "b" : undefined)}
  </>
);

// The sliding raccoon: feet first along the ground, the near leg out ahead, the far leg tucked under, sitting back on
// its rump, one arm up for balance. Its rump, its tucked foot, and its lead heel are on the ground at y 98. `waving`:
// the class of the arm that is up.
const SLIDE_TAIL_ROOT: [number, number] = [38, 93];
const slider = (p: Place, waving?: string, tailClass?: string) => (
  <>
    {ringedTail(
      p,
      tailClass,
      [
        [33, 92.7, 4.6],
        [27, 92.9, 4.4],
        [21.2, 93.1, 4.2],
        [15.6, 93.5, 3.8],
        [10.6, 93.9, 3.4],
      ],
      SLIDE_TAIL_ROOT,
    )}
    {/* The far leg, tucked under, its foot back on the ground. */}
    {limb(`M${p.at(48, 88)} L${p.at(56, 93)} L${p.at(46, 95.4)}`, 6 * p.s, COON_FAR, COON_DEEP)}
    <ellipse
      className="gdb-tucked-foot"
      cx={p.x(44.6)}
      cy={p.y(96.2)}
      rx={4.4 * p.s}
      ry={1.8 * p.s}
      fill={MASK}
      stroke={COON_DEEP}
      strokeWidth={0.9 * p.s}
    />
    {/* The arm behind, down on the ground for balance. */}
    {limb(`M${p.at(36, 75)} L${p.at(30, 84)} L${p.at(29, 92)}`, 4.6 * p.s, COON_FAR, COON_DEEP)}
    <circle cx={p.x(29)} cy={p.y(94)} r={2.8 * p.s} fill={MASK} stroke={COON_DEEP} strokeWidth={0.8 * p.s} />
    <path
      className="gdb-slide-body"
      d={`M${p.at(36, 96)} C${p.at(30, 90)} ${p.at(26, 76)} ${p.at(32, 68)} C${p.at(40, 61)} ${p.at(52, 66)} ${p.at(56, 78)} C${p.at(60, 88)} ${p.at(56, 96.6)} ${p.at(48, 97.4)} C${p.at(42, 98)} ${p.at(38, 98)} ${p.at(36, 96)} Z`}
      fill={COON}
      stroke={COON_DEEP}
      strokeWidth={1.2 * p.s}
      strokeLinejoin="round"
    />
    <path
      d={`M${p.at(41, 69)} C${p.at(50, 70)} ${p.at(54, 84)} ${p.at(51, 94)} C${p.at(46, 88)} ${p.at(42, 77)} ${p.at(41, 69)} Z`}
      fill={COON_LIGHT}
    />
    {/* The lead leg, out ahead, its heel on the ground. */}
    {limb(`M${p.at(54, 88)} L${p.at(70, 92.4)} L${p.at(81, 94)}`, 6.4 * p.s, COON, COON_DEEP)}
    <path
      className="gdb-lead-foot"
      d={`M${p.at(78, 90.4)} C${p.at(84, 88.6)} ${p.at(89, 91)} ${p.at(89, 94.6)} C${p.at(89, 97.2)} ${p.at(84, 98)} ${p.at(80, 97.4)} C${p.at(77, 96.6)} ${p.at(76.4, 92)} ${p.at(78, 90.4)} Z`}
      fill={MASK}
      stroke={COON_DEEP}
      strokeWidth={0.9 * p.s}
      strokeLinejoin="round"
    />
    {head(p, 34, 55)}
    {/* The near arm, up for balance. */}
    <g className={waving}>
      {limb(`M${p.at(44, 68)} L${p.at(54, 60)} L${p.at(58, 48)}`, 5 * p.s, COON, COON_DEEP)}
      <circle cx={p.x(58.6)} cy={p.y(45.2)} r={2.9 * p.s} fill={MASK} stroke={COON_DEEP} strokeWidth={0.8 * p.s} />
    </g>
  </>
);

// Infield dust that flies up round the slide: puffs on the ground, each growing from its foot.
const dust = (className: string, puffs: [number, number, number][]) => (
  <g className={className}>
    {puffs.map(([x, y, rad]) => (
      <g key={`${x}-${y}`} className="gdb-dust-puff">
        <circle cx={x} cy={y - rad} r={rad} fill={DUST} stroke={DUST_DEEP} strokeWidth="0.9" />
      </g>
    ))}
  </g>
);

// Puffs of cloud that fly up behind the raccoon as it slides across the clouds in the opening flight.
const trail = (
  <g className="gdb-trail">
    {[
      [8, 96, 4.2, 1],
      [15, 97, 3.4, 2],
      [3.6, 97, 3, 3],
    ].map(([x, y, rad, nth]) => (
      <g key={nth} className={`gdb-puff gdb-puff-${nth}`}>
        <circle cx={x} cy={y - rad} r={rad} fill={CLOUD} stroke={CLOUD_DEEP} strokeWidth="0.9" />
      </g>
    ))}
  </g>
);

export const raccoon = (
  <>
    {moves}
    <EachFrame frame={stride}>
      <g className="gdb-run">{runner(AS_DRAWN, true)}</g>
    </EachFrame>
    <g className="gdb-slide">
      {trail}
      {dust("gdb-dust", [
        [12, GROUND, 6],
        [22, GROUND, 7.6],
        [6, GROUND - 3, 4.4],
      ])}
      <g className="gdb-slider">{slider(AS_DRAWN, "gdb-wave")}</g>
      {dust("gdb-dust gdb-dust-2", [
        [92, GROUND, 4.6],
        [84, GROUND, 3.6],
      ])}
    </g>
  </>
);

// ---- The bleachers, and three mice doing the wave: the corner ----

// The upper seat's top, where the mice sit behind its riser.
const RISER_TOP = 36;

// A mouse fan at x, its body behind the riser, its head over it, its cap on, its arms down at its sides, short enough
// that an arm on its way up stays inside the corner; `className` sets when it stands. `finger`: it holds a foam finger
// up in its near paw.
const fan = (x: number, capColour: string, capEdge: string, className: string, finger = false) => (
  <g className={`gdb-fan ${className}`}>
    <ellipse className="gdb-fan-body" cx={x} cy={38} rx={7.4} ry={11} fill={MOUSE} stroke={MOUSE_DEEP} strokeWidth="1" />
    <ellipse cx={x} cy={40} rx={4.2} ry={7} fill={POPCORN} />
    <g className="gdb-arm-left">{limb(`M${x - 6} 30 L${x - 6} 36`, 2.4, MOUSE, MOUSE_DEEP)}</g>
    {finger ? (
      <g className="gdb-pump">
        {limb(`M${x + 6} 30 L${x + 8} 25`, 2.4, MOUSE, MOUSE_DEEP)}
        <g className="gdb-finger">
          <rect x={x + 7.4} y={11.5} width={3.4} height={8.6} rx={1.7} fill={MUSTARD} stroke={MUSTARD_DEEP} strokeWidth="0.9" />
          <rect x={x + 4.6} y={19} width={8} height={7.2} rx={2.6} fill={MUSTARD} stroke={MUSTARD_DEEP} strokeWidth="0.9" />
          <path d={`M${x + 11} 21.2 V19.6`} stroke={MUSTARD_DEEP} strokeWidth="0.7" strokeLinecap="round" />
        </g>
      </g>
    ) : (
      <g className="gdb-arm-right">{limb(`M${x + 6} 30 L${x + 6} 36`, 2.4, MOUSE, MOUSE_DEEP)}</g>
    )}
    <circle cx={x - 5.4} cy={15.4} r={3.8} fill={MOUSE} stroke={MOUSE_DEEP} strokeWidth="1" />
    <circle cx={x - 5.4} cy={15.4} r={2} fill={PINK} />
    <circle cx={x + 5.4} cy={15.4} r={3.8} fill={MOUSE} stroke={MOUSE_DEEP} strokeWidth="1" />
    <circle cx={x + 5.4} cy={15.4} r={2} fill={PINK} />
    <circle className="gdb-fan-head" cx={x} cy={21} r={6.4} fill={MOUSE} stroke={MOUSE_DEEP} strokeWidth="1" />
    {eyes(x - 2.4, x + 2.4, 20.6, 1.25)}
    <circle cx={x} cy={23.6} r={1.2} fill={PINK} stroke={MOUSE_DEEP} strokeWidth="0.5" />
    <path
      d={`M${x - 6} 17.4 C${x - 5} 12 ${x + 5} 12 ${x + 6} 17.4 Z`}
      fill={capColour}
      stroke={capEdge}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path
      d={`M${x + 3} 16.6 L${x + 9} 17.8 L${x + 5.6} 18.4 Z`}
      fill={capColour}
      stroke={capEdge}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
  </g>
);

export const bleachers = (
  <>
    {moves}
    {/* The posts, behind everything. */}
    <path d="M6 36 V62.4 M58 36 V62.4" stroke={STEEL_DEEP} strokeWidth="2.6" strokeLinecap="round" />
    <path d="M6 36 V62.4 M58 36 V62.4" stroke={STEEL} strokeWidth="1.2" strokeLinecap="round" />
    {/* The middle mouse last, so that its foam finger is in front of its neighbour. */}
    {fan(15, KETCHUP, KETCHUP_DEEP, "gdb-fan-1")}
    {fan(49, MUSTARD, MUSTARD_DEEP, "gdb-fan-3")}
    {fan(32, SEAT, SEAT_DEEP, "gdb-fan-2", true)}
    {/* The upper seat and its riser, in front of the mice. */}
    <rect className="gdb-riser" x="2" y={RISER_TOP} width="60" height="13" rx="1.6" fill={SEAT} stroke={SEAT_DEEP} strokeWidth="1.1" />
    <path d={`M3.4 ${RISER_TOP + 4.4} H60.6`} stroke={SEAT_LIGHT} strokeWidth="1" strokeLinecap="round" />
    {/* The kernel that pops, behind the bucket. */}
    <g className="gdb-pop">{kernel(46, 50, 0.62)}</g>
    {/* The lower seat, a bag of peanuts and a bucket of popcorn on it. */}
    <rect x="1" y="54" width="62" height="7" rx="1.6" fill={SEAT} stroke={SEAT_DEEP} strokeWidth="1.1" />
    <path d="M2.4 57.4 H61.6" stroke={SEAT_LIGHT} strokeWidth="1" strokeLinecap="round" />
    <path d="M7 54 L5.4 45.6 L17 44.6 L18 54 Z" fill={PAPER} stroke={PAPER_DEEP} strokeWidth="1" strokeLinejoin="round" />
    {peanut(11.2, 44.6, 0.32, -16)}
    {peanut(14.8, 45, 0.3, 24)}
    {bucket(40, 46.6, 13, 7.4)}
  </>
);

// ---- The squirrel, the catcher, beside "Thank you" ----

// The squirrel crouches like a catcher, knees out, in a catcher's mask. It holds its mitt up on its right with a
// baseball in the pocket, and tosses the ball up and catches it again. The tail's root is the right and the lowest
// point of its outline, so that it turns about its root by its own box.
const MITT_AT = { x: 47, y: 30 };
const catcher = (
  <>
    <g className="gdb-swish">
      <path
        className="gdb-bushy"
        d="M25 50 C15 50 5 44 5 32 C5 21 11 12 19 12 C23 12 24.6 15 22.4 18 C17.4 17.4 13.6 23 14 30 C14.4 39 19 45 25 50 Z"
        fill={SQUIRREL}
        stroke={SQUIRREL_DEEP}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path d="M9.6 34 C9 25 13 17.4 19 15" stroke={SQUIRREL_LIGHT} strokeWidth="1.4" fill="none" strokeLinecap="round" />
    </g>
    {/* The knees out and the feet under them: a catcher's crouch. */}
    <ellipse cx="18.6" cy="57" rx="5" ry="2.6" fill={SQUIRREL} stroke={SQUIRREL_DEEP} strokeWidth="1" />
    <ellipse cx="41.4" cy="57" rx="5" ry="2.6" fill={SQUIRREL} stroke={SQUIRREL_DEEP} strokeWidth="1" />
    <ellipse className="gdb-squirrel-body" cx="30" cy="42" rx="10.6" ry="12" fill={SQUIRREL} stroke={SQUIRREL_DEEP} strokeWidth="1.1" />
    <ellipse cx="30" cy="44" rx="6" ry="8.4" fill={SQUIRREL_LIGHT} />
    <ellipse cx="20.4" cy="50.6" rx="5.6" ry="5" fill={SQUIRREL} stroke={SQUIRREL_DEEP} strokeWidth="1.1" />
    <ellipse cx="39.6" cy="50.6" rx="5.6" ry="5" fill={SQUIRREL} stroke={SQUIRREL_DEEP} strokeWidth="1.1" />
    {/* The ears: the near one twitches on its base. */}
    <path
      d="M23.4 16 C22.4 12.4 22.6 10 23.4 8.2 L22.6 6.2 L24.8 7.6 C26.4 9.4 27.4 11.6 27.8 14 Z"
      fill={SQUIRREL}
      stroke={SQUIRREL_DEEP}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <g className="gdb-twitch">
      <path
        d="M33 14.4 C33.8 11.6 35 9.4 36.6 7.8 L37.8 6 L38 8.4 C38.6 11 38.4 14 37.6 17 Z"
        fill={SQUIRREL}
        stroke={SQUIRREL_DEEP}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path d="M35 13.6 C35.6 11.8 36.4 10.6 37.2 9.8 C37.4 11.6 37.3 13.4 37 14.8 Z" fill={PINK} />
    </g>
    <ellipse className="gdb-squirrel-head" cx="30" cy="22" rx="10" ry="9.2" fill={SQUIRREL} stroke={SQUIRREL_DEEP} strokeWidth="1.1" />
    <g className="gdb-blink">{eyes(25.8, 34.2, 20.6, 1.8)}</g>
    <ellipse cx="30" cy="23" rx="1.5" ry="1.05" fill={INK} />
    <path d="M27.6 26.8 Q30 28.6 32.4 26.8" stroke={SQUIRREL_DEEP} strokeWidth="0.9" fill="none" strokeLinecap="round" />
    {/* The catcher's mask over its face, its ears and the top of its head free: a frame from brow to chin, and the
        bars of its cage. */}
    <path
      className="gdb-mask"
      d="M21.4 17.4 C24 15.8 36 15.8 38.6 17.4 M21.4 17.4 C20.4 25 24 31.8 30 32.2 C36 31.8 39.6 25 38.6 17.4 M21 24.8 H39 M22.8 29 H37.2 M30 17 V32"
      stroke={MASK}
      strokeWidth="1.4"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* The arm, its paw inside the mitt. */}
    <g className="gdb-catch-arm">{limb("M37 37 L42 36.4", 4, SQUIRREL, SQUIRREL_DEEP)}</g>
    {/* The mitt: a fat mitten of leather, the bumps of its fingers along its top, its thumb out to the left, and a pale
        palm for the pocket. */}
    <g className="gdb-mitt" transform={`translate(${MITT_AT.x} ${MITT_AT.y}) rotate(12)`}>
      {/* The web, laced criss-cross, from the thumb's tip to the top of the fingers. */}
      <path
        className="gdb-web"
        d="M-11.4 -5 C-10.6 -11 -6.4 -14.6 -1.6 -13.6 L-3 -7 C-5 -8 -7.2 -7.4 -7.8 -5 Z"
        fill={MITT_LIGHT}
        stroke={MITT_DEEP}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path
        className="gdb-laces"
        d="M-9.4 -7.4 L-8.4 -5.8 M-7.6 -10.2 L-6.4 -8.4 M-5 -12 L-4.4 -10"
        stroke={MITT_DEEP}
        strokeWidth="0.9"
        strokeLinecap="round"
      />
      <path
        className="gdb-mitt-back"
        d="M-6 12 C-8 4 -7.4 -6 -3.6 -11.6 C-2.4 -15.6 2.4 -16.4 3.4 -13.4 C5 -16.2 9.6 -15.4 9.8 -11.2 C12.6 -12 14.6 -8 13 -4 C13.6 2 12 8 8.4 12 C4.4 16.4 -3 16.4 -6 12 Z"
        fill={MITT}
        stroke={MITT_DEEP}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M3.4 -13.4 L3.8 -10.6 M9.8 -11.2 L9.2 -8.8" stroke={MITT_DEEP} strokeWidth="1" strokeLinecap="round" />
      <path d="M-4 12.4 C0 15 5.4 14.4 8 10.6" stroke={MITT_LIGHT} strokeWidth="1.1" fill="none" strokeLinecap="round" />
      <path
        className="gdb-thumb"
        d="M-5.6 12 C-10.6 10.6 -12.8 2 -12 -4 C-11.6 -7.4 -8.4 -8 -7.4 -5 C-6.2 -1 -5 5 -5.6 12 Z"
        fill={MITT}
        stroke={MITT_DEEP}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        className="gdb-pocket"
        d="M-3.6 -2 C-3.6 -7 0 -9.4 3 -9.4 C6.4 -9.4 9.6 -7 9.6 -1 C9.6 6 6.4 9.6 3 9.6 C-0.6 9.6 -3.6 5 -3.6 -2 Z"
        fill={MITT_LIGHT}
        stroke={MITT_DEEP}
        strokeWidth="1"
      />
      <g className="gdb-toss">{baseball(3.6, -6.4, 6.2, 18, 1)}</g>
    </g>
  </>
);

export const squirrelThanks = (
  <>
    {moves}
    {catcher}
  </>
);

// After a reply: the catcher behind a ticket that says what the reply means. The ticket's corners are cut round, and a
// dashed line marks where it tears.
const ticket = (top: string, topLength: number, bottom: string, bottomLength: number) => (
  <>
    {moves}
    <g transform="translate(6.4 -0.4) scale(0.8)">{catcher}</g>
    <path
      className="gdb-ticket"
      d="M6 36 H58 A3.4 3.4 0 0 0 61.4 39.4 V58.6 A3.4 3.4 0 0 0 58 62 H6 A3.4 3.4 0 0 0 2.6 58.6 V39.4 A3.4 3.4 0 0 0 6 36 Z"
      fill={POPCORN}
      stroke={KETCHUP_DEEP}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <rect
      className="gdb-ticket-edge"
      x="6.4"
      y="38.6"
      width="51.2"
      height="20.8"
      rx="1.6"
      fill="none"
      stroke={KETCHUP}
      strokeWidth="0.9"
      strokeDasharray="2 1.4"
    />
    {words(top, 32, 47.6, 7.4, topLength, SEAT_DEEP)}
    {words(bottom, 32, 56, 7.4, bottomLength, KETCHUP_DEEP)}
  </>
);
export const seeYouAtFirstPitch = ticket("SEE YOU AT", 44, "FIRST PITCH!", 46);
export const rainCheck = ticket("RAIN CHECK?", 46, "NEXT TIME!", 40);

// ---- The link's picture and the email's: the slide into the base ----

// The raccoon a little over half size, sliding on the infield into a base. Its moving parts are drawn in the picture's
// own units, and the group that holds them is placed by no transform of its own, so each turns about a point given in
// them (index.tsx): the whole raccoon about its tucked foot on the ground, the arm that is up about its shoulder, the
// tail on its root, and the dust about its foot.
const PICTURE = placed(0.6, -4, -7.4);
export const intoTheBase = (
  <>
    <path d="M0 50 Q32 47.6 64 50 V64 H0 Z" fill={CLAY} stroke={CLAY_DEEP} strokeWidth="0.8" />
    <path d="M4 58 Q20 56.6 30 57.4" stroke={CLAY_LIGHT} strokeWidth="1" fill="none" strokeLinecap="round" />
    <path d="M48.6 51 L62 51 L60.4 55 L47 55 Z" fill={WHITE} stroke={HIDE_DEEP} strokeWidth="0.9" strokeLinejoin="round" />
    <g className="gdb-pic-dust">
      {[
        [11.6, 51.4, 4.4],
        [18, 52, 5.2],
        [6, 50.8, 3],
      ].map(([x, y, rad]) => (
        <circle key={x} cx={x} cy={y - rad} r={rad} fill={DUST} stroke={DUST_DEEP} strokeWidth="0.7" />
      ))}
    </g>
    <g className="gdb-pic-raccoon">{slider(PICTURE, "gdb-pic-arm", "gdb-pic-tail")}</g>
  </>
);

// ---- What falls ----

export const bigBaseball = baseball(32, 32, 24, -24, 1.6);
export const smallBaseball = baseball(32, 32, 17, 30, 1.4);

export const peanutFalling = peanut(32, 32, 2.3, -30);

export const ballCap = cap(30, 42, 1.4, SEAT, SEAT_DEEP);

export const popcornBucket = <g transform="rotate(-8 32 32)">{bucket(14, 22, 36, 34)}</g>;

export const popcorn = (
  <>
    {kernel(22, 26, 1.7)}
    {kernel(40, 22, 1.5)}
    {kernel(32, 40, 1.9)}
  </>
);

// A hot dog in its bun, with a line of mustard.
export const hotDog = (
  <g transform="rotate(-16 32 32)">
    <path d="M6 34 C6 28 12 27 18 27 H46 C52 27 58 28 58 34 Z" fill={BUN} stroke={WOOD_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <rect x="3" y="30" width="58" height="8.4" rx="4.2" fill={SAUSAGE} stroke={KETCHUP_DEEP} strokeWidth="1.2" />
    <path
      d="M9 34 L13 31.6 L17 35 L21 31.6 L25 35 L29 31.6 L33 35 L37 31.6 L41 35 L45 31.6 L49 35 L53 32.4"
      stroke={MUSTARD}
      strokeWidth="1.8"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M6 36 C6 42 12 44 18 44 H46 C52 44 58 42 58 36 Z" fill={BUN} stroke={WOOD_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
  </g>
);

// A wooden bat, its knob low on the left.
export const bat = (
  <g transform="rotate(-38 32 32)">
    <path
      d="M4 31 C4 29.6 5 29 6 29.2 L10 29.6 L30 30.4 C40 29.4 50 27.6 57 27.8 C61 28 62 30 62 32 C62 34 61 36 57 36.2 C50 36.4 40 34.6 30 33.6 L10 34.4 L6 34.8 C5 35 4 34.4 4 33 Z"
      fill={WOOD}
      stroke={WOOD_DEEP}
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    <path d="M34 30.8 C42 30 50 29 57 29.4" stroke={WOOD_LIGHT} strokeWidth="1.2" fill="none" strokeLinecap="round" />
    <path d="M10 29.8 V34.2 M12.6 29.9 V34.1 M15.2 30 V34" stroke={WOOD_DEEP} strokeWidth="0.9" strokeLinecap="round" />
    <ellipse cx="4.6" cy="32" rx="2.2" ry="3.6" fill={WOOD} stroke={WOOD_DEEP} strokeWidth="1.1" />
  </g>
);

// A fielder's glove, open, its fingers up, with a ball in the pocket.
export const glove = (
  <g transform="rotate(12 32 32)">
    <path
      d="M16 52 C10 44 9 34 12 26 C13 22 17 22 18 26 L19 30 L19 14 C19 10 24 10 24 14 L25 28 L26 10 C26 6 31 6 31 10 L31.6 28 L33 12 C33 8 38 8 38 12 L37.4 30 L40 20 C41 16 46 17 45 21 L42 38 C41 46 36 52 30 54 C24 56 19 55 16 52 Z"
      fill={MITT_LIGHT}
      stroke={MITT_DEEP}
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    <path d="M12.6 27 C16 32 18 34 22 34" stroke={MITT_DEEP} strokeWidth="1" fill="none" strokeLinecap="round" />
    <path d="M24 16 L24.6 26 M30.8 12 L31 26 M37 14 L36.6 27" stroke={MITT} strokeWidth="1" strokeLinecap="round" />
    {baseball(32, 40, 8, 20, 1)}
  </g>
);

// Home plate, seen from above: five sides, white, on a little clay.
export const homePlate = (
  <>
    <ellipse cx="32" cy="34" rx="27" ry="20" fill={CLAY} stroke={CLAY_DEEP} strokeWidth="1.2" />
    <path d="M17 22 H47 V34 L32 47 L17 34 Z" fill={WHITE} stroke={HIDE_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M20 25 H44" stroke={HIDE_DEEP} strokeWidth="0.8" strokeLinecap="round" opacity="0.6" />
  </>
);

// A ticket to the game: ADMIT ONE, and a glint.
export const admitOne = (
  <g transform="rotate(-12 32 32)">
    <path
      d="M7 18 H57 A4 4 0 0 0 61 22 V42 A4 4 0 0 0 57 46 H7 A4 4 0 0 0 3 42 V22 A4 4 0 0 0 7 18 Z"
      fill={POPCORN}
      stroke={SEAT_DEEP}
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    <path d="M46 20 V44" stroke={SEAT} strokeWidth="1" strokeDasharray="2 1.6" />
    {words("ADMIT", 25, 30, 9, 30, SEAT_DEEP)}
    {words("ONE", 25, 40.6, 9, 20, KETCHUP_DEEP)}
    <circle cx="53.4" cy="32" r="3.6" fill={KETCHUP} stroke={KETCHUP_DEEP} strokeWidth="0.9" />
    <g className="gdb-twinkle">{glint(13, 14, 5, MUSTARD)}</g>
  </g>
);

// Cotton candy on its paper cone.
export const cottonCandy = (
  <>
    <path d="M27 36 L32 60 L37 36 Z" fill={POPCORN} stroke={PAPER_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M28.6 42 L35.4 40 M29.8 48 L34.4 46.6" stroke={SEAT} strokeWidth="1.2" strokeLinecap="round" />
    <path
      d="M22 38 C14 38 10 31 14 25 C12 17 20 11 27 14 C30 6 42 8 42 16 C50 15 54 24 49 30 C52 36 46 41 40 38 C37 41 26 41 22 38 Z"
      fill={CANDY_PINK}
      stroke="#b0587c"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path d="M30 20 C34 16 40 18 40 24 C36 22 33 24 32 28 C28 26 27 22 30 20 Z" fill={CANDY_BLUE} />
    <g className="gdb-twinkle">{glint(46, 14, 4.6, WHITE)}</g>
  </>
);

// A sparrow in a paper bag of peanuts: it calls "Get your peanuts!"
export const sparrowInPeanuts = (
  <>
    {peanut(22, 30, 0.5, -30)}
    {peanut(42, 29, 0.48, 26)}
    <path
      d="M25 22 C25 14 31 10 36 12 C41 14 42 20 40 26 Z"
      fill={SPARROW}
      stroke={SPARROW_DEEP}
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
    <ellipse cx="32" cy="27" rx="9" ry="7.4" fill={SPARROW} stroke={SPARROW_DEEP} strokeWidth="1.1" />
    <ellipse cx="33" cy="30" rx="5.4" ry="4.4" fill={POPCORN} />
    <path d="M28 16 C30 14 34 14 36 15.6" stroke={SPARROW_DEEP} strokeWidth="1.4" fill="none" strokeLinecap="round" />
    {eye(36.4, 20, 1.6)}
    <path d="M40 20.4 L46.4 22.4 L40.6 24.4 Z" fill={MUSTARD} stroke={MUSTARD_DEEP} strokeWidth="0.9" strokeLinejoin="round" />
    <path d="M10 34 L54 34 L50 60 L14 60 Z" fill={PAPER} stroke={PAPER_DEEP} strokeWidth="1.3" strokeLinejoin="round" />
    <path
      d="M10 34 L13 38.6 L16.6 34.4 L20 38.6 L24 34.4 L28 38.6 L32 34.4 L36 38.6 L40 34.4 L44 38.6 L48 34.4 L51.6 38.6 L54 34"
      stroke={PAPER_DEEP}
      strokeWidth="1"
      fill="none"
      strokeLinejoin="round"
    />
    {peanut(32, 49, 0.66, 0)}
  </>
);

// ---- The two by the maker's line ----

const LITTLE = placed(0.66, 2.6, -2.7);
export const littleRaccoon = runner(LITTLE, false);

export const littleSquirrel = squirrelThanks;

// ---- The small things that fall ----

export const small: ReactNode[] = [
  <g key="a">{baseball(32, 32, 26, 20, 2.4)}</g>,
  <g key="b">{peanut(32, 32, 2.4, 30)}</g>,
  <g key="c">{kernel(32, 32, 4)}</g>,
  <g key="d">
    <path d="M32 8 L56 32 L32 56 L8 32 Z" fill={CLAY} stroke={CLAY_DEEP} strokeWidth="2.4" strokeLinejoin="round" />
    <path d="M32 18 L46 32 L32 46 L18 32 Z" fill="none" stroke={WHITE} strokeWidth="3" strokeLinejoin="round" />
  </g>,
  <g key="e">{cap(30, 44, 1.6, KETCHUP, KETCHUP_DEEP)}</g>,
  <g key="f">
    <rect x="12" y="24" width="40" height="16" rx="3" transform="rotate(-20 32 32)" fill={SEAT} stroke={SEAT_DEEP} strokeWidth="2" />
  </g>,
  <g key="g">
    <path
      d="M10 40 L18 26 L26 40 L34 26 L42 40 L50 26"
      stroke={MUSTARD}
      strokeWidth="6"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </g>,
  <g key="h">{glint(32, 32, 28, MUSTARD)}</g>,
];
