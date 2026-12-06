import type { ReactNode } from "react";
import { eye, eyes, glint } from "../../drawing";

// A papa bear walks across with his cub on his shoulders, and the cub flies a kite behind them. Neckties, mugs, bobbers,
// and other small gifts fall, and a cub floats down under a handkerchief. In the corner, a kettle grill: smoke rises,
// and now and then a burger flips itself over. Beside "Thank you", the bear raises his mug.

const DENIM = "#3b6ea5";
const DENIM_DEEP = "#24496f";
const DENIM_LIGHT = "#9cc4ea";
const EMBER = "#e8894a";
const EMBER_DEEP = "#b0561d";
const EMBER_LIGHT = "#f8c49a";
const BEAR = "#9a6a43";
const BEAR_DEEP = "#553519";
const BEAR_LIGHT = "#dcb68e";
const CUB = "#b98a5c";
const CUB_DEEP = "#6b4423";
const CUB_LIGHT = "#ecd0ab";
const GRILL = "#c8463a";
const GRILL_DEEP = "#7a2018";
const GRILL_LIGHT = "#ee8f80";
const STEEL = "#a3acb6";
const STEEL_DEEP = "#59616b";
const COAL = "#3b3431";
const PATTY = "#8a4b2a";
const PATTY_DEEP = "#4d2512";
const CORN = "#f5cf4b";
const CORN_DEEP = "#c39a1d";
const HUSK = "#8fbf5a";
const HUSK_DEEP = "#4f7d2a";
const COFFEE = "#6b4126";
const CREAM = "#fff6e6";
const SMOKE = "#e6ebf0";
const SMOKE_EDGE = "#9aa6b2";
const STRING = "#8d97a3";
const RED = "#d9443a";
const RED_DEEP = "#8e2219";
const PAPER = "#fffdf6";
const CHEEK = "#f2a08e";
const INK = "#2c2a33";
const WHITE = "#ffffff";

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, and each loop ends as it starts.
// - The bear steps from foot to foot: a foot lifts and comes down where it was, so one is always on the ground, and he
//   bobs a little on each step. The kite sways on its string about the cub's paw, and its tail waves.
// - The grill's moves: smoke puffs rise and fade, the coals glow, and once in each turn of 8 s the burger on the right
//   jumps, turns right over, and lands with a sizzle. At rest, and in the still picture, it lies on the grate.
const moves = (
  <style>{`@media (prefers-reduced-motion: no-preference) {
.fd-step { transform-box: view-box; animation: fd-step 1.2s ease-in-out infinite }
.fd-step-back { animation-delay: -0.6s }
.fd-bob { transform-box: view-box; animation: fd-bob 0.6s ease-in-out infinite }
.fd-kite { transform-box: view-box; transform-origin: 141.6px 10px; animation: fd-kite 2.4s ease-in-out infinite }
.fd-tail { transform-box: view-box; transform-origin: 69.7px 24.6px; animation: fd-tail 1.2s ease-in-out infinite }
.fd-puff { transform-box: fill-box; transform-origin: 50% 50%; animation: fd-puff 3.6s ease-out infinite }
.fd-puff-two { animation-delay: -1.2s }
.fd-puff-three { animation-delay: -2.4s }
.fd-glow { animation: fd-glow 1.6s ease-in-out infinite }
.fd-flip { transform-box: view-box; transform-origin: 46px 31.6px; animation: fd-flip 8s ease-in-out infinite }
.fd-sizzle { animation: fd-sizzle 8s linear infinite }
.fd-sparkle { transform-box: fill-box; transform-origin: 50% 50%; animation: fd-sparkle 1.8s ease-in-out infinite }
.fd-sparkle-late { animation-delay: -0.9s }
}
@keyframes fd-step { 0%, 50%, 100% { transform: none } 25% { transform: translateY(-3.2px) } }
@keyframes fd-bob { 0%, 100% { transform: none } 50% { transform: translateY(-1.4px) } }
@keyframes fd-kite { 0%, 100% { transform: none } 50% { transform: rotate(-3deg) } }
@keyframes fd-tail { 0%, 100% { transform: none } 50% { transform: rotate(9deg) } }
@keyframes fd-puff { 0%, 100% { transform: scale(0.6); opacity: 0 } 15% { transform: translateY(-3px) scale(0.8); opacity: 0.9 } 85% { transform: translateY(-14px) scale(1.4); opacity: 0 } }
@keyframes fd-glow { 0%, 100% { opacity: 0.55 } 50% { opacity: 1 } }
@keyframes fd-flip { 0%, 64% { transform: none } 68% { transform: translateY(-10px) scaleY(0) } 72% { transform: translateY(-16px) scaleY(-1) } 76% { transform: translateY(-10px) scaleY(0) } 80% { transform: none } 83% { transform: translateY(-1.6px) } 86%, 100% { transform: none } }
@keyframes fd-sizzle { 0%, 79% { opacity: 0 } 81%, 90% { opacity: 1 } 94%, 100% { opacity: 0 } }
@keyframes fd-sparkle { 0%, 100% { transform: scale(0.7); opacity: 0.6 } 50% { transform: scale(1.15); opacity: 1 } }`}</style>
);

