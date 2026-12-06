import type { ReactNode } from "react";
import { EachFrame, eye, eyes, glint } from "../../drawing";

// A tortoise in a sun hat rolls across in a deckchair on wheels, and once in each pass it sends a paper plane off
// ahead of it. Calendar pages, paper planes, and other happy days fall, and a sloth naps on a paper plane. In the
// corner, a "Gone fishing" sign sways over a pond where a fish jumps. Beside "Thank you", the tortoise tips its sun hat.

const OLIVE = "#8a9a3a";
const OLIVE_DEEP = "#46521a";
const OLIVE_LIGHT = "#cbd88e";
const SKY = "#7cc4f0";
const SKY_DEEP = "#1f5a85";
const SKY_LIGHT = "#d6eefb";
const CORAL = "#f07a5f";
const CORAL_DEEP = "#a8402a";
const CORAL_LIGHT = "#ffd5c8";
const SUN = "#ffc94d";
const SUN_DEEP = "#a87400";
const SUN_LIGHT = "#fff0bf";
const CANVAS = "#fff8ea";
const WOOD = "#d39a5c";
const WOOD_DEEP = "#7a4d22";
const SHELL = "#a8692f";
const SHELL_DEEP = "#5c3714";
const SHELL_LIGHT = "#d39a55";
const BELLY = "#efe0a0";
const SKIN = "#a9bf6a";
const SKIN_DEEP = "#4f6024";
const STRAW = "#f1d58c";
const STRAW_DEEP = "#9c7a2e";
const TYRE = "#3a3a40";
const WATER = "#9ad6f2";
const WATER_DEEP = "#3a86b8";
const SLOTH = "#a58f72";
const SLOTH_DEEP = "#5e4a33";
const SLOTH_FACE = "#f2e3c6";
const PAPER = "#fffdf6";
const CHEEK = "#f6a28f";
const INK = "#2c2a33";
const WHITE = "#ffffff";

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, and each loop ends as it starts. A part
// turns about a point on itself, given in the drawing's own units: no part that turns sits in a moved group.
// - The deckchair rolls on the ground and does not rock (`rolls` in index.tsx). Its wheels are turned by `roll`
//   below, not by a style: a style would turn them at one rate, and the page's crossing is faster on a wider screen.
//   The tortoise nods about the foot of its neck, its feet swing about its hips in turn, and the golf flag flutters
//   on its pole. Once in each pass, while the chair is on a phone's or a computer's screen, the tortoise winds up and
//   throws its paper plane ahead, and the plane glides off. That move runs with the pass (`.go`, the page's 9 s
//   `strut` in styles.css), so its 9 s must stay the pass's. Until it is let go, the plane follows the hand round
//   the shoulder without turning, by the hand's own place at each of the arm's small steps, so it stays in the hand.
// - The corner: the sign swings on its hook. Once in each 7 s, a fish jumps out of the pond and back, and then
//   something nibbles: the quill float dips twice and rings spread on the water. The line stretches from the rod's
//   tip to the float, by the same steps.
// - Beside "Thank you", the tortoise lifts its hat off its head and puts it back, and blinks.
// - Falling: the paper planes bob as they glide, the cool sun turns a little, and the sleepy clock's "z" breathes.
const moves = (
  <style>{`@media (prefers-reduced-motion: no-preference) {
.rt-nod { transform-box: view-box; transform-origin: 56px 25px; animation: rt-nod 2.4s ease-in-out infinite }
.rt-kick { transform-box: view-box; transform-origin: 97px 40px; animation: rt-kick 1.4s ease-in-out infinite }
.rt-kick-late { animation-delay: -0.7s }
.rt-flutter { transform-box: view-box; transform-origin: 27.6px -1px; animation: rt-flutter 0.6s ease-in-out infinite }
.rt-throw { transform-box: view-box; transform-origin: 70px 28px }
.rt-plane { transform-box: view-box }
.go .rt-throw { animation: rt-throw 9s linear both }
.go .rt-plane { animation: rt-plane 9s linear both }
.rt-sway { transform-box: view-box; transform-origin: 34px 12.6px; animation: rt-sway 4s ease-in-out infinite }
.rt-fish { transform-box: view-box; transform-origin: 40px 60px; animation: rt-fish 7s ease-in-out infinite }
.rt-float { transform-box: view-box; animation: rt-float 7s ease-in-out infinite }
.rt-line { transform-box: view-box; transform-origin: 59.5px 38px; animation: rt-line 7s ease-in-out infinite }
.rt-ripple { transform-box: fill-box; transform-origin: 50% 50%; animation: rt-ripple 7s ease-out infinite }
.rt-ripple-late { animation-name: rt-ripple-late }
.rt-splash { transform-box: fill-box; transform-origin: 50% 50%; animation: rt-splash 7s ease-out infinite }
.rt-splash-in { animation-name: rt-splash-in }
.rt-tip { transform-box: view-box; transform-origin: 45px 35px; animation: rt-tip 5s ease-in-out infinite }
.rt-blink { transform-box: fill-box; transform-origin: 50% 50%; animation: rt-blink 5s ease-in-out infinite }
.rt-glide { transform-box: view-box; animation: rt-glide 2.6s ease-in-out infinite }
.rt-spin { transform-box: fill-box; transform-origin: 50% 50%; animation: rt-spin 6s ease-in-out infinite }
.rt-breathe { transform-box: fill-box; transform-origin: 0% 100%; animation: rt-breathe 3s ease-in-out infinite }
}
@keyframes rt-nod { 0%, 100% { transform: none } 50% { transform: rotate(-4deg) } }
@keyframes rt-kick { 0%, 100% { transform: none } 50% { transform: rotate(-14deg) } }
@keyframes rt-flutter { 0%, 100% { transform: none } 50% { transform: scaleX(0.86) } }
@keyframes rt-throw { 0%, 44%, 56%, 100% { transform: rotate(0deg) } 45% { transform: rotate(-14deg) } 46% { transform: rotate(-28deg) } 47% { transform: rotate(-40deg) } 47.5% { transform: rotate(-25deg) } 48% { transform: rotate(-9deg) } 48.5% { transform: rotate(5deg) } 49% { transform: rotate(14deg) } 52% { transform: rotate(6deg) } }
@keyframes rt-plane { 0%, 44%, 100% { transform: translate(0px, 0px); opacity: 1 } 45% { transform: translate(-1.88px, -3.33px); opacity: 1 } 46% { transform: translate(-4.51px, -6.11px); opacity: 1 } 47% { transform: translate(-7.25px, -7.92px); opacity: 1 } 47.5% { transform: translate(-3.89px, -5.57px); opacity: 1 } 48% { transform: translate(-1.12px, -2.19px); opacity: 1 } 48.5% { transform: translate(0.47px, 1.29px); opacity: 1 } 49% { transform: translate(1.02px, 3.69px); opacity: 1 } 51% { transform: translate(14px, -2px); opacity: 1 } 53% { transform: translate(32px, -10px); opacity: 1 } 56%, 96% { transform: translate(58px, -18px); opacity: 0 } 98% { transform: translate(0px, 0px); opacity: 0 } }
@keyframes rt-sway { 0%, 100% { transform: rotate(-3deg) } 50% { transform: rotate(3deg) } }
@keyframes rt-fish { 0%, 14%, 36%, 100% { transform: translate(0px, -3.4px) rotate(-40deg); opacity: 0 } 16% { transform: translate(0px, -6px) rotate(-40deg); opacity: 1 } 25% { transform: translate(6px, -14px) rotate(0deg); opacity: 1 } 33% { transform: translate(11px, -4px) rotate(45deg); opacity: 1 } 35% { transform: translate(12px, -2px) rotate(40deg); opacity: 0 } }
@keyframes rt-float { 0%, 58%, 63%, 67%, 72%, 100% { transform: none } 60%, 69% { transform: translateY(1.8px) } }
@keyframes rt-line { 0%, 58%, 63%, 67%, 72%, 100% { transform: none } 60%, 69% { transform: scaleY(1.1169) } }
@keyframes rt-ripple { 0%, 59%, 100% { transform: scale(0.3); opacity: 0 } 61% { transform: scale(0.5); opacity: 0.9 } 66% { transform: scale(1); opacity: 0 } }
@keyframes rt-ripple-late { 0%, 68%, 100% { transform: scale(0.3); opacity: 0 } 70% { transform: scale(0.5); opacity: 0.9 } 75% { transform: scale(1); opacity: 0 } }
@keyframes rt-splash { 0%, 14%, 100% { transform: scale(0.3); opacity: 0 } 16% { transform: scale(0.6); opacity: 0.9 } 20% { transform: scale(1); opacity: 0 } }
@keyframes rt-splash-in { 0%, 33%, 100% { transform: scale(0.3); opacity: 0 } 34.5% { transform: scale(0.6); opacity: 0.9 } 38% { transform: scale(1); opacity: 0 } }
@keyframes rt-tip { 0%, 40%, 82%, 100% { transform: none } 52%, 70% { transform: rotate(20deg) } 61% { transform: rotate(17deg) } }
@keyframes rt-blink { 0%, 22%, 26%, 100% { transform: none } 24% { transform: scaleY(0.1) } }
@keyframes rt-glide { 0%, 100% { transform: none } 50% { transform: translateY(-3px) } }
@keyframes rt-spin { 0%, 100% { transform: none } 50% { transform: rotate(22.5deg) } }
@keyframes rt-breathe { 0%, 100% { transform: none } 50% { transform: scale(0.8) } }`}</style>
);

// ---- Shapes the look draws more than once ----

// A limb: a round-ended stroke with an outline, from `d`.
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

// A paper plane seen from the side, its nose at (x, y), `s` 1 about 24 long, pointing right.
const plane = (x: number, y: number, s: number, top: string, under: string, edge: string) => {
  const at = (dx: number, dy: number) => `${+(x + dx * s).toFixed(2)} ${+(y + dy * s).toFixed(2)}`;
  return (
    <>
      <path d={`M${at(0, 0)} L${at(-24, -8)} L${at(-18, 1)} Z`} fill={top} stroke={edge} strokeWidth={0.7 * s} strokeLinejoin="round" />
      <path d={`M${at(0, 0)} L${at(-18, 1)} L${at(-21, 6)} Z`} fill={under} stroke={edge} strokeWidth={0.7 * s} strokeLinejoin="round" />
      <path d={`M${at(0, 0)} L${at(-18, 1)}`} stroke={edge} strokeWidth={0.5 * s} strokeLinecap="round" />
    </>
  );
};

// A straw sun hat about its brim's middle (x, y), `s` 1 about 30 wide, with a coral band and a bow at the back.
const sunHat = (x: number, y: number, s: number) => {
  const at = (dx: number, dy: number) => `${+(x + dx * s).toFixed(2)} ${+(y + dy * s).toFixed(2)}`;
  return (
    <>
      <ellipse cx={x} cy={y} rx={15 * s} ry={3.6 * s} fill={STRAW} stroke={STRAW_DEEP} strokeWidth={0.8 * s} />
      <path d={`M${at(-8.4, 0)} C${at(-8.4, -9)} ${at(8.4, -9)} ${at(8.4, 0)} Z`} fill={STRAW} stroke={STRAW_DEEP} strokeWidth={0.8 * s} />
      <path
        d={`M${at(-8.2, -1.6)} C${at(-4, 0.2)} ${at(4, 0.2)} ${at(8.2, -1.6)} L${at(8.3, -0.2)} C${at(4, 1.6)} ${at(-4, 1.6)} ${at(-8.3, -0.2)} Z`}
        fill={CORAL}
      />
      <path
        d={`M${at(-8.2, -1)} L${at(-11.6, 1.6)} L${at(-10.4, -1.6)} Z`}
        fill={CORAL}
        stroke={CORAL_DEEP}
        strokeWidth={0.5 * s}
        strokeLinejoin="round"
      />
      <path
        d={`M${at(-11.4, 1.2)} C${at(-5, 2.8)} ${at(5, 2.8)} ${at(11.4, 1.2)}`}
        stroke={STRAW_DEEP}
        strokeWidth={0.5 * s}
        fill="none"
        opacity="0.6"
      />
      <path
        d={`M${at(-4.4, -4.8)} C${at(-1.4, -6)} ${at(1.4, -6)} ${at(4.4, -4.8)}`}
        stroke={STRAW_DEEP}
        strokeWidth={0.5 * s}
        fill="none"
        opacity="0.6"
      />
    </>
  );
};