// ---- Shapes the look draws more than once ----

// A limb: a round-ended stroke with an outline, from `d`.
const limb = (d: string, width: number, fill: string, edge: string, className?: string) => (
  <g className={className}>
    <path d={d} stroke={edge} strokeWidth={width + 1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} stroke={fill} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </g>
);

// A necktie, its knot's middle at (x, y), `r` 1 about 9 wide and 30 long, with stripes.
const necktie = (x: number, y: number, r: number, fill: string, edge: string, stripe: string) => {
  const at = (dx: number, dy: number) => `${+(x + dx * r).toFixed(2)} ${+(y + dy * r).toFixed(2)}`;
  const blade = `M${at(-2.2, 2)} L${at(2.2, 2)} L${at(4.4, 24)} L${at(0, 29)} L${at(-4.4, 24)} Z`;
  return (
    <>
      <path d={blade} fill={fill} stroke={edge} strokeWidth={r} strokeLinejoin="round" />
      {[7, 13, 19].map((dy) => (
        <path key={dy} d={`M${at(-3.2, dy + 2.4)} L${at(3.2, dy - 1.2)}`} stroke={stripe} strokeWidth={1.8 * r} strokeLinecap="round" />
      ))}
      <path d={`M${at(-3.2, -2.4)} L${at(3.2, -2.4)} L${at(2, 2.4)} L${at(-2, 2.4)} Z`} fill={edge} strokeLinejoin="round" />
    </>
  );
};

// A mug, its foot's middle at (x, y), `r` 1 about 16 wide with its handle and 15 high. `words`: what it says.
const mug = (x: number, y: number, r: number, fill: string, edge: string, drink: string, words?: string) => {
  const at = (dx: number, dy: number) => `${+(x + dx * r).toFixed(2)} ${+(y + dy * r).toFixed(2)}`;
  return (
    <>
      <path d={`M${at(5.4, -11)} C${at(10.6, -11)} ${at(10.6, -3.4)} ${at(5.4, -3.4)}`} stroke={edge} strokeWidth={2.6 * r} fill="none" />
      <path d={`M${at(5.4, -11)} C${at(10.6, -11)} ${at(10.6, -3.4)} ${at(5.4, -3.4)}`} stroke={fill} strokeWidth={1.2 * r} fill="none" />
      <path
        d={`M${at(-6.4, -14)} L${at(6.4, -14)} L${at(6, -1.2)} Q${at(6, 0)} ${at(4.8, 0)} L${at(-4.8, 0)} Q${at(-6, 0)} ${at(-6, -1.2)} Z`}
        fill={fill}
        stroke={edge}
        strokeWidth={r}
        strokeLinejoin="round"
      />
      <ellipse cx={x} cy={y - 14 * r} rx={6.4 * r} ry={1.6 * r} fill={drink} stroke={edge} strokeWidth={0.8 * r} />
      <path d={`M${at(-4.4, -11)} L${at(-4, -3)}`} stroke={WHITE} strokeWidth={1.2 * r} strokeLinecap="round" opacity="0.6" />
      {words && (
        <text x={x} y={y - 4.6 * r} textAnchor="middle" fontFamily="system-ui, sans-serif" fontSize={4.6 * r} fontWeight="900" fill={edge}>
          {words}
        </text>
      )}
    </>
  );
};

// Steam over a hot drink: two soft curls from (x, y), rising `h`.
const steam = (x: number, y: number, h: number) => (
  <path
    d={`M${x - 2} ${y} C${x - 4} ${y - h * 0.3} ${x} ${y - h * 0.6} ${x - 2} ${y - h} M${x + 2.4} ${y} C${x + 0.4} ${y - h * 0.3} ${x + 4.4} ${y - h * 0.6} ${x + 2.4} ${y - h}`}
    stroke={SMOKE_EDGE}
    strokeWidth="1.3"
    fill="none"
    strokeLinecap="round"
  />
);

// A fishing float, round, red over white, with a little stick on top, its middle at (x, y). No hook.
const bobber = (x: number, y: number, r: number) => (
  <>
    <path d={`M${x} ${y - r} V${y - r * 1.7}`} stroke={INK} strokeWidth={r * 0.18} strokeLinecap="round" />
    <circle cx={x} cy={y} r={r} fill={WHITE} stroke={RED_DEEP} strokeWidth={r * 0.1} />
    <path d={`M${x - r} ${y} A${r} ${r} 0 0 1 ${x + r} ${y} Z`} fill={RED} stroke={RED_DEEP} strokeWidth={r * 0.1} />
    <path d={`M${x - r} ${y} H${x + r}`} stroke={INK} strokeWidth={r * 0.12} />
    <path
      d={`M${x - r * 0.55} ${y - r * 0.5} Q${x - r * 0.4} ${y - r * 0.75} ${x - r * 0.1} ${y - r * 0.8}`}
      stroke={WHITE}
      strokeWidth={r * 0.14}
      fill="none"
      strokeLinecap="round"
      opacity="0.8"
    />
  </>
);