// A sun about (x, y), `r` across its middle, with rays.
const sun = (x: number, y: number, r: number) => (
  <>
    {[0, 45, 90, 135, 180, 225, 270, 315].map((degrees) => {
      const turn = (degrees * Math.PI) / 180;
      const [from, to] = [r * 1.25, r * 1.7];
      return (
        <path
          key={degrees}
          d={`M${+(x + Math.cos(turn) * from).toFixed(2)} ${+(y + Math.sin(turn) * from).toFixed(2)} L${+(x + Math.cos(turn) * to).toFixed(2)} ${+(y + Math.sin(turn) * to).toFixed(2)}`}
          stroke={SUN_DEEP}
          strokeWidth={r * 0.28}
          strokeLinecap="round"
        />
      );
    })}
    <circle cx={x} cy={y} r={r} fill={SUN} stroke={SUN_DEEP} strokeWidth={r * 0.1} />
  </>
);

// A tear-off calendar page, 40 wide and 44 high from (12, 10), with its rings, a coral top, and a torn foot.
const page = (inside: ReactNode) => (
  <>
    <path
      d="M12 10 H52 V52 L48 55 L44 52 L40 55 L36 52 L32 55 L28 52 L24 55 L20 52 L16 55 L12 52 Z"
      fill={PAPER}
      stroke={INK}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <rect x="12" y="10" width="40" height="11" fill={CORAL} stroke={INK} strokeWidth="1.2" />
    <circle cx="22" cy="15.5" r="2" fill={PAPER} stroke={CORAL_DEEP} strokeWidth="0.8" />
    <circle cx="42" cy="15.5" r="2" fill={PAPER} stroke={CORAL_DEEP} strokeWidth="0.8" />
    {inside}
  </>
);

// An alarm clock about (x, y), the middle of its face, `r` its face's size: two bells, a handle, and its legs.
const alarmClock = (x: number, y: number, r: number, face: ReactNode) => {
  const at = (dx: number, dy: number) => `${+(x + dx * r).toFixed(2)} ${+(y + dy * r).toFixed(2)}`;
  return (
    <>
      {limb(`M${at(-0.62, 0.86)} L${at(-0.86, 1.2)} M${at(0.62, 0.86)} L${at(0.86, 1.2)}`, 0.16 * r, SKY_DEEP, INK)}
      <path d={`M${at(-0.98, -0.86)} A${1.06 * r} ${1.06 * r} 0 0 1 ${at(0.98, -0.86)}`} stroke={INK} strokeWidth={0.14 * r} fill="none" />
      <path
        d={`M${at(-1.08, -0.56)} A${0.52 * r} ${0.52 * r} 0 0 1 ${at(-0.36, -1.12)} Z`}
        fill={SUN}
        stroke={INK}
        strokeWidth={0.08 * r}
        strokeLinejoin="round"
      />
      <path
        d={`M${at(0.36, -1.12)} A${0.52 * r} ${0.52 * r} 0 0 1 ${at(1.08, -0.56)} Z`}
        fill={SUN}
        stroke={INK}
        strokeWidth={0.08 * r}
        strokeLinejoin="round"
      />
      <circle cx={x} cy={y} r={r * 1.18} fill={SKY} stroke={INK} strokeWidth={0.1 * r} />
      <circle cx={x} cy={y} r={r * 0.92} fill={WHITE} stroke={SKY_DEEP} strokeWidth={0.06 * r} />
      {face}
    </>
  );
};

// ---- The tortoise in its deckchair: the crosser ----

// The drawing's own units run from x 0 to 172 and y -8 to 72: the chair rolls right, its wheels on the ground at y 70.
export const CHAIR_BOX = "0 -8 172 80";

// The wheels turn as far as the chair has rolled, so they never skid. Each frame of a crossing, a wheel is turned by
// the ground its middle has covered on the screen, read from its rim's box (a box keeps the page's moves, where
// Safari's getScreenCTM has lost them). The page's crossing takes 9 s on every screen, so it is faster on a wider one,
// and a style's one rate would skid on all but one width. The rim is the wheel's outer edge, where it meets the
// ground; it stays out of the part that turns, so its box stays round.
const roll = (group: SVGGElement) => {
  const wheels = [...group.querySelectorAll<SVGGElement>(".rt-wheel")].map((wheel) => ({
    wheel,
    rim: wheel.previousElementSibling as SVGCircleElement,
  }));
  return () => {
    for (const { wheel, rim } of wheels) {
      const { left, width, height } = rim.getBoundingClientRect();
      if (!height) continue;
      const degrees = ((left + width / 2) / (height / 2)) * (180 / Math.PI);
      wheel.setAttribute("transform", `rotate(${degrees.toFixed(2)} ${rim.cx.baseVal.value} ${rim.cy.baseVal.value})`);
    }
  };
};