// A bear's face seen from the front: muzzle, nose, smile, cheeks, about (x, y), the middle of the muzzle.
const frontFace = (x: number, y: number, r: number, light: string) => (
  <>
    <ellipse cx={x} cy={y} rx={7.4 * r} ry={5.6 * r} fill={light} />
    <ellipse cx={x} cy={y - 3 * r} rx={3 * r} ry={2.1 * r} fill={INK} />
    <path
      d={`M${x - 3.4 * r} ${y + 1.4 * r} Q${x} ${y + 4.4 * r} ${x + 3.4 * r} ${y + 1.4 * r}`}
      stroke={INK}
      strokeWidth={0.9 * r}
      fill="none"
      strokeLinecap="round"
    />
    <ellipse cx={x - 9.4 * r} cy={y - 2 * r} rx={2.2 * r} ry={1.3 * r} fill={CHEEK} opacity="0.8" />
    <ellipse cx={x + 9.4 * r} cy={y - 2 * r} rx={2.2 * r} ry={1.3 * r} fill={CHEEK} opacity="0.8" />
  </>
);

// A round ear at (x, y), with its inside.
const ear = (x: number, y: number, r: number, fur: string, edge: string, light: string) => (
  <>
    <circle cx={x} cy={y} r={r} fill={fur} stroke={edge} strokeWidth="1" />
    <circle cx={x} cy={y} r={r * 0.5} fill={light} />
  </>
);

// ---- The bear and his cub: the crosser ----

export const BEARS_BOX = "0 0 200 68";

// A leg with its foot on the ground at y 65.5, the foot's middle at x. Its top is hidden in the body.
const leg = (x: number, fur: string, className: string) => (
  <g className={`fd-step ${className}`}>
    <rect className="fd-leg" x={x - 5.4} y="50" width="8.4" height="13.4" rx="3.6" fill={fur} stroke={BEAR_DEEP} strokeWidth="1" />
    <ellipse className="fd-foot" cx={x} cy="63.3" rx="5.4" ry="2.2" fill={fur} stroke={BEAR_DEEP} strokeWidth="1" />
  </g>
);

// The kite: a diamond of four panels on two sticks, turned a little, its middle at (66, 13.2), on its string to the
// cub's paw at (141.6, 10). It hangs low enough that its top stays in the box when the bear bobs up. Its tail of bows
// starts at its bottom point as turned, (69.7, 24.6).
const kite = (
  <g className="fd-kite">
    <path className="fd-string" d="M141.6 10 C120 22 92 20 66.6 13.8" stroke={STRING} strokeWidth="0.6" fill="none" />
    <g className="fd-tail">
      <path d="M69.7 24.6 C65.7 28.6 67.7 32.6 61.7 34.6 C56.7 36.2 57.7 40.6 51.7 41.6" stroke={STRING} strokeWidth="0.6" fill="none" />
      {[
        [67.1, 29.6, EMBER],
        [60.7, 35, DENIM_LIGHT],
        [53.7, 41, EMBER],
      ].map(([x, y, fill]) => (
        <path
          key={`${x}`}
          d={`M${x} ${y} l-2.4 -1.8 v3.6 Z M${x} ${y} l2.4 -1.8 v3.6 Z`}
          fill={fill as string}
          stroke={DENIM_DEEP}
          strokeWidth="0.4"
          strokeLinejoin="round"
        />
      ))}
    </g>
    <g transform="translate(0 1.2) rotate(-18 66 12)">
      <path d="M66 0 L74 11 L66 24 Z" fill={EMBER} />
      <path d="M66 0 L58 11 L66 24 Z" fill={DENIM_LIGHT} />
      <path d="M58 11 L66 11 L66 24 Z" fill={EMBER_LIGHT} />
      <path d="M74 11 L66 11 L66 24 Z" fill={DENIM} />
      <path
        className="fd-kite-edge"
        d="M66 0 L74 11 L66 24 L58 11 Z M66 0 V24 M58 11 H74"
        stroke={DENIM_DEEP}
        strokeWidth="0.8"
        fill="none"
        strokeLinejoin="round"
      />
    </g>
  </g>
);

// The cub, sitting on its father's shoulders behind his head: its body, its raised arm that holds the kite's string,
// and its head. Its near leg and arm are drawn over the father's head (`cubFront`).
const cubBehind = (
  <>
    {limb("M147 16.4 L141.6 10", 2.8, CUB, CUB_DEEP)}
    <circle className="fd-cub-paw" cx="141.6" cy="10" r="1.9" fill={CUB} stroke={CUB_DEEP} strokeWidth="0.8" />
    <path
      className="fd-cub-body"
      d="M145.6 14 C143.4 18 143.6 25 147 31 L154 31 C155.4 24 154.6 17.6 152 14 Z"
      fill={EMBER}
      stroke={EMBER_DEEP}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path d="M144 21 C147 22.2 150.6 22.2 154.4 21" stroke={EMBER_LIGHT} strokeWidth="1.1" fill="none" />
    {ear(147.2, 4, 2.1, CUB, CUB_DEEP, CUB_LIGHT)}
    {ear(154.6, 3.2, 2.1, CUB, CUB_DEEP, CUB_LIGHT)}
    <circle cx="151.6" cy="8.6" r="5.6" fill={CUB} stroke={CUB_DEEP} strokeWidth="0.9" />
    <ellipse cx="156.2" cy="10.2" rx="2.6" ry="2" fill={CUB_LIGHT} />
    <ellipse cx="158.4" cy="9.2" rx="0.9" ry="0.7" fill={INK} />
    <path d="M155.4 11.6 Q156.6 12.6 157.8 11.8" stroke={INK} strokeWidth="0.5" fill="none" strokeLinecap="round" />
    {eye(153.8, 7.4, 1.15)}
    <ellipse cx="153.2" cy="11" rx="1.3" ry="0.8" fill={CHEEK} opacity="0.85" />
  </>
);

// The cub's near leg, hanging down behind its father's ear, and its near arm, its paw on top of his head.
const cubFront = (
  <>
    {limb("M151 26.4 C151.2 30 151.4 34 151.8 37.4", 3.4, CUB, CUB_DEEP)}
    <ellipse className="fd-cub-foot" cx="152.4" cy="39" rx="2.8" ry="2" fill={CUB} stroke={CUB_DEEP} strokeWidth="0.8" />
    {limb("M153 17.4 C155.4 19 156.8 21.4 157.4 23.4", 2.6, CUB, CUB_DEEP)}
    <circle className="fd-head-paw" cx="157.6" cy="24.6" r="1.7" fill={CUB} stroke={CUB_DEEP} strokeWidth="0.8" />
  </>
);

// The father's body, with his necktie.
const papa = (
  <>
    <ellipse className="fd-papa-body" cx="151" cy="50" rx="13.6" ry="11" fill={BEAR} stroke={BEAR_DEEP} strokeWidth="1" />
    <ellipse cx="156" cy="53.2" rx="7" ry="6.8" fill={BEAR_LIGHT} opacity="0.85" />
    {necktie(160.6, 40.4, 0.42, DENIM, DENIM_DEEP, EMBER_LIGHT)}
  </>
);

const papaHead = (
  <>
    {ear(151.6, 25.8, 3.4, BEAR, BEAR_DEEP, BEAR_LIGHT)}
    <circle className="fd-papa-head" cx="157" cy="33" r="8.6" fill={BEAR} stroke={BEAR_DEEP} strokeWidth="1" />
    <ellipse cx="164.2" cy="35.6" rx="4.6" ry="3.4" fill={BEAR_LIGHT} />
    <ellipse cx="167.8" cy="34" rx="1.7" ry="1.3" fill={INK} />
    <path d="M165 37.8 Q166.6 39 168.2 37.8" stroke={INK} strokeWidth="0.7" fill="none" strokeLinecap="round" />
    {eye(161, 31, 1.6)}
    <ellipse cx="160.2" cy="36.2" rx="1.7" ry="1" fill={CHEEK} opacity="0.8" />
  </>
);

// His arm, raised to hold the cub's ankle.
const papaArm = (
  <>
    {limb("M144 47 C145 43.6 147.6 41.6 150.6 40.8", 4.4, BEAR, BEAR_DEEP)}
    <circle className="fd-papa-paw" cx="151.4" cy="40.4" r="3" fill={BEAR} stroke={BEAR_DEEP} strokeWidth="0.9" />
  </>
);

export const bears = (
  <>
    {moves}
    {leg(146, BEAR_DEEP, "fd-step-back")}
    {leg(157, BEAR, "fd-step-front")}
    <g className="fd-bob">
      {kite}
      {papa}
      {cubBehind}
      {papaHead}
      {cubFront}
      {papaArm}
    </g>
    <g className="fd-sparkle">{glint(176, 18, 3, EMBER_LIGHT)}</g>
    <g className="fd-sparkle fd-sparkle-late">{glint(182, 26, 2.2, DENIM_LIGHT)}</g>
  </>
);

// ---- The grill in the corner ----

// A burger on the grate, its middle at (x, 31.6), with grill marks on top.
const patty = (x: number) => (
  <>
    <ellipse cx={x} cy="32.4" rx="7" ry="2.6" fill={PATTY_DEEP} />
    <ellipse cx={x} cy="31.2" rx="7" ry="2.6" fill={PATTY} stroke={PATTY_DEEP} strokeWidth="0.8" />
    <path
      d={`M${x - 4} 32 L${x - 1.6} 29.6 M${x - 0.6} 32.6 L${x + 1.8} 30 M${x + 2.6} 32.4 L${x + 4.6} 30.4`}
      stroke={PATTY_DEEP}
      strokeWidth="0.9"
      strokeLinecap="round"
    />
  </>
);