// A wheel about (x, y), `r` to the outside of its tyre: a coral rim with six spokes and a sun-yellow hub.
const wheel = (x: number, y: number, r: number, near: boolean) => (
  <>
    <circle className="rt-rim" cx={x} cy={y} r={r} fill="none" />
    <g className="rt-wheel">
      <circle cx={x} cy={y} r={r - 1.2} fill={near ? CANVAS : SUN_LIGHT} stroke={TYRE} strokeWidth="2.4" />
      <circle cx={x} cy={y} r={r - 3} fill="none" stroke={near ? CORAL : CORAL_DEEP} strokeWidth="1.2" />
      {[0, 60, 120].map((turn) => (
        <path
          key={turn}
          d={`M${x - (r - 3)} ${y} H${x + (r - 3)}`}
          stroke={near ? CORAL : CORAL_DEEP}
          strokeWidth="1.3"
          strokeLinecap="round"
          transform={`rotate(${turn} ${x} ${y})`}
        />
      ))}
      <circle cx={x} cy={y} r={r * 0.22} fill={SUN} stroke={SUN_DEEP} strokeWidth="0.8" />
      {near && <circle cx={x - (r - 3) * 0.7} cy={y} r="1" fill={CORAL_DEEP} />}
    </g>
  </>
);

// The deckchair: a wooden frame on a plank with four wheels, and a striped canvas from the top bar (38, 14) that
// sags to the front bar (114, 42).
const SLING = "M38 14 Q62 56 114 42";
const chairBack = (
  <>
    {limb("M27.4 -3 L34 53", 1, WHITE, WOOD_DEEP)}
    <g className="rt-flutter">
      <path d="M27.6 -6 L10 -1.6 L28.2 2.6 Z" fill={CORAL} stroke={CORAL_DEEP} strokeWidth="0.8" strokeLinejoin="round" />
      <circle cx="22" cy="-1.6" r="1.6" fill={SUN} />
    </g>
    {wheel(47, 58, 12, false)}
    {wheel(132, 62, 8, false)}
    {limb("M36 52.6 L134 55.4", 3.4, WOOD, WOOD_DEEP)}
    {limb("M52 53 L38 14", 3, WOOD, WOOD_DEEP)}
    {limb("M110 54 L114 42", 3, WOOD, WOOD_DEEP)}
    <path d={SLING} stroke={CORAL_DEEP} strokeWidth="12.4" fill="none" strokeLinecap="round" />
    <path d={SLING} stroke={CORAL} strokeWidth="11" fill="none" strokeLinecap="round" />
    <path d={SLING} stroke={CANVAS} strokeWidth="6.6" fill="none" strokeLinecap="round" />
    <path d={SLING} stroke={CORAL} strokeWidth="2.4" fill="none" />
  </>
);