export const grill = (
  <>
    {moves}
    <path d="M32 50 V60" stroke={STEEL_DEEP} strokeWidth="2.4" strokeLinecap="round" />
    <path d="M17 46 L10.4 60.6 M47 46 L53.6 60.6" stroke={STEEL} strokeWidth="2.8" strokeLinecap="round" />
    <path d="M17 46 L10.4 60.6 M47 46 L53.6 60.6" stroke={STEEL_DEEP} strokeWidth="0.8" strokeLinecap="round" opacity="0.5" />
    <circle cx="10.4" cy="60.6" r="2.4" fill={STEEL_DEEP} />
    <circle cx="53.6" cy="60.6" r="2.4" fill={STEEL_DEEP} />
    <path
      d="M6 34 H58 C58 45 47 51.4 32 51.4 C17 51.4 6 45 6 34 Z"
      fill={GRILL}
      stroke={GRILL_DEEP}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M10.6 38.6 C12.6 43.6 18 47 24.6 48.2" stroke={GRILL_LIGHT} strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.8" />
    <path d="M29 46.4 H35" stroke={GRILL_DEEP} strokeWidth="1.6" strokeLinecap="round" />
    <rect x="2" y="34.4" width="5" height="2.6" rx="1.2" fill={STEEL} stroke={STEEL_DEEP} strokeWidth="0.6" />
    <rect x="57" y="34.4" width="5" height="2.6" rx="1.2" fill={STEEL} stroke={STEEL_DEEP} strokeWidth="0.6" />
    <ellipse cx="32" cy="34" rx="26" ry="3.6" fill={COAL} stroke={STEEL_DEEP} strokeWidth="1" />
    <g className="fd-glow">
      {[
        [16, 34.6],
        [24, 35.2],
        [33, 34.4],
        [41, 35.2],
        [49, 34.4],
      ].map(([x, y]) => (
        <ellipse key={x} cx={x} cy={y} rx="2.6" ry="1" fill={EMBER} />
      ))}
    </g>
    <path
      d="M8 34 H56 M12 32.2 V35.8 M20 31 V37 M28 30.6 V37.4 M36 30.6 V37.4 M44 31 V37 M52 32.2 V35.8"
      stroke={STEEL}
      strokeWidth="0.6"
      opacity="0.9"
    />
    {patty(18)}
    <g>
      <path d="M24.6 31.6 C22.6 29.6 22.4 27.6 24 27 C25.6 28.4 26.4 30 26.4 31.4 Z" fill={HUSK} stroke={HUSK_DEEP} strokeWidth="0.6" />
      <rect x="25.6" y="27.8" width="12.4" height="5.6" rx="2.8" fill={CORN} stroke={CORN_DEEP} strokeWidth="0.8" />
      <path d="M28.6 29.6 H35.6 M28 31.6 H36.2" stroke={CORN_DEEP} strokeWidth="0.8" strokeDasharray="1.2 0.9" />
    </g>
    <g className="fd-flip">{patty(46)}</g>
    <g className="fd-sizzle" opacity="0">
      <path
        d="M39 26 Q38 23.4 39.6 21.6 M46 25 Q45 22 46.6 20 M53 26 Q52 23.4 53.6 21.6"
        stroke={EMBER_DEEP}
        strokeWidth="1.1"
        fill="none"
        strokeLinecap="round"
      />
    </g>
    {[
      [20, 24, "fd-puff"],
      [32, 22, "fd-puff fd-puff-two"],
      [44, 24, "fd-puff fd-puff-three"],
    ].map(([x, y, className]) => (
      <g key={x} className={className as string} opacity="0">
        <circle cx={x} cy={y} r="3.6" fill={SMOKE} stroke={SMOKE_EDGE} strokeWidth="0.7" />
        <circle cx={(x as number) + 2.6} cy={(y as number) - 2} r="2.6" fill={SMOKE} stroke={SMOKE_EDGE} strokeWidth="0.7" />
      </g>
    ))}
  </>
);

// ---- The bear beside "Thank you" ----

// The bear seen from the front, his necktie on, waving with one paw. `holds`: what is in his other paw, drawn over him.
const bearWith = (holds: ReactNode) => (
  <>
    {moves}
    <path d="M8 64 C8 47 17 37.4 32 37.4 C47 37.4 56 47 56 64 Z" fill={BEAR} stroke={BEAR_DEEP} strokeWidth="1" />
    <ellipse cx="32" cy="57" rx="12.4" ry="10" fill={BEAR_LIGHT} opacity="0.85" />
    {necktie(32, 39.6, 0.62, DENIM, DENIM_DEEP, EMBER_LIGHT)}
    <g className="fd-wave">
      {limb("M13 47 C10 43 8.4 38 8.6 33", 5, BEAR, BEAR_DEEP)}
      <circle cx="8.6" cy="31.4" r="4.4" fill={BEAR} stroke={BEAR_DEEP} strokeWidth="1" />
      <path d="M6.6 29.4 V27.8 M8.6 28.8 V27 M10.6 29.4 V27.8" stroke={BEAR_DEEP} strokeWidth="0.8" strokeLinecap="round" />
    </g>
    {ear(19.6, 12.6, 5.2, BEAR, BEAR_DEEP, BEAR_LIGHT)}
    {ear(44.4, 12.6, 5.2, BEAR, BEAR_DEEP, BEAR_LIGHT)}
    <circle cx="32" cy="24" r="14" fill={BEAR} stroke={BEAR_DEEP} strokeWidth="1" />
    {frontFace(32, 29.6, 1, BEAR_LIGHT)}
    {eyes(26, 38, 21, 1.9)}
    {holds}
  </>
);

// His mug of cocoa, on his paw at (47, 55.4), with steam.
const mugInPaw = (
  <g className="fd-mug">
    <g className="fd-steam">{steam(47.4, 37.6, 8)}</g>
    {mug(47, 52, 0.92, CREAM, DENIM_DEEP, COFFEE, "DAD")}
    <circle className="fd-papa-paw" cx="47" cy="55.4" r="4.4" fill={BEAR} stroke={BEAR_DEEP} strokeWidth="1" />
    <path d="M44.6 56.6 V58 M47 57.2 V58.8 M49.4 56.6 V58" stroke={BEAR_DEEP} strokeWidth="0.7" strokeLinecap="round" />
  </g>
);

export const bear = bearWith(mugInPaw);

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

// After a reply: the cub, on its father's shoulders, holds up a sign over their heads, and it says so.
const sign = (lines: ReactNode) => (
  <>
    {moves}
    {ear(21.4, 43.4, 4.4, BEAR, BEAR_DEEP, BEAR_LIGHT)}
    {ear(42.6, 43.4, 4.4, BEAR, BEAR_DEEP, BEAR_LIGHT)}
    <path d="M24.6 42 C23.6 34 26.6 30 32 30 C37.4 30 40.4 34 39.4 42 Z" fill={EMBER} stroke={EMBER_DEEP} strokeWidth="0.9" />
    {ear(25.6, 26.6, 2.6, CUB, CUB_DEEP, CUB_LIGHT)}
    {ear(38.4, 26.6, 2.6, CUB, CUB_DEEP, CUB_LIGHT)}
    <circle cx="32" cy="32" r="7" fill={CUB} stroke={CUB_DEEP} strokeWidth="0.9" />
    {frontFace(32, 34.4, 0.42, CUB_LIGHT)}
    {eyes(29, 35, 30.6, 1.1)}
    <circle cx="32" cy="52.6" r="11.4" fill={BEAR} stroke={BEAR_DEEP} strokeWidth="1" />
    {frontFace(32, 56.2, 0.66, BEAR_LIGHT)}
    {eyes(28, 36, 50.2, 1.4)}
    <rect className="fd-sign" x="4" y="3" width="56" height="22.6" rx="2" fill={PAPER} stroke={DENIM_DEEP} strokeWidth="1" />
    <rect x="6" y="5" width="52" height="18.6" rx="1.2" fill="none" stroke={EMBER} strokeWidth="0.6" strokeDasharray="1.4 1" />
    {lines}
    {limb("M26.6 36 C23 33 20.4 29 18.6 25.6", 2.8, CUB, CUB_DEEP)}
    {limb("M37.4 36 C41 33 43.6 29 45.4 25.6", 2.8, CUB, CUB_DEEP)}
    <circle className="fd-sign-paw" cx="18.4" cy="26" r="2.2" fill={CUB} stroke={CUB_DEEP} strokeWidth="0.8" />
    <circle className="fd-sign-paw" cx="45.6" cy="26" r="2.2" fill={CUB} stroke={CUB_DEEP} strokeWidth="0.8" />
  </>
);
export const seeYouThere = sign(
  <>
    {words("SEE YOU", 12.8, 8, 30, INK)}
    {words("THERE!", 21.4, 8.4, 28, DENIM_DEEP)}
  </>,
);
export const missYou = sign(
  <>
    {words("WE'LL", 12.8, 8, 22, INK)}
    {words("MISS YOU", 21.4, 8.4, 38, DENIM_DEEP)}
  </>,
);

// ---- What falls ----

export const denimTie = <g transform="rotate(-8 32 32)">{necktie(32, 6, 1.8, DENIM, DENIM_DEEP, EMBER_LIGHT)}</g>;
export const emberTie = <g transform="rotate(10 32 32)">{necktie(32, 6, 1.8, EMBER, EMBER_DEEP, CREAM)}</g>;

export const bowTie = (
  <>
    <path d="M32 32 L10 20 Q6 32 10 44 Z" fill={DENIM} stroke={DENIM_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M32 32 L54 20 Q58 32 54 44 Z" fill={DENIM} stroke={DENIM_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    {[
      [16, 28],
      [14, 37],
      [22, 33],
      [48, 28],
      [50, 37],
      [42, 33],
    ].map(([x, y]) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r="2" fill={EMBER_LIGHT} />
    ))}
    <rect x="27.4" y="26.4" width="9.2" height="11.2" rx="2.4" fill={DENIM_DEEP} />
  </>
);

export const coffeeMug = (
  <>
    {steam(28, 18, 12)}
    {mug(28, 56, 2.2, DENIM, DENIM_DEEP, COFFEE)}
  </>
);