// The tortoise lies back in the canvas: its shell's dome against it and its belly up, its head out at the top end.
const shell = (
  <>
    <path d="M52 21 C44 30 50 48 70 51 C86 53 98 46 99 38 Z" fill={SHELL} stroke={SHELL_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path
      d="M56 30 L64 27 L70 33 L66 40 L58 39 Z M70 33 L80 32 L84 39 L78 45 L66 40 Z M84 39 L92 37 L94 42 L88 47 L78 45 Z"
      fill={SHELL_LIGHT}
      stroke={SHELL_DEEP}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    <path d="M52 21 L99 38 L97.4 41.6 L50.6 24.4 Z" fill={BELLY} stroke={SHELL_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <path d="M64 25.4 L63 28.6 M76 29.8 L75 33 M88 34 L87 37.4" stroke={SHELL_DEEP} strokeWidth="0.7" strokeLinecap="round" />
  </>
);

// Its head on its neck, the neck's foot at (56, 25) in the shell: sunglasses, a smile, and the sun hat.
const head = (
  <g className="rt-nod">
    {limb("M55 26 C57 20 59 16 62 13", 6.4, SKIN, SKIN_DEEP)}
    <ellipse cx="66" cy="10" rx="9" ry="7.2" fill={SKIN} stroke={SKIN_DEEP} strokeWidth="1.1" />
    <circle cx="74.2" cy="11" r="0.7" fill={SKIN_DEEP} />
    <path d="M67.6 14.2 Q71 16.4 74 13.6" stroke={INK} strokeWidth="1" fill="none" strokeLinecap="round" />
    <circle cx="66.4" cy="13.6" r="1.6" fill={CHEEK} opacity="0.8" />
    <path d="M63.4 8.4 H75" stroke={INK} strokeWidth="0.9" strokeLinecap="round" />
    <path d="M66 8 h4.8 v1.4 a2.4 2.4 0 0 1 -4.8 0 Z" fill={INK} />
    <path d="M71.6 8 h3.6 v1.4 a1.8 2.2 0 0 1 -3.6 0 Z" fill={INK} />
    <path d="M67.2 8.8 l1.4 0" stroke={WHITE} strokeWidth="0.6" strokeLinecap="round" />
    <g transform="rotate(-8 65 3.4)">{sunHat(65, 3.4, 0.86)}</g>
  </g>
);

// Its feet hang over the front bar and swing, each about its hip at (97, 40).
const foot = (className: string, fur: string) => (
  <g className={`rt-kick ${className}`}>
    {limb("M96 40 C102 41 106 43 108 48", 5, fur, SKIN_DEEP)}
    <ellipse cx="109" cy="49.4" rx="3.6" ry="2.4" fill={fur} stroke={SKIN_DEEP} strokeWidth="0.9" transform="rotate(20 109 49.4)" />
  </g>
);

// The arm that throws, its shoulder at (70, 28), and the paper plane in its hand.
const arm = <g className="rt-throw">{limb("M70 28 C75 25 80 23 85 22", 5, SKIN, SKIN_DEEP)}</g>;
const thrown = <g className="rt-plane">{plane(99, 21, 0.62, WHITE, SKY_LIGHT, SKY_DEEP)}</g>;

export const chair = (
  <>
    {moves}
    <EachFrame frame={roll}>
      {chairBack}
      {foot("rt-kick-late", "#8fa458")}
      {shell}
      {head}
      {limb("M44 31.6 L118 33", 2.8, WOOD, WOOD_DEEP)}
      <path d="M115 30.6 a3 3 0 0 1 6 0 Z" fill={SUN} stroke={SUN_DEEP} strokeWidth="0.7" />
      {foot("", SKIN)}
      {thrown}
      {arm}
      {limb("M42 58 L46 53.4", 2.2, WOOD, WOOD_DEEP)}
      {limb("M128 62 L126 55.6", 2.2, WOOD, WOOD_DEEP)}
      {wheel(42, 58, 12, true)}
      {wheel(128, 62, 8, true)}
    </EachFrame>
  </>
);

// ---- The "Gone fishing" sign in the corner ----

const GONE_FISHING = (
  <>
    {words("GONE", 34, 26.4, 7.4, 17, INK)}
    {words("FISHING", 34, 34.4, 7, 25, SKY_DEEP)}
  </>
);

export const goneFishing = (
  <>
    {moves}
    <path d="M0.5 63.5 V57 Q8 52.6 20 54 Q30 55 34 58.4 H63.5 V63.5 Z" fill={OLIVE} stroke={OLIVE_DEEP} strokeWidth="1" />
    <path
      d="M3 55.6 l1 -3 l1 3 M12 54 l1 -3.4 l1 3.4 M24 55 l1 -3 l1 3"
      stroke={OLIVE_DEEP}
      strokeWidth="0.8"
      fill="none"
      strokeLinecap="round"
    />
    <ellipse cx="47" cy="59" rx="16" ry="4.2" fill={WATER} stroke={WATER_DEEP} strokeWidth="0.9" />
    <path d="M38 58.6 h5 M50 60.4 h4" stroke={WHITE} strokeWidth="0.8" strokeLinecap="round" opacity="0.8" />
    <rect x="6.6" y="9" width="4.2" height="47" rx="1" fill={WOOD} stroke={WOOD_DEEP} strokeWidth="0.9" />
    <rect x="4.4" y="9.4" width="46" height="3.4" rx="1.2" fill={WOOD} stroke={WOOD_DEEP} strokeWidth="0.9" />
    <path d="M10.8 17 L17 12.8" stroke={WOOD_DEEP} strokeWidth="1.6" strokeLinecap="round" />
    <g className="rt-sway">
      <path d="M34 12.6 L21 19.2 M34 12.6 L47 19.2" stroke={WOOD_DEEP} strokeWidth="0.8" fill="none" />
      <rect
        className="rt-sign"
        x="18.6"
        y="18.4"
        width="30.8"
        height="19.6"
        rx="2.2"
        fill={SUN_LIGHT}
        stroke={WOOD_DEEP}
        strokeWidth="1.1"
      />
      {GONE_FISHING}
      <circle cx="34" cy="12.6" r="1" fill={INK} />
    </g>
    <g className="rt-fish" opacity="0">
      <path
        d="M36 60 C37.6 57.6 42 57.6 44 60 C42 62.4 37.6 62.4 36 60 Z M36.4 60 L33.2 57.8 L33.4 62.2 Z"
        fill={SUN}
        stroke={SUN_DEEP}
        strokeWidth="0.7"
        strokeLinejoin="round"
      />
      <circle cx="41.6" cy="59.4" r="0.6" fill={INK} />
    </g>
    <ellipse className="rt-splash" cx="40" cy="59.4" rx="5" ry="1.4" fill="none" stroke={WHITE} strokeWidth="0.8" opacity="0" />
    <ellipse
      className="rt-splash rt-splash-in"
      cx="52"
      cy="59.4"
      rx="5"
      ry="1.4"
      fill="none"
      stroke={WHITE}
      strokeWidth="0.8"
      opacity="0"
    />
    {limb("M2 61 L59.5 38", 1, WOOD, WOOD_DEEP)}
    <path
      d="M18 55 L20 47.4 M20 47.4 L18.4 44 M20 47.4 L22.6 44.6"
      stroke={WOOD_DEEP}
      strokeWidth="1.3"
      fill="none"
      strokeLinecap="round"
    />
    <path className="rt-line" d="M59.5 38 V53.4" stroke={INK} strokeWidth="0.45" />
    <ellipse className="rt-ripple" cx="59.5" cy="57.4" rx="4" ry="1.2" fill="none" stroke={WHITE} strokeWidth="0.7" opacity="0" />
    <ellipse
      className="rt-ripple rt-ripple-late"
      cx="59.5"
      cy="57.4"
      rx="4"
      ry="1.2"
      fill="none"
      stroke={WHITE}
      strokeWidth="0.7"
      opacity="0"
    />
    <g className="rt-float">
      <ellipse cx="59.5" cy="56.2" rx="0.9" ry="3" fill={CANVAS} stroke={WOOD_DEEP} strokeWidth="0.5" />
      <path d="M58.6 55.4 A0.9 2.2 0 0 1 60.4 55.4 Z" fill={SUN} stroke={WOOD_DEEP} strokeWidth="0.4" />
    </g>
  </>
);

// ---- The tortoise in its sun hat, beside "Thank you" ----

// A tortoise standing up, seen from the front: its shell behind it, its belly, its feet on the ground at y 62.
const standing = (left: ReactNode) => (
  <>
    <ellipse cx="32" cy="43" rx="17" ry="16.4" fill={SHELL} stroke={SHELL_DEEP} strokeWidth="1.2" />
    <path d="M16.4 36 L22 40 M47.6 36 L42 40 M17 50 L23 48 M47 50 L41 48" stroke={SHELL_DEEP} strokeWidth="1" strokeLinecap="round" />
    {limb("M25 56 L23.4 60.6", 5, SKIN, SKIN_DEEP)}
    {limb("M39 56 L40.6 60.6", 5, SKIN, SKIN_DEEP)}
    <ellipse cx="22.6" cy="61.6" rx="4" ry="1.8" fill={SKIN} stroke={SKIN_DEEP} strokeWidth="0.9" />
    <ellipse cx="41.4" cy="61.6" rx="4" ry="1.8" fill={SKIN} stroke={SKIN_DEEP} strokeWidth="0.9" />
    <ellipse cx="32" cy="44" rx="11.4" ry="13.6" fill={BELLY} stroke={SHELL_DEEP} strokeWidth="1" />
    <path d="M21 39 Q32 41.6 43 39 M20.8 48 Q32 50.6 43.2 48" stroke={SHELL_DEEP} strokeWidth="0.8" fill="none" />
    {left}
    {limb("M28.6 31 C29.4 28 30 27 32 26.4", 7, SKIN, SKIN_DEEP)}
    <circle cx="32" cy="21" r="9.4" fill={SKIN} stroke={SKIN_DEEP} strokeWidth="1.1" />
    <g className="rt-blink">{eyes(28.2, 35.8, 20.6, 1.8)}</g>
    <path d="M27.6 25 Q32 28.4 36.4 25" stroke={INK} strokeWidth="1.1" fill="none" strokeLinecap="round" />
    <circle cx="25.4" cy="24.4" r="1.8" fill={CHEEK} opacity="0.8" />
    <circle cx="38.6" cy="24.4" r="1.8" fill={CHEEK} opacity="0.8" />
  </>
);

// The arm that tips the hat: its shoulder at (45, 35), its hand on the hat's brim. Hat and hand turn together.
export const tortoiseThanks = (
  <>
    {moves}
    {standing(
      <>
        {limb("M20 36 C16 40 16 45 19 48", 4.4, SKIN, SKIN_DEEP)}
        <g transform="rotate(-24 22 50)">{plane(29, 50, 0.4, WHITE, SKY_LIGHT, SKY_DEEP)}</g>
      </>,
    )}
    <g className="rt-tip">
      {sunHat(32, 13, 1)}
      {limb("M45 35 C49 30 50 22 47.6 15.2", 4.4, SKIN, SKIN_DEEP)}
      <circle cx="47.4" cy="14.6" r="2.4" fill={SKIN} stroke={SKIN_DEEP} strokeWidth="0.9" />
    </g>
  </>
);

// After a reply: the tortoise holds up a wooden sign by its bottom edge, with both hands.
const sign = (lines: ReactNode) => (
  <>
    {moves}
    {limb("M14 46 C11 40 12 34 15 28", 3.4, SKIN, SKIN_DEEP)}
    {limb("M50 46 C53 40 52 34 49 28", 3.4, SKIN, SKIN_DEEP)}
    <rect className="rt-sign" x="5" y="3" width="54" height="24.6" rx="3" fill={SUN_LIGHT} stroke={WOOD_DEEP} strokeWidth="1.3" />
    <path d="M9 6.8 H55" stroke={CORAL} strokeWidth="1.2" strokeLinecap="round" />
    {lines}
    <circle className="rt-sign-hand" cx="15" cy="27.6" r="2.4" fill={SKIN} stroke={SKIN_DEEP} strokeWidth="0.9" />
    <circle className="rt-sign-hand" cx="49" cy="27.6" r="2.4" fill={SKIN} stroke={SKIN_DEEP} strokeWidth="0.9" />
    <ellipse cx="32" cy="51" rx="14" ry="11" fill={SHELL} stroke={SHELL_DEEP} strokeWidth="1.1" />
    <ellipse cx="32" cy="52" rx="9.4" ry="9" fill={BELLY} stroke={SHELL_DEEP} strokeWidth="0.9" />
    <circle cx="32" cy="37" r="7.4" fill={SKIN} stroke={SKIN_DEEP} strokeWidth="1" />
    {eyes(29, 35, 36.6, 1.4)}
    <path d="M29 40 Q32 42.2 35 40" stroke={INK} strokeWidth="0.9" fill="none" strokeLinecap="round" />
    <g transform="translate(0 0)">{sunHat(32, 31, 0.7)}</g>
    <ellipse cx="25" cy="62" rx="3.4" ry="1.6" fill={SKIN} stroke={SKIN_DEEP} strokeWidth="0.8" />
    <ellipse cx="39" cy="62" rx="3.4" ry="1.6" fill={SKIN} stroke={SKIN_DEEP} strokeWidth="0.8" />
  </>
);
export const seeYouThere = sign(
  <>
    {words("SEE YOU", 32, 14.4, 7.6, 30, INK)}
    {words("THERE!", 32, 22.6, 7.8, 28, SKY_DEEP)}
  </>,
);
export const missYou = sign(
  <>
    {words("WE'LL", 32, 14.4, 7.6, 22, INK)}
    {words("MISS YOU", 32, 22.6, 7.8, 38, SKY_DEEP)}
  </>,
);

// ---- The link's picture and the email's: the tortoise naps in its deckchair, and the alarm clock rings ----

// The clock stands on the sand, its feet at y 55.2 about x 52. The hat turns about its brim's back (15, 10).
export const napping = (
  <>
    <circle cx="54" cy="10" r="5.6" fill={SUN} stroke={SUN_DEEP} strokeWidth="0.8" />
    <path d="M0 54 Q32 50 64 54 V64 H0 Z" fill={SUN_LIGHT} stroke={SUN_DEEP} strokeWidth="0.8" />
    {limb("M10 56 L18 16 M40 56 L42 40 M14 46 L44 44", 2.4, WOOD, WOOD_DEEP)}
    <path d="M18 16 Q30 50 44 40" stroke={CORAL_DEEP} strokeWidth="8.4" fill="none" strokeLinecap="round" />
    <path d="M18 16 Q30 50 44 40" stroke={CORAL} strokeWidth="7.2" fill="none" strokeLinecap="round" />
    <path d="M18 16 Q30 50 44 40" stroke={CANVAS} strokeWidth="4.2" fill="none" strokeLinecap="round" />
    <path d="M18 16 Q30 50 44 40" stroke={CORAL} strokeWidth="1.6" fill="none" />
    <path d="M21 18 C17 26 22 38 32 40 C40 41.6 46 38 46 33 Z" fill={SHELL} stroke={SHELL_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <path d="M21 18 L46 33 L45 35.2 L20 20.4 Z" fill={BELLY} stroke={SHELL_DEEP} strokeWidth="0.8" strokeLinejoin="round" />
    {limb("M44 34 C48 35 50 38 50 41", 3.4, SKIN, SKIN_DEEP)}
    {limb("M23 20 C24 16 25 14 27 12", 4.4, SKIN, SKIN_DEEP)}
    <ellipse cx="29" cy="10" rx="6.4" ry="5.2" fill={SKIN} stroke={SKIN_DEEP} strokeWidth="0.9" />
    <path d="M30 9.6 q1.4 1 2.8 0" stroke={INK} strokeWidth="0.8" fill="none" strokeLinecap="round" />
    <path d="M30.4 12.8 Q32.4 14 34.4 12.2" stroke={INK} strokeWidth="0.8" fill="none" strokeLinecap="round" />
    <circle cx="29.4" cy="12.6" r="1.1" fill={CHEEK} opacity="0.8" />
    <g className="rt-pic-hat">
      <g transform="rotate(-14 24 8)">{sunHat(24, 8, 0.62)}</g>
    </g>
    {limb("M30 30 C35 28 38 28 41 30", 3.4, SKIN, SKIN_DEEP)}
    <g className="rt-pic-clock">
      {alarmClock(52, 49, 5.2, <path d="M52 49 V45.6 M52 49 L54.6 50.4" stroke={INK} strokeWidth="0.8" strokeLinecap="round" />)}
    </g>
    <g className="rt-pic-z">
      <path
        d="M38 14 h4 l-4 4.4 h4 M44 6 h3 l-3 3.4 h3"
        stroke={SKY_DEEP}
        strokeWidth="1.2"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  </>
);

// ---- What falls ----

export const calendarMonday = page(
  <>
    {words("MON", 32, 41, 14, 26, INK)}
    <path d="M18 27 L46 49 M46 27 L18 49" stroke={CORAL_DEEP} strokeWidth="3" strokeLinecap="round" />
  </>,
);

export const calendarSaturday = page(
  <>
    {words("SAT", 32, 41, 14, 24, SKY_DEEP)}
    <path d="M22 45 Q32 50 42 45" stroke={CORAL} strokeWidth="2" fill="none" strokeLinecap="round" />
  </>,
);

export const calendarSunny = page(<g transform="translate(0 2)">{sun(32, 34, 7)}</g>);

export const skyPlane = <g className="rt-glide">{plane(58, 30, 2.1, SKY_LIGHT, SKY, SKY_DEEP)}</g>;
export const coralPlane = (
  <g className="rt-glide">
    <path
      d="M6 50 C14 58 22 40 14 38 C8 37 10 48 22 44"
      stroke={CORAL_DEEP}
      strokeWidth="1.4"
      strokeDasharray="2.6 2.6"
      fill="none"
      strokeLinecap="round"
    />
    {plane(58, 26, 1.7, CORAL_LIGHT, CORAL, CORAL_DEEP)}
  </g>
);
export const paperPlane = <g className="rt-glide">{plane(58, 32, 2, WHITE, SUN_LIGHT, SUN_DEEP)}</g>;

export const sleepyClock = (
  <>
    {alarmClock(
      28,
      38,
      14,
      <>
        <path d="M20 35 q3 3 6 0 M30 35 q3 3 6 0" stroke={INK} strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <path d="M24 43 q4 2.6 8 0" stroke={INK} strokeWidth="1.4" fill="none" strokeLinecap="round" />
      </>,
    )}
    <g className="rt-breathe">
      <path
        d="M46 12 h7 l-7 8 h7 M54 3 h5 l-5 5.6 h5"
        stroke={SKY_DEEP}
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  </>
);

export const fallingHat = <g transform="rotate(-10 32 34)">{sunHat(32, 38, 1.9)}</g>;

export const golfFlag = (
  <>
    <ellipse cx="32" cy="50" rx="24" ry="8" fill={OLIVE_LIGHT} stroke={OLIVE_DEEP} strokeWidth="1.2" />
    <ellipse cx="34" cy="50" rx="4" ry="1.6" fill={OLIVE_DEEP} />
    {limb("M34 50 L34 8", 1.2, WHITE, INK)}
    <path d="M34.6 8 L54 15 L34.6 22 Z" fill={CORAL} stroke={CORAL_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <circle cx="18" cy="48" r="5" fill={WHITE} stroke={INK} strokeWidth="1" />
    <path d="M16 46.6 h0.1 M19 46 h0.1 M17.4 49 h0.1 M20.4 49.2 h0.1" stroke={INK} strokeWidth="1" strokeLinecap="round" opacity="0.5" />
  </>
);

export const coolSun = (
  <>
    <g className="rt-spin">{sun(32, 32, 16)}</g>
    <path d="M18 29 H46" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
    <path d="M19 28.6 h11 v2.6 a5.5 5 0 0 1 -11 0 Z M34 28.6 h11 v2.6 a5.5 5 0 0 1 -11 0 Z" fill={INK} />
    <path d="M21.6 30 l3 0 M36.6 30 l3 0" stroke={WHITE} strokeWidth="1" strokeLinecap="round" />
    <path d="M25 39 Q32 44 39 39" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" />
  </>
);

export const postcard = (
  <>
    <rect x="6" y="14" width="52" height="36" rx="2" fill={PAPER} stroke={INK} strokeWidth="1.2" transform="rotate(-6 32 32)" />
    <g transform="rotate(-6 32 32)">
      <rect x="44" y="18" width="10" height="12" fill={SKY} stroke={SKY_DEEP} strokeWidth="1" strokeDasharray="1.4 1" />
      <circle cx="49" cy="23" r="2.4" fill={SUN} />
      <path d="M33 22 V46" stroke={INK} strokeWidth="0.8" opacity="0.5" />
      <path d="M36 36 H54 M36 41 H54 M36 46 H50" stroke={SKY_DEEP} strokeWidth="1" strokeLinecap="round" />
      <path
        d="M10 30 C14 26 18 34 22 30 C26 26 28 32 30 30 M10 38 C14 34 18 42 22 38 C26 34 28 40 30 38"
        stroke={CORAL}
        strokeWidth="1.4"
        fill="none"
        strokeLinecap="round"
      />
    </g>
  </>
);

export const wateringCan = (
  <>
    <path d="M14 30 H42 L40 54 H16 Z" fill={OLIVE} stroke={OLIVE_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M18 30 C18 20 38 20 38 30" stroke={OLIVE_DEEP} strokeWidth="2.4" fill="none" />
    <path d="M41 38 L56 26" stroke={OLIVE_DEEP} strokeWidth="3.4" strokeLinecap="round" />
    <path d="M41 38 L56 26" stroke={OLIVE} strokeWidth="2" strokeLinecap="round" />
    <ellipse cx="57" cy="25" rx="2.6" ry="3.8" fill={OLIVE_LIGHT} stroke={OLIVE_DEEP} strokeWidth="1" transform="rotate(40 57 25)" />
    <path d="M59 31 l0.8 3.6 M56 33 l0 3.6 M61.4 28.4 l1 2.6" stroke={WATER_DEEP} strokeWidth="1.2" strokeLinecap="round" />
    <path d="M18 36 H38" stroke={OLIVE_LIGHT} strokeWidth="1.4" strokeLinecap="round" />
    <circle cx="28" cy="44" r="4" fill={SUN} stroke={SUN_DEEP} strokeWidth="0.8" />
  </>
);

// A sloth naps on a big paper plane as it floats down, its arms round the plane.
export const slothOnPlane = (
  <>
    {plane(62, 40, 2.4, SKY_LIGHT, SKY, SKY_DEEP)}
    <ellipse cx="30" cy="30" rx="15" ry="8" fill={SLOTH} stroke={SLOTH_DEEP} strokeWidth="1.1" transform="rotate(14 30 30)" />
    <circle cx="44" cy="30" r="8" fill={SLOTH} stroke={SLOTH_DEEP} strokeWidth="1.1" />
    <ellipse cx="45" cy="31" rx="6" ry="5" fill={SLOTH_FACE} />
    <path
      d="M40.6 30 q1.8 -1.6 3.4 0.4 M46.6 30.4 q1.8 -1.6 3.4 0.4"
      stroke={SLOTH_DEEP}
      strokeWidth="1.6"
      fill="none"
      strokeLinecap="round"
    />
    <ellipse cx="45.4" cy="32.6" rx="1.2" ry="0.8" fill={INK} />
    <path d="M43.6 34.2 q1.8 1.4 3.6 0" stroke={INK} strokeWidth="0.8" fill="none" strokeLinecap="round" />
    {limb("M36 34 C38 38 40 39 42 39", 3.2, SLOTH, SLOTH_DEEP)}
    {limb("M22 32 C22 37 24 39 27 39.6", 3.2, SLOTH, SLOTH_DEEP)}
    <path d="M52 18 h4 l-4 4.4 h4" stroke={SKY_DEEP} strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </>
);

// ---- The two by the maker's line ----

export const littleTortoise = (
  <>
    <ellipse cx="34" cy="44" rx="20" ry="13" fill={SHELL} stroke={SHELL_DEEP} strokeWidth="1.2" />
    <path
      d="M22 40 L30 36 L38 40 L34 48 L26 48 Z M38 40 L46 38 L50 46 L42 50 L34 48 Z"
      fill={SHELL_LIGHT}
      stroke={SHELL_DEEP}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path d="M14 52 H54" stroke={SHELL_DEEP} strokeWidth="2" strokeLinecap="round" />
    {limb("M20 54 L20 58 M44 54 L44 58", 4.4, SKIN, SKIN_DEEP)}
    {limb("M14 46 C10 42 9 38 10 34", 6, SKIN, SKIN_DEEP)}
    <circle cx="11" cy="30" r="7" fill={SKIN} stroke={SKIN_DEEP} strokeWidth="1" />
    {eye(8.6, 29.4, 1.5)}
    <path d="M6 33.4 Q8 35 10.4 33.6" stroke={INK} strokeWidth="0.9" fill="none" strokeLinecap="round" />
    <g transform="rotate(-12 12 24)">{sunHat(12, 24, 0.62)}</g>
  </>
);

export const littleClock = sleepyClock;

// ---- The eight small ones: little planes, suns, flags, and calendar pages ----

export const small: ReactNode[] = [
  <g key="a">{plane(60, 34, 2.4, SKY_LIGHT, SKY, SKY_DEEP)}</g>,
  <g key="b">{sun(32, 32, 14)}</g>,
  <g key="c">{plane(60, 34, 2.4, CORAL_LIGHT, CORAL, CORAL_DEEP)}</g>,
  <g key="d">{glint(32, 32, 28, SUN)}</g>,
  <g key="e">
    <circle cx="32" cy="32" r="22" fill={WHITE} stroke={INK} strokeWidth="2" />
    <path
      d="M24 26 h0.1 M36 22 h0.1 M30 36 h0.1 M42 34 h0.1 M22 40 h0.1"
      stroke={INK}
      strokeWidth="3"
      strokeLinecap="round"
      opacity="0.4"
    />
  </g>,
  <g key="f">{plane(60, 34, 2.4, WHITE, SUN_LIGHT, SUN_DEEP)}</g>,
  <g key="g">
    {limb("M24 58 L24 6", 2.4, WHITE, INK)}
    <path d="M25 6 L56 18 L25 30 Z" fill={CORAL} stroke={CORAL_DEEP} strokeWidth="1.6" strokeLinejoin="round" />
  </g>,
  <g key="h">{page(sun(32, 36, 7))}</g>,
];