// A mug of cocoa, with marshmallows.
export const cocoaMug = (
  <>
    {mug(28, 56, 2.2, EMBER, EMBER_DEEP, COFFEE)}
    <rect x="18" y="20.4" width="6" height="5" rx="1.4" fill={WHITE} stroke="#c9c1b8" strokeWidth="0.6" />
    <rect x="25" y="19" width="6" height="5" rx="1.4" fill={WHITE} stroke="#c9c1b8" strokeWidth="0.6" />
    <rect x="31.4" y="20.6" width="6" height="5" rx="1.4" fill={WHITE} stroke="#c9c1b8" strokeWidth="0.6" />
  </>
);

export const floatingBobber = (
  <>
    {bobber(32, 34, 16)}
    <path d="M10 56 Q18 52 26 56 T42 56 T58 56" stroke={DENIM_LIGHT} strokeWidth="2" fill="none" strokeLinecap="round" />
  </>
);

export const ballCap = (
  <>
    <path d="M10 40 C10 22 20 14 32 14 C44 14 52 22 52 40 Z" fill={DENIM} stroke={DENIM_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M31 14.4 C27 22 26 32 27 40 M33 14.4 C37 22 38 32 37 40" stroke={DENIM_DEEP} strokeWidth="0.9" fill="none" />
    <circle cx="32" cy="14" r="2.4" fill={EMBER} stroke={EMBER_DEEP} strokeWidth="0.8" />
    <path
      d="M44 38 C52 37 58 39 62 42 C58 45 50 45.4 44 44 Z"
      fill={DENIM_DEEP}
      stroke={DENIM_DEEP}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M10 40 H50 L50 44 H10 Z" fill={EMBER} stroke={EMBER_DEEP} strokeWidth="1" strokeLinejoin="round" />
  </>
);

export const pancakes = (
  <>
    <ellipse cx="32" cy="52" rx="26" ry="5" fill={WHITE} stroke="#c9c1b8" strokeWidth="1" />
    {[46, 39, 32].map((y) => (
      <g key={y}>
        <ellipse cx="32" cy={y} rx="20" ry="5.4" fill="#c98a3c" />
        <ellipse cx="32" cy={y - 1.6} rx="20" ry="5" fill="#eab36a" stroke="#a8692a" strokeWidth="0.8" />
      </g>
    ))}
    <path d="M18 30 C20 36 22 38 23 34 C24 38 30 38 31 33 C33 37 40 37 42 31" fill="#c97a1d" />
    <rect x="27" y="23.4" width="10" height="6" rx="1.4" fill="#ffe28a" stroke="#d9b24a" strokeWidth="0.8" />
  </>
);

export const wrench = (
  <g transform="rotate(-40 32 32)">
    <rect x="28" y="16" width="8" height="38" rx="3" fill={STEEL} stroke={STEEL_DEEP} strokeWidth="1.2" />
    <path
      d="M22 12 A10 10 0 0 1 28.4 2.7 L28.6 12 H35.4 L35.6 2.7 A10 10 0 0 1 42 12 A10 10 0 0 1 22 12 Z"
      fill={STEEL}
      stroke={STEEL_DEEP}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <rect x="29.4" y="30" width="5.2" height="18" rx="2" fill={EMBER} />
  </g>
);

// A pair of striped socks.
export const socks = (
  <>
    {[
      [14, DENIM, -8],
      [30, EMBER, 6],
    ].map(([x, fill, tilt]) => (
      <g key={x as number} transform={`rotate(${tilt} ${(x as number) + 8} 32)`}>
        <path
          d={`M${x} 8 H${(x as number) + 14} V40 C${(x as number) + 14} 50 ${(x as number) + 10} 56 ${(x as number) + 2} 56 C${(x as number) - 6} 56 ${(x as number) - 6} 46 ${x} 44 Z`}
          fill={fill as string}
          stroke={DENIM_DEEP}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path d={`M${x} 14 H${(x as number) + 14} M${x} 20 H${(x as number) + 14}`} stroke={CREAM} strokeWidth="2.2" />
      </g>
    ))}
  </>
);

// A paper crown a child cut and coloured, with "DAD" on its band.
export const paperCrown = (
  <>
    <path d="M8 46 L8 20 L19 32 L32 14 L45 32 L56 20 L56 46 Z" fill="#ffd95e" stroke="#c29a1d" strokeWidth="1.4" strokeLinejoin="round" />
    <circle cx="8" cy="19" r="2.6" fill={RED} />
    <circle cx="32" cy="13" r="2.6" fill={DENIM} />
    <circle cx="56" cy="19" r="2.6" fill={HUSK} />
    <text x="32" y="43" textAnchor="middle" fontFamily="system-ui, sans-serif" fontSize="11" fontWeight="900" fill={DENIM_DEEP}>
      DAD
    </text>
  </>
);

// A toy sailboat.
export const sailboat = (
  <>
    <path d="M32 8 V46" stroke={BEAR_DEEP} strokeWidth="2" />
    <path d="M34 10 L54 42 H34 Z" fill={WHITE} stroke={DENIM_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M30 16 L14 42 H30 Z" fill={EMBER} stroke={EMBER_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M8 46 H56 L50 56 H14 Z" fill={DENIM} stroke={DENIM_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
  </>
);

export const emberStar = (
  <path
    d="M32 6 L39 24 L58 25 L43 37 L48 56 L32 45 L16 56 L21 37 L6 25 L25 24 Z"
    fill={EMBER}
    stroke={EMBER_DEEP}
    strokeWidth="1.4"
    strokeLinejoin="round"
  />
);
export const paleStar = (
  <path
    d="M32 6 L39 24 L58 25 L43 37 L48 56 L32 45 L16 56 L21 37 L6 25 L25 24 Z"
    fill={DENIM_LIGHT}
    stroke={DENIM}
    strokeWidth="1.4"
    strokeLinejoin="round"
  />
);

// A cub floats down under a handkerchief, its four corners tied to the cub's paws.
export const parachutingCub = (
  <>
    <path
      d="M8 22 C8 6 56 6 56 22 C50 19 44 19 40 22 C36 19 28 19 24 22 C20 19 14 19 8 22 Z"
      fill={DENIM_LIGHT}
      stroke={DENIM}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    {[
      [18, 12],
      [30, 10],
      [42, 12],
      [24, 17],
      [36, 17],
      [48, 16],
    ].map(([x, y]) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r="1.6" fill={WHITE} />
    ))}
    {["M9 22 L25.4 41.4", "M24 22 L25.4 41.4", "M40 22 L38.6 41.4", "M55 22 L38.6 41.4"].map((d) => (
      <path key={d} className="fd-cord" d={d} stroke={INK} strokeWidth="0.6" opacity="0.75" />
    ))}
    {limb("M28 46 L25.4 41.4", 2.8, CUB, CUB_DEEP)}
    {limb("M36 46 L38.6 41.4", 2.8, CUB, CUB_DEEP)}
    <circle className="fd-cord-paw" cx="25.4" cy="41.4" r="2" fill={CUB} stroke={CUB_DEEP} strokeWidth="0.8" />
    <circle className="fd-cord-paw" cx="38.6" cy="41.4" r="2" fill={CUB} stroke={CUB_DEEP} strokeWidth="0.8" />
    <path d="M25.6 60 C25 52 27 47 32 47 C37 47 39 52 38.4 60 Z" fill={EMBER} stroke={EMBER_DEEP} strokeWidth="0.9" />
    {ear(26.6, 41.6, 2.4, CUB, CUB_DEEP, CUB_LIGHT)}
    {ear(37.4, 41.6, 2.4, CUB, CUB_DEEP, CUB_LIGHT)}
    <circle cx="32" cy="47" r="6.2" fill={CUB} stroke={CUB_DEEP} strokeWidth="0.9" />
    {frontFace(32, 49.4, 0.38, CUB_LIGHT)}
    {eyes(29.4, 34.6, 45.8, 1)}
    <g className="fd-sparkle">{glint(8, 36, 3.2, EMBER_LIGHT)}</g>
  </>
);

// The cub by itself, waving: for the maker's line.
export const littleCub = (
  <>
    <path d="M18 64 C18 52 24 46 32 46 C40 46 46 52 46 64 Z" fill={EMBER} stroke={EMBER_DEEP} strokeWidth="1" />
    {limb("M43 52 C47 48 49 42 49 36", 4, CUB, CUB_DEEP)}
    <circle cx="49" cy="34.4" r="3.4" fill={CUB} stroke={CUB_DEEP} strokeWidth="0.9" />
    {ear(20, 20, 5, CUB, CUB_DEEP, CUB_LIGHT)}
    {ear(44, 20, 5, CUB, CUB_DEEP, CUB_LIGHT)}
    <circle cx="32" cy="32" r="14" fill={CUB} stroke={CUB_DEEP} strokeWidth="1" />
    {frontFace(32, 37.4, 0.9, CUB_LIGHT)}
    {eyes(26.4, 37.6, 29.4, 1.9)}
  </>
);

export const littleMug = (
  <>
    {steam(28, 22, 12)}
    {mug(28, 58, 2.2, CREAM, DENIM_DEEP, COFFEE, "DAD")}
  </>
);

// ---- The eight small ones: little ties, stars, and bobbers. ----

const smallStar = (key: string, fill: string, tilt: number) => (
  <path
    key={key}
    d="M32 4 L40 23 L60 24 L44 37 L50 58 L32 46 L14 58 L20 37 L4 24 L24 23 Z"
    fill={fill}
    transform={`rotate(${tilt} 32 32)`}
  />
);
const smallTie = (key: string, fill: string, tilt: number) => (
  <path key={key} d="M26 6 H38 L35 14 L42 46 L32 60 L22 46 L29 14 Z" fill={fill} transform={`rotate(${tilt} 32 32)`} />
);
export const small: ReactNode[] = [
  smallTie("a", DENIM, -20),
  smallStar("b", EMBER, 10),
  <g key="c">{bobber(32, 36, 20)}</g>,
  smallTie("d", EMBER, 24),
  smallStar("e", DENIM_LIGHT, -14),
  smallTie("f", DENIM_LIGHT, 40),
  smallStar("g", EMBER_LIGHT, 30),
  smallTie("h", EMBER_DEEP, -36),
];
