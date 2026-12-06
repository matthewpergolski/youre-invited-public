import type { ReactNode } from "react";
import { eye, glint, heartPath } from "../../drawing";

// A mother duck in her garden bonnet walks across with her ducklings in a line; the first one carries her a tulip, and
// the last one hurries to keep up. Flowers and petals fall, and a duckling floats down under a tulip. In the corner, a
// flowerpot of tulips: now and then a butterfly visits the middle one, which bows a little, and a heart rises. Beside
// "Thank you", a hen in her pearls holds a bouquet, with her chick.

const PEONY = "#f39bbd";
const PEONY_DEEP = "#c24f7e";
const PEONY_LIGHT = "#fcd6e4";
const LILAC = "#b99ae6";
const LILAC_DEEP = "#7552b0";
const LILAC_LIGHT = "#e4d7f8";
const BUTTER = "#ffd75e";
const BUTTER_DEEP = "#cf9a16";
const PEACH = "#ffb88c";
const PEACH_DEEP = "#d9733f";
const SKY = "#8ec5f2";
const SKY_DEEP = "#3f7fc0";
const LEAF = "#7cbf6a";
const LEAF_DEEP = "#3d7a37";
const CLAY = "#d9774b";
const CLAY_DEEP = "#93441f";
const CLAY_LIGHT = "#f2a57d";
const SOIL = "#5e3f2b";
const STRAW = "#f2d48c";
const STRAW_DEEP = "#b98c38";
const DUCK = "#b9875a";
const DUCK_DEEP = "#6f4a2a";
const DUCK_LIGHT = "#dcb68c";
const SPECULUM = "#3c66c8";
const DUCKLING = "#ffd94f";
const DUCKLING_DEEP = "#c99316";
const DUCKLING_LIGHT = "#fff0a8";
const BILL = "#f28c28";
const BILL_DEEP = "#b85a12";
const HEN = "#d68645";
const HEN_DEEP = "#8f4c1f";
const HEN_LIGHT = "#f3c592";
const HEN_WING = "#bd6e33";
const COMB = "#e0453b";
const PEARL = "#fbf7ef";
const PEARL_EDGE = "#a89c8c";
const PAPER = "#fffaf3";
const PAPER_EDGE = "#c9a7b6";
const CHEEK = "#f6a3b8";
const INK = "#2c2a33";
// The look's title colour: the card's second line reads at 6.9 to 1 on its paper.
const CARD_WORDS = "#8a3a74";
const WHITE = "#ffffff";

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, and each loop ends as it starts.
// - The ducks rock from foot to foot about their feet, each a little after the one before; the last duckling hops to
//   keep up, and lands each time where it took off.
// - The flowerpot's moves share one turn of 10 s: a butterfly flies in, sits on the middle tulip, which bows a little
//   under it, a heart rises, and the butterfly flies away. At rest, and in the still picture, it is not there.
const moves = (
  <style>{`@media (prefers-reduced-motion: no-preference) {
.md-waddle { transform-box: view-box; animation: md-waddle 0.8s ease-in-out infinite }
.md-mom { transform-origin: 155px 57.5px }
.md-one { transform-origin: 100px 57.5px; animation-delay: -0.2s }
.md-two { transform-origin: 75px 57.5px; animation-delay: -0.4s }
.md-three { transform-origin: 51px 57.5px; animation-delay: -0.6s }
.md-hop { transform-box: view-box; transform-origin: 28px 57.5px; animation: md-hop 0.8s infinite }
.md-dash { animation: md-dash 0.8s ease-out infinite }
.md-ribbon { transform-box: fill-box; transform-origin: 100% 0; animation: md-ribbon 0.8s ease-in-out infinite }
.md-sway { transform-box: view-box; animation: md-sway 4s ease-in-out infinite }
.md-sway-left { transform-origin: 25px 38px; animation-delay: -1s }
.md-sway-middle { transform-origin: 32px 38px }
.md-sway-right { transform-origin: 39px 38px; animation-delay: -2.6s }
.md-bow { transform-box: view-box; transform-origin: 32px 38px; animation: md-bow 10s ease-in-out infinite }
.md-visit { transform-box: view-box; animation: md-visit 10s linear infinite }
.md-flap { transform-box: fill-box; transform-origin: 50% 50%; animation: md-flap 0.3s ease-in-out infinite }
.md-rise { animation: md-rise 10s ease-out infinite }
.md-sparkle { transform-box: fill-box; transform-origin: 50% 50%; animation: md-sparkle 1.8s ease-in-out infinite }
.md-sparkle-late { animation-delay: -0.9s }
}
@keyframes md-waddle { 0%, 100% { transform: rotate(-4deg) } 50% { transform: rotate(4deg) } }
@keyframes md-hop { 0%, 100% { transform: none; animation-timing-function: ease-out } 45% { transform: translateY(-6px); animation-timing-function: ease-in } 90% { transform: none } }
@keyframes md-dash { 0%, 100% { opacity: 0.9 } 50% { opacity: 0.2 } }
@keyframes md-ribbon { 0%, 100% { transform: none } 50% { transform: rotate(-14deg) } }
@keyframes md-sway { 0%, 100% { transform: rotate(-2deg) } 50% { transform: rotate(2deg) } }
@keyframes md-bow { 0%, 54% { transform: none } 58% { transform: rotate(5deg) } 63% { transform: rotate(-1.5deg) } 68%, 100% { transform: none } }
@keyframes md-visit { 0%, 38%, 100% { transform: translate(-17px, 6px); opacity: 0 } 42% { transform: translate(-15px, 4px); opacity: 1 } 47% { transform: translate(-11px, -1px); opacity: 1 } 52% { transform: translate(-5px, 3px); opacity: 1 } 56%, 74% { transform: none; opacity: 1 } 79% { transform: translate(8px, 2px); opacity: 1 } 85% { transform: translate(17px, -1px); opacity: 1 } 89% { transform: translate(19px, 4px); opacity: 0 } }
@keyframes md-flap { 0%, 100% { transform: none } 50% { transform: scaleX(0.35) } }
@keyframes md-rise { 0%, 57% { transform: none; opacity: 0 } 60% { transform: translateY(-1px); opacity: 1 } 70% { transform: translateY(-5px); opacity: 0 } 100% { transform: none; opacity: 0 } }
@keyframes md-sparkle { 0%, 100% { transform: scale(0.7); opacity: 0.6 } 50% { transform: scale(1.15); opacity: 1 } }`}</style>
);

// ---- Shapes the look draws more than once ----

// A tulip, its cup's foot at (x, y): a back petal and two front ones. `r` 1 is about 10 wide and 12 high.
const tulip = (x: number, y: number, r: number, fill: string, edge: string, tilt = 0, className?: string) => (
  <g className={className} transform={`translate(${x} ${y}) rotate(${tilt}) scale(${r})`}>
    <path d="M-4 0 C-5 -4 -3 -8.4 0 -9.4 C3 -8.4 5 -4 4 0 Z" fill={fill} stroke={edge} strokeWidth="0.8" strokeLinejoin="round" />
    <path
      d="M-5 -1 C-6.4 -5 -5.2 -8.4 -3.2 -10 C-1.8 -6.6 -0.6 -3.4 0.4 1 Z"
      fill={fill}
      stroke={edge}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    <path
      d="M5 -1 C6.4 -5 5.2 -8.4 3.2 -10 C1.8 -6.6 0.6 -3.4 -0.4 1 Z"
      fill={fill}
      stroke={edge}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    <path
      d="M-5 -1 C-5 2 -2.4 3.4 0 3.4 C2.4 3.4 5 2 5 -1 C3 0.2 -3 0.2 -5 -1 Z"
      fill={fill}
      stroke={edge}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    <path d="M-3.6 -2 C-4 -4.4 -3.4 -6.6 -2.4 -7.8" stroke={WHITE} strokeWidth="0.8" fill="none" strokeLinecap="round" opacity="0.55" />
  </g>
);

// A long leaf from (x, y), leaning `lean` to a side.
const blade = (x: number, y: number, length: number, lean: number) => (
  <path
    d={`M${x} ${y} C${x + lean * 0.2} ${y - length * 0.5} ${x + lean * 0.7} ${y - length * 0.85} ${x + lean} ${y - length} C${x + lean * 0.4} ${y - length * 0.7} ${x + 2.6} ${y - length * 0.4} ${x + 2.6} ${y} Z`}
    fill={LEAF}
    stroke={LEAF_DEEP}
    strokeWidth="0.8"
    strokeLinejoin="round"
  />
);

// A round flower of `petals` petals about (x, y), with its middle.
const flower = (x: number, y: number, r: number, petals: number, fill: string, edge: string, middle = BUTTER, tilt = 0) => (
  <g transform={`translate(${x} ${y}) rotate(${tilt})`}>
    {Array.from({ length: petals }, (_, nth) => (360 / petals) * nth).map((turn) => (
      <ellipse
        key={turn}
        cx="0"
        cy={-r * 0.58}
        rx={r * (petals > 6 ? 0.24 : 0.36)}
        ry={r * 0.5}
        transform={`rotate(${turn})`}
        fill={fill}
        stroke={edge}
        strokeWidth={Math.max(0.4, r * 0.06)}
      />
    ))}
    <circle r={r * 0.28} fill={middle} stroke={BUTTER_DEEP} strokeWidth={Math.max(0.4, r * 0.05)} />
  </g>
);

// One petal, as it tumbles: a soft teardrop with a crease.
const petal = (fill: string, edge: string, tilt: number) => (
  <g transform={`rotate(${tilt} 32 32)`}>
    <path
      d="M32 8 C44 14 50 30 42 46 C38 54 26 54 22 46 C14 30 20 14 32 8 Z"
      fill={fill}
      stroke={edge}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path d="M32 14 C31 26 31 36 32 48" stroke={edge} strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.5" />
    <path d="M25 22 C23.6 28 23.8 34 25.4 39" stroke={WHITE} strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.5" />
  </g>
);

// A carnation, ruffled, about (x, y).
const carnationHead = (x: number, y: number, r: number, fill: string, edge: string) => (
  <g transform={`translate(${x} ${y}) scale(${r})`}>
    <path
      d="M-10 2 C-12 -2 -9 -5 -7 -4 C-8 -8 -4 -10 -2 -8 C-1 -11 3 -11 3.6 -8 C6 -10 9.6 -7 8 -4 C11 -4 12 0 9.6 2 C6 5 -6 5 -10 2 Z"
      fill={fill}
      stroke={edge}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path d="M-6 -1 C-4 -4 -1 -4 0 -2 C1 -5 5 -5 6 -1" stroke={edge} strokeWidth="0.8" fill="none" strokeLinecap="round" opacity="0.7" />
    <path
      d="M-8 2 L-6 0 L-4 2 L-2 0 L0 2 L2 0 L4 2 L6 0 L8 2"
      stroke={edge}
      strokeWidth="0.7"
      fill="none"
      strokeLinejoin="round"
      opacity="0.6"
    />
    <path d="M-6 2.6 C-4 7 4 7 6 2.6 C3 4.2 -3 4.2 -6 2.6 Z" fill={LEAF} stroke={LEAF_DEEP} strokeWidth="0.8" strokeLinejoin="round" />
  </g>
);

// A butterfly, its feet at (0, 0), its wings over them. `flap` names the group whose wings beat.
const butterfly = (fill: string, edge: string, flap?: string) => (
  <>
    <g className={flap}>
      <ellipse cx="-3.4" cy="-5" rx="3.4" ry="2.6" transform="rotate(-28 -3.4 -5)" fill={fill} stroke={edge} strokeWidth="0.6" />
      <ellipse cx="3.4" cy="-5" rx="3.4" ry="2.6" transform="rotate(28 3.4 -5)" fill={fill} stroke={edge} strokeWidth="0.6" />
      <ellipse cx="-2.6" cy="-1.8" rx="2.2" ry="1.7" transform="rotate(24 -2.6 -1.8)" fill={fill} stroke={edge} strokeWidth="0.6" />
      <ellipse cx="2.6" cy="-1.8" rx="2.2" ry="1.7" transform="rotate(-24 2.6 -1.8)" fill={fill} stroke={edge} strokeWidth="0.6" />
      <circle cx="-3.6" cy="-5.2" r="1" fill={WHITE} opacity="0.7" />
      <circle cx="3.6" cy="-5.2" r="1" fill={WHITE} opacity="0.7" />
    </g>
    <path
      d="M0 -7.4 C-0.6 -8.6 -1.4 -9 -2.2 -9.2 M0 -7.4 C0.6 -8.6 1.4 -9 2.2 -9.2"
      stroke={INK}
      strokeWidth="0.45"
      fill="none"
      strokeLinecap="round"
    />
    <ellipse className="md-feet" cx="0" cy="-3.6" rx="0.9" ry="3.8" fill={INK} />
  </>
);

// A straw bonnet, its brim's middle at (x, y), with a ribbon and a flower on its band.
const bonnet = (x: number, y: number, size: number, ribbon?: string) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <g className={ribbon}>
      <path
        d="M-7 -1.4 C-10 0 -12 2 -13 5 L-11 5.4 C-10 3 -8.6 1.2 -6.4 0 Z"
        fill={PEONY}
        stroke={PEONY_DEEP}
        strokeWidth="0.5"
        strokeLinejoin="round"
      />
      <path
        d="M-7 -1.2 C-9.4 1 -10 3.6 -10.4 6.6 L-8.6 6.4 C-8.4 4 -7.6 2 -6 0.2 Z"
        fill={PEONY}
        stroke={PEONY_DEEP}
        strokeWidth="0.5"
        strokeLinejoin="round"
      />
    </g>
    <ellipse className="md-brim" cx="0" cy="0" rx="11" ry="2.6" fill={STRAW} stroke={STRAW_DEEP} strokeWidth="0.8" />
    <path d="M-7 -0.4 C-7 -6 -4 -8 0 -8 C4 -8 7 -6 7 -0.4 C3 0.6 -3 0.6 -7 -0.4 Z" fill={STRAW} stroke={STRAW_DEEP} strokeWidth="0.8" />
    <path d="M-7 -1.8 C-3 -0.8 3 -0.8 7 -1.8 L7 -3.6 C3 -2.6 -3 -2.6 -7 -3.6 Z" fill={PEONY} stroke={PEONY_DEEP} strokeWidth="0.5" />
    <path d="M-4.6 -5.4 C-3 -6.8 -1.4 -7.2 0.4 -7.2" stroke={WHITE} strokeWidth="0.8" fill="none" strokeLinecap="round" opacity="0.6" />
    {flower(5.4, -3.6, 3.4, 5, PEONY_LIGHT, PEONY_DEEP)}
  </g>
);

// A duckling standing, its feet on the ground at (x, y), facing right. `r` 1 is about 28 wide and 27 high. `hold`: what
// it carries in its bill, drawn from the bill's tip at (15, -18.8).
const duckling = (x: number, y: number, r: number, hold?: ReactNode, onHead?: ReactNode) => (
  <g transform={`translate(${x} ${y}) scale(${r})`}>
    <path d="M-1.6 -2.6 L-2.2 -0.6 M2.4 -2.6 L3 -0.6" stroke={BILL} strokeWidth="1.1" strokeLinecap="round" />
    <path className="md-foot" d="M-4.8 0 L0 0 L-2.2 -1.5 Z" fill={BILL} stroke={BILL_DEEP} strokeWidth="0.5" strokeLinejoin="round" />
    <path className="md-foot" d="M0.6 0 L5.4 0 L3 -1.5 Z" fill={BILL} stroke={BILL_DEEP} strokeWidth="0.5" strokeLinejoin="round" />
    <path d="M-8.8 -11 L-12.4 -14.6 L-8 -14 Z" fill={DUCKLING} stroke={DUCKLING_DEEP} strokeWidth="0.7" strokeLinejoin="round" />
    <path
      d="M-9 -10 C-9 -15 -4 -17 1 -16 C6 -15 9 -12 9 -8 C9 -4 5 -2.2 0 -2.2 C-5 -2.2 -9 -5 -9 -10 Z"
      fill={DUCKLING}
      stroke={DUCKLING_DEEP}
      strokeWidth="0.8"
    />
    <path d="M-4 -10 C0 -13 4 -11 4.4 -8 C1.4 -6 -2 -6.4 -4 -10 Z" fill={DUCKLING_DEEP} opacity="0.35" />
    <circle cx="5.6" cy="-19" r="5.6" fill={DUCKLING} stroke={DUCKLING_DEEP} strokeWidth="0.8" />
    <path
      d="M4 -24.4 C4.4 -27 6.4 -27.6 7 -25.4 M5.6 -24.6 C6.6 -26.6 8.4 -26.2 8.2 -24.4"
      stroke={DUCKLING_DEEP}
      strokeWidth="0.7"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M1.6 -21.4 C2.6 -23 4.4 -23.6 6 -23.2" stroke={DUCKLING_LIGHT} strokeWidth="1" fill="none" strokeLinecap="round" />
    {hold}
    <path
      className="md-bill"
      d="M10.4 -20 C12.6 -20.6 15 -20 15.6 -18.8 C14.6 -17.4 12.4 -17.2 10.4 -17.6 Z"
      fill={BILL}
      stroke={BILL_DEEP}
      strokeWidth="0.5"
      strokeLinejoin="round"
    />
    {eye(7.6, -20.4, 1.15)}
    <ellipse cx="8.6" cy="-16.8" rx="1.3" ry="0.8" fill={CHEEK} opacity="0.8" />
    {onHead}
  </g>
);

// What the first duckling carries: a pink tulip on its stem, the stem's foot in its bill.
const giftTulip = (
  <g className="md-gift">
    <path
      className="md-stem"
      d="M13.6 -18.8 C15.6 -22 16.8 -25 17 -28.4"
      stroke={LEAF_DEEP}
      strokeWidth="1"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M15.6 -22.6 C18 -23.6 19.6 -23 20.4 -21.6 C18.6 -21 17 -21.4 15.6 -22.6 Z" fill={LEAF} stroke={LEAF_DEEP} strokeWidth="0.5" />
    {tulip(17.1, -28.6, 0.42, PEONY, PEONY_DEEP, 8)}
  </g>
);

// ---- The duck and her ducklings: the crosser ----

export const DUCKS_BOX = "0 0 200 60";

// Mother duck, a mallard in her garden bonnet, her feet on the ground at y 57.5, facing right.
const mom = (
  <g className="md-waddle md-mom">
    <path d="M150 54 L149.4 56.2 M160 54 L160.6 56.2" stroke={BILL} strokeWidth="1.6" strokeLinecap="round" />
    <path
      className="md-foot"
      d="M144 57.5 L152.6 57.5 L149.4 55.2 Z"
      fill={BILL}
      stroke={BILL_DEEP}
      strokeWidth="0.6"
      strokeLinejoin="round"
    />
    <path
      className="md-foot"
      d="M157 57.5 L165.6 57.5 L162.4 55.2 Z"
      fill={BILL}
      stroke={BILL_DEEP}
      strokeWidth="0.6"
      strokeLinejoin="round"
    />
    <path
      d="M124 30 C130 34 134 33 140 32 C150 30 162 30 170 33 C180 37 184 44 180 49 C176 54 166 55 152 55 C140 55 130 52 127 45 C125 40 122 35 124 30 Z"
      fill={DUCK}
      stroke={DUCK_DEEP}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M164 36 C165 28 168 24 172 22 L180 26 C178 30 176.6 34 177 39 Z" fill={DUCK} />
    <path d="M168 47 C172 49 177 48 180 45" stroke={DUCK_LIGHT} strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.8" />
    {[
      [133, 39],
      [139, 44],
      [147, 37],
      [167, 41],
      [172, 46],
      [160, 50],
      [146, 51],
    ].map(([x, y]) => (
      <path
        key={`${x} ${y}`}
        d={`M${x - 1.6} ${y} Q${x} ${y - 1.6} ${x + 1.6} ${y}`}
        stroke={DUCK_DEEP}
        strokeWidth="0.8"
        fill="none"
        opacity="0.7"
      />
    ))}
    <path
      d="M168 40 C163 34 150 32 140 35 C134 37 130 39 127.6 41 L133.6 41.6 L129.6 44.6 L136 44.4 L133.4 47.6 L141 46.6 C150 48.4 162 47 168 40 Z"
      fill={DUCK_DEEP}
      opacity="0.88"
      strokeLinejoin="round"
    />
    <path d="M136.6 43.4 C141 44.6 146 44.8 150.4 44 L149.8 41.6 C145.4 42.4 140.8 42.2 137 41.2 Z" fill={SPECULUM} />
    <path d="M137 41.2 C140.8 42.2 145.4 42.4 149.8 41.6" stroke={WHITE} strokeWidth="0.6" fill="none" strokeLinecap="round" />
    <path d="M144 38.4 C150 36.4 157 36.8 162 39" stroke={DUCK_LIGHT} strokeWidth="0.8" fill="none" strokeLinecap="round" opacity="0.7" />
    <circle className="md-head" cx="176" cy="19" r="9.5" fill={DUCK} stroke={DUCK_DEEP} strokeWidth="1" />
    <path d="M167.4 16 Q176 13.6 185.2 17.6" stroke={DUCK_DEEP} strokeWidth="1.6" fill="none" strokeLinecap="round" opacity="0.75" />
    <path
      d="M183.4 17.6 C188 16.6 194 16.8 197 19.4 C196 22 189 23.2 183.4 23 Z"
      fill={BILL}
      stroke={BILL_DEEP}
      strokeWidth="0.7"
      strokeLinejoin="round"
    />
    <path
      d="M186 18.6 C188.6 18 191 18.2 192.6 18.8"
      stroke={BILL_DEEP}
      strokeWidth="0.9"
      fill="none"
      strokeLinecap="round"
      opacity="0.6"
    />
    {eye(179.4, 18.4, 1.9)}
    <ellipse cx="180.6" cy="23.6" rx="2.4" ry="1.4" fill={CHEEK} opacity="0.85" />
    {bonnet(175, 11, 1, "md-ribbon")}
  </g>
);

// The last duckling hops to keep up, with dashes behind it.
const hurrying = (
  <g className="md-hop">
    <g className="md-dash" stroke={DUCKLING_DEEP} strokeWidth="1.1" strokeLinecap="round" opacity="0.9">
      <path d="M8 44 H14 M5 49 H13 M9 54 H15" />
    </g>
    {duckling(28, 57.5, 0.8)}
  </g>
);

export const ducks = (
  <>
    {moves}
    {hurrying}
    <g className="md-waddle md-three">
      {duckling(51, 57.5, 0.84, undefined, <g transform="translate(5.4 -25.6)">{flower(0, 0, 3.6, 5, WHITE, "#b8b0c0")}</g>)}
    </g>
    <g className="md-waddle md-two">{duckling(75, 57.5, 0.88)}</g>
    <g className="md-waddle md-one">{duckling(100, 57.5, 0.94, giftTulip)}</g>
    {mom}
    <g className="md-sparkle">{glint(120, 14, 3.4, BUTTER)}</g>
    <g className="md-sparkle md-sparkle-late">{glint(126, 6, 2.4, PEONY_LIGHT)}</g>
  </>
);

// ---- The flowerpot in the corner ----

export const flowerpot = (
  <>
    {moves}
    <g className="md-sway md-sway-left">
      <path d="M25 38 C24 33 21.6 30 18.4 26.6" stroke={LEAF_DEEP} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      {tulip(18, 27, 1, LILAC, LILAC_DEEP, -20)}
    </g>
    <g className="md-sway md-sway-right">
      <path d="M39 38 C40 33 42.4 30 45.6 26.6" stroke={LEAF_DEEP} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      {tulip(46, 27, 1, PEACH, PEACH_DEEP, 20)}
    </g>
    <g className="md-sway md-sway-middle">
      <g className="md-bow">
        <path d="M32 38 V25" stroke={LEAF_DEEP} strokeWidth="1.7" fill="none" strokeLinecap="round" />
        {tulip(32, 25, 1.1, PEONY, PEONY_DEEP, 0, "md-bloom")}
        <g className="md-visit" opacity="0">
          <g transform="translate(32 15.6) scale(1.5)">{butterfly(LILAC, LILAC_DEEP, "md-flap")}</g>
        </g>
        <g className="md-rise" opacity="0">
          <path d={heartPath(45.4, 13, 2.4)} fill={PEONY} stroke={PEONY_DEEP} strokeWidth="0.6" />
        </g>
      </g>
    </g>
    {blade(22, 38, 13, -6)}
    {blade(38.6, 38, 12, 7)}
    {blade(29.6, 38, 9, -3)}
    <ellipse cx="32" cy="38.6" rx="16.4" ry="2.4" fill={SOIL} />
    <path
      d="M15.6 43.6 L48.4 43.6 L45 61.6 Q44.6 63 43.2 63 L20.8 63 Q19.4 63 19 61.6 Z"
      fill={CLAY}
      stroke={CLAY_DEEP}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M19.6 46.6 L22 60" stroke={CLAY_LIGHT} strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />
    <path d={heartPath(32.6, 52.6, 5.4)} fill={PEONY} stroke={WHITE} strokeWidth="1" strokeDasharray="1.2 1" />
    <rect className="md-rim" x="13" y="37.6" width="38" height="6.4" rx="1.8" fill={CLAY} stroke={CLAY_DEEP} strokeWidth="1" />
    <path d="M16 39.6 H40" stroke={CLAY_LIGHT} strokeWidth="1" strokeLinecap="round" opacity="0.8" />
    <g className="md-sparkle">{glint(7, 30, 2.8, BUTTER)}</g>
    <g className="md-sparkle md-sparkle-late">{glint(57, 33, 2.4, WHITE)}</g>
  </>
);

// ---- The hen beside "Thank you" ----

// Pearls on a string, under her head.
const pearls = Array.from({ length: 8 }, (_, nth) => nth / 7).map((t) => (
  <circle
    key={t}
    cx={33.4 + 13.6 * t}
    cy={26.8 + 2.6 * Math.sin(Math.PI * t)}
    r="1.15"
    fill={PEARL}
    stroke={PEARL_EDGE}
    strokeWidth="0.4"
  />
));

// The hen, facing right: her tail, body, head, comb, beak, and pearls. `front`: what she holds, drawn over her.
const henWith = (front: ReactNode) => (
  <>
    <ellipse cx="31" cy="61.6" rx="21" ry="2.2" fill={HEN_DEEP} opacity="0.25" />
    <path d="M24.6 57 L23.6 60.6 M34.6 57 L35.6 60.6" stroke={BILL} strokeWidth="1.5" strokeLinecap="round" />
    <path d="M20.4 61 L26.6 61 M22 61 L23.2 58.8 M25 61 L23.8 58.8" stroke={BILL} strokeWidth="1.1" strokeLinecap="round" />
    <path d="M32.4 61 L38.6 61 M34 61 L35.2 58.8 M37 61 L35.8 58.8" stroke={BILL} strokeWidth="1.1" strokeLinecap="round" />
    <path d="M15 35 C8 29 7 19 11.4 12.6 C14 20 17 25 22 29 Z" fill={HEN_DEEP} stroke={HEN_DEEP} strokeWidth="0.8" strokeLinejoin="round" />
    <path
      d="M16.6 33 C12.4 26 13 18 16.6 14 C17.6 21 20 25 24 28.6 Z"
      fill={HEN}
      stroke={HEN_DEEP}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    <path
      d="M14 34 C14 26 22 22 30 24 C36 25 40 28 44 34 C50 42 50 52 42 57 C36 60 24 60 18 56 C12 51 12 42 14 34 Z"
      fill={HEN}
      stroke={HEN_DEEP}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M30 46 C34 52 40 54 45 52 C46 47 45 42 42 38 C38 41 33 43 30 46 Z" fill={HEN_LIGHT} opacity="0.8" />
    <path d="M33 27 C35 31 41 31 44 28" fill={HEN} />
    <circle cx="40" cy="19" r="9.5" fill={HEN} stroke={HEN_DEEP} strokeWidth="1" />
    <path d="M33.4 25.6 C36 29.4 43 29.6 47 26" fill={HEN} />
    <path
      d="M34.4 11.6 C33 6.6 37 5.2 38.4 9 C38.4 3.8 43.8 3.8 43.4 9 C45.4 5.6 48.8 8 46.2 12.4 C42 10.6 38 10.6 34.4 11.6 Z"
      fill={COMB}
      stroke="#a8261e"
      strokeWidth="0.7"
      strokeLinejoin="round"
    />
    <path d="M48.4 17.4 L54.8 19.8 L48.4 22.4 Z" fill={BUTTER} stroke={BUTTER_DEEP} strokeWidth="0.7" strokeLinejoin="round" />
    <path d="M48 22.6 C48.6 26 47.2 27.8 45.6 26.6 C45 25.2 45.6 23.6 48 22.6 Z" fill={COMB} stroke="#a8261e" strokeWidth="0.5" />
    {eye(44, 17, 1.9)}
    <path d="M41.4 13.8 Q44 12.6 46.2 14" stroke={HEN_DEEP} strokeWidth="0.7" fill="none" strokeLinecap="round" />
    <ellipse cx="44.6" cy="22" rx="2.1" ry="1.2" fill={CHEEK} opacity="0.85" />
    {pearls}
    {front}
  </>
);

// Her wing, round her bouquet's wrap at (46, 48).
const holdingWing = (
  <>
    <path
      d="M22 37 C28 32 40 34 47 41 C49 44 47.4 48 44 48 C36 49 27 47 22.6 43 C20.6 41 20.6 38.6 22 37 Z"
      fill={HEN_WING}
      stroke={HEN_DEEP}
      strokeWidth="0.7"
    />
    <path
      d="M26 40 C31 39 37 40 42 43.6 M27 44 C31.6 44 36.6 45 40.6 46.6"
      stroke={HEN_LIGHT}
      strokeWidth="0.8"
      fill="none"
      strokeLinecap="round"
      opacity="0.7"
    />
  </>
);

// A bouquet in a paper wrap with a bow; the wrap's foot at (48, 59).
const bouquet = (
  <g className="md-bouquet">
    <path
      d="M44.4 40.6 C43 36 44 32.6 46 31 M51 39 C52 34.6 54 33 56.4 32.6"
      stroke={LEAF_DEEP}
      strokeWidth="0.9"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M42 41 C40 37 41 34.4 43 33.6 C44 36 44 38.6 43.6 41 Z" fill={LEAF} stroke={LEAF_DEEP} strokeWidth="0.6" />
    <path d="M58 39.4 C60.4 36.6 61.6 34 61 32 C58.6 33.6 57.4 36.4 57 39 Z" fill={LEAF} stroke={LEAF_DEEP} strokeWidth="0.6" />
    {tulip(46.6, 34.6, 0.52, PEONY, PEONY_DEEP, -10)}
    {tulip(55.6, 34, 0.5, LILAC, LILAC_DEEP, 14)}
    {flower(51.2, 31.4, 3.6, 8, WHITE, "#b8b0c0")}
    {flower(58.6, 39.6, 2.6, 5, SKY, SKY_DEEP)}
    {flower(43.4, 40.4, 2.4, 5, PEACH, PEACH_DEEP)}
    <path d="M41 40 L60 38 L50.6 59.4 Q49.4 61 48.2 59.6 Z" fill={PAPER} stroke={PAPER_EDGE} strokeWidth="0.8" strokeLinejoin="round" />
    <path d="M41 40 L50 46 L60 38" stroke={PAPER_EDGE} strokeWidth="0.6" fill="none" strokeLinejoin="round" />
    <path
      d="M47.4 50 C44.4 47.6 42.6 49.6 44.4 51.2 C45.4 52 46.6 51.4 47.4 50.4 C48.2 51.6 50 52.4 51 51.2 C52.2 49.6 50 47.6 47.4 50 Z"
      fill={PEONY}
      stroke={PEONY_DEEP}
      strokeWidth="0.5"
    />
    <path d="M47 51 L45.4 55.4 M48.2 51 L50.6 55" stroke={PEONY_DEEP} strokeWidth="1" strokeLinecap="round" />
  </g>
);

// Her chick, in front of her at the left, looking up at her.
const chick = (
  <g className="md-chick">
    <path d="M9.6 59.6 L9 61.4 M12.6 59.6 L13.2 61.4" stroke={BILL} strokeWidth="0.9" strokeLinecap="round" />
    <ellipse cx="11" cy="55.4" rx="5.8" ry="4.6" fill={DUCKLING} stroke={DUCKLING_DEEP} strokeWidth="0.7" />
    <circle cx="13" cy="48.6" r="4" fill={DUCKLING} stroke={DUCKLING_DEEP} strokeWidth="0.7" />
    <path d="M12.2 44.8 C12.4 43.2 13.6 42.8 14.2 43.8" stroke={DUCKLING_DEEP} strokeWidth="0.6" fill="none" strokeLinecap="round" />
    <path d="M16.6 47.2 L19.4 47.4 L16.8 49.2 Z" fill={BUTTER} stroke={BUTTER_DEEP} strokeWidth="0.5" strokeLinejoin="round" />
    {eye(14.6, 47.4, 0.95)}
    <path d="M8 55 C10 53 13 53.4 14 55.6" stroke={DUCKLING_DEEP} strokeWidth="0.7" fill="none" strokeLinecap="round" />
  </g>
);

// Beside "Thank you", in the welcome, and in the link's picture: the hen in her pearls holds her bouquet, and her chick
// looks up at her.
export const hen = henWith(
  <>
    {bouquet}
    {holdingWing}
    {chick}
  </>,
);

// A line of words on the card, `length` wide about its middle.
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

// A wing that holds the card's edge at (x, y), from her side `side`: it tapers to the card, with feathers on its back.
const wingTip = (x: number, y: number, side: 1 | -1) => (
  <path
    className="md-wing-tip"
    d={`M${x - side * 4.4} ${y - 7.4} C${x - side * 1} ${y - 6.6} ${x + side * 2.2} ${y - 2.4} ${x + side * 2.4} ${y + 0.6} C${x + side * 1.6} ${y + 4} ${x - side * 1.6} ${y + 6.6} ${x - side * 4.6} ${y + 7} C${x - side * 6.2} ${y + 5.4} ${x - side * 5.4} ${y + 3.4} ${x - side * 6.4} ${y + 2} C${x - side * 7.4} ${y} ${x - side * 6} ${y - 1.6} ${x - side * 6.6} ${y - 3.4} C${x - side * 7} ${y - 5.4} ${x - side * 5.6} ${y - 6.8} ${x - side * 4.4} ${y - 7.4} Z`}
    fill={HEN_DEEP}
    stroke={HEN_DEEP}
    strokeWidth="0.6"
    strokeLinejoin="round"
  />
);

// After a reply: the hen holds up a card her chicks made, with a heart in each top corner, and it says so.
const card = (lines: ReactNode) =>
  henWith(
    <>
      <rect className="md-card" x="7" y="30.4" width="50" height="25.4" rx="1.6" fill={PAPER} stroke={PEONY_DEEP} strokeWidth="0.9" />
      <rect x="9" y="32.4" width="46" height="21.4" rx="1" fill="none" stroke={PEONY} strokeWidth="0.6" strokeDasharray="1.4 1" />
      <path d={heartPath(12.4, 35.6, 1.7)} fill={PEONY} />
      <path d={heartPath(51.6, 35.6, 1.7)} fill={LILAC} />
      {lines}
      {wingTip(7.6, 44, 1)}
      {wingTip(56.4, 44, -1)}
    </>,
  );
export const seeYouThere = card(
  <>
    {words("SEE YOU", 42.4, 8, 30, INK)}
    {words("THERE!", 51.6, 8.4, 28, CARD_WORDS)}
  </>,
);
export const missYou = card(
  <>
    {words("WE'LL", 42.4, 8, 22, INK)}
    {words("MISS YOU", 51.6, 8.4, 36, CARD_WORDS)}
  </>,
);

// ---- What falls ----

export const carnation = (
  <>
    <path d="M32 60 C31 50 31 40 32 30" stroke={LEAF_DEEP} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    <path d="M32 50 C26 47 22 48 19 51 C24 53 28 52.6 32 50 Z" fill={LEAF} stroke={LEAF_DEEP} strokeWidth="1" />
    <path d="M31.6 43 C37 40 41 41 44 44 C39 46 35 45.6 31.6 43 Z" fill={LEAF} stroke={LEAF_DEEP} strokeWidth="1" />
    {carnationHead(32, 22, 2, PEONY, PEONY_DEEP)}
  </>
);

export const tulipPink = (
  <>
    <path d="M32 60 C31 50 31.6 42 32 34" stroke={LEAF_DEEP} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    {blade(27, 60, 22, -8)}
    {tulip(32, 33, 2.4, PEONY, PEONY_DEEP)}
  </>
);

export const tulipLilac = (
  <>
    <path d="M32 60 C33 50 32.4 42 32 34" stroke={LEAF_DEEP} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    {blade(33, 60, 20, 9)}
    {tulip(32, 33, 2.4, LILAC, LILAC_DEEP)}
  </>
);

export const daisy = (
  <>
    {flower(32, 30, 26, 12, WHITE, "#a9a2b6")}
    <g className="md-sparkle">{glint(54, 9, 4, BUTTER)}</g>
  </>
);

export const forgetMeNots = (
  <>
    <path d="M30 62 C30 50 26 40 20 32 M30 50 C36 44 42 40 46 38" stroke={LEAF_DEEP} strokeWidth="1.8" fill="none" strokeLinecap="round" />
    {flower(20, 26, 13, 5, SKY, SKY_DEEP)}
    {flower(43, 30, 11, 5, SKY, SKY_DEEP, BUTTER, 20)}
    {flower(32, 16, 9, 5, "#a9d4f6", SKY_DEEP, BUTTER, -12)}
    {flower(44, 49, 7, 5, SKY, SKY_DEEP, BUTTER, 30)}
  </>
);

export const peony = (
  <>
    <path
      d="M10 46 C16 40 22 40 26 44 C21 48 15 49 10 46 Z M54 46 C48 40 42 40 38 44 C43 48 49 49 54 46 Z"
      fill={LEAF}
      stroke={LEAF_DEEP}
      strokeWidth="1"
    />
    {[0, 72, 144, 216, 288].map((turn) => (
      <ellipse
        key={turn}
        cx="32"
        cy="18"
        rx="10"
        ry="12"
        transform={`rotate(${turn} 32 32)`}
        fill={PEONY}
        stroke={PEONY_DEEP}
        strokeWidth="1.2"
      />
    ))}
    {[36, 108, 180, 252, 324].map((turn) => (
      <ellipse
        key={turn}
        cx="32"
        cy="23"
        rx="7"
        ry="8.6"
        transform={`rotate(${turn} 32 32)`}
        fill={PEONY_LIGHT}
        stroke={PEONY_DEEP}
        strokeWidth="1"
      />
    ))}
    <circle cx="32" cy="32" r="6.4" fill={PEONY} stroke={PEONY_DEEP} strokeWidth="1" />
    <path
      d="M29 31 C30.4 28.6 33.6 28.6 35 31 M28.6 34 C31 36 33 36 35.4 34"
      stroke={PEONY_DEEP}
      strokeWidth="1"
      fill="none"
      strokeLinecap="round"
    />
  </>
);

export const pinkPetal = petal(PEONY, PEONY_DEEP, -24);
export const lilacPetal = petal(LILAC_LIGHT, LILAC_DEEP, 32);
export const peachPetal = petal(PEACH, PEACH_DEEP, 10);

export const flutter = <g transform="translate(32 44) scale(3.2)">{butterfly(LILAC, LILAC_DEEP)}</g>;

// A card the children made, folded, with a heart on its front.
export const homemadeCard = (
  <>
    <path d="M10 16 L32 12 L32 54 L10 58 Z" fill={PEONY_LIGHT} stroke={PEONY_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M32 12 L54 16 L54 58 L32 54 Z" fill={PAPER} stroke={PEONY_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <path d={heartPath(43, 33, 8)} fill={PEONY} stroke={PEONY_DEEP} strokeWidth="1.2" />
    <path d="M37 47 C40 45.6 44 47.4 48 46" stroke={LILAC_DEEP} strokeWidth="1.4" fill="none" strokeLinecap="round" />
    <g className="md-sparkle">{glint(54, 9, 4.4, BUTTER)}</g>
  </>
);

// A garden sun hat, with a ribbon and flowers.
export const sunHat = (
  <>
    <ellipse cx="32" cy="38" rx="27" ry="10" fill={STRAW} stroke={STRAW_DEEP} strokeWidth="1.4" />
    <path d="M18 37 C18 22 24 17 32 17 C40 17 46 22 46 37 C38 40 26 40 18 37 Z" fill={STRAW} stroke={STRAW_DEEP} strokeWidth="1.4" />
    <path d="M18 33.6 C26 36.6 38 36.6 46 33.6 L46.4 29 C38 32 26 32 17.6 29 Z" fill={LILAC} stroke={LILAC_DEEP} strokeWidth="1" />
    <path d="M22 25 C24 21 28 19.4 31 19.4" stroke={WHITE} strokeWidth="1.6" fill="none" strokeLinecap="round" opacity="0.6" />
    {flower(42, 31, 6.4, 5, PEONY, PEONY_DEEP)}
    {flower(36, 33.6, 4.4, 5, WHITE, "#a9a2b6")}
  </>
);

// A posy in a paper wrap, tied with a bow.
export const posy = (
  <>
    {tulip(25, 22, 1.4, PEONY, PEONY_DEEP, -14)}
    {tulip(40, 21, 1.4, LILAC, LILAC_DEEP, 14)}
    {flower(32, 16, 8, 8, WHITE, "#a9a2b6")}
    {flower(21, 31, 5, 5, SKY, SKY_DEEP)}
    {flower(43, 31, 5, 5, PEACH, PEACH_DEEP)}
    <path d="M17 30 L47 30 L34.6 60 Q32 62 29.4 60 Z" fill={PAPER} stroke={PAPER_EDGE} strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M17 30 L32 38 L47 30" stroke={PAPER_EDGE} strokeWidth="1" fill="none" strokeLinejoin="round" />
    <path
      d="M32 45 C26 40 22 44 26 47 C28 48.6 30.4 47.4 32 45.6 C33.6 47.4 36 48.6 38 47 C42 44 38 40 32 45 Z"
      fill={PEONY}
      stroke={PEONY_DEEP}
      strokeWidth="1"
    />
  </>
);

// Lily of the valley: little white bells on an arching stem.
export const lilyOfTheValley = (
  <>
    <path d="M18 60 C14 40 22 22 40 14 M20 60 C30 52 34 40 32 26" stroke={LEAF_DEEP} strokeWidth="1.8" fill="none" strokeLinecap="round" />
    <path d="M22 60 C34 54 46 40 48 26 C40 34 30 44 22 60 Z" fill={LEAF} stroke={LEAF_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    {[
      [22, 26],
      [28, 21],
      [34, 17],
      [40, 14],
    ].map(([x, y]) => (
      <g key={`${x} ${y}`}>
        <path d={`M${x} ${y} V${y + 3}`} stroke={LEAF_DEEP} strokeWidth="1" />
        <path
          d={`M${x - 3.4} ${y + 9} C${x - 3.6} ${y + 4} ${x - 2} ${y + 2.6} ${x} ${y + 2.6} C${x + 2} ${y + 2.6} ${x + 3.6} ${y + 4} ${x + 3.4} ${y + 9} L${x + 2} ${y + 8} L${x} ${y + 9.4} L${x - 2} ${y + 8} Z`}
          fill={WHITE}
          stroke="#a9a2b6"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
      </g>
    ))}
  </>
);

// A duckling floats down under a tulip, held upside down like a parasol, its stem's foot in the duckling's bill.
export const floatingDuckling = (
  <>
    <path
      className="md-stem"
      d="M40.6 17 C40.2 25 40.4 31 40.6 37.4"
      stroke={LEAF_DEEP}
      strokeWidth="1.4"
      fill="none"
      strokeLinecap="round"
    />
    <g transform="rotate(180 40.4 6)">{tulip(40.4, 6, 1.4, PEONY, PEONY_DEEP)}</g>
    {duckling(22, 62, 1.3)}
    <g className="md-sparkle">{glint(10, 14, 3.6, BUTTER)}</g>
    {glint(56, 26, 2.4, PEONY_LIGHT)}
  </>
);

// A duckling by itself, with a heart over it: for the maker's line.
export const littleDuckling = (
  <>
    {duckling(26, 61, 1.8)}
    <path d={heartPath(50, 12, 5.4)} fill={PEONY} stroke={PEONY_DEEP} strokeWidth="1" />
  </>
);

// ---- The eight small ones: petals, with a little heart and a little flower among them. ----

const smallPetal = (key: string, fill: string, tilt: number) => (
  <path key={key} d="M32 8 C46 14 52 32 42 48 C38 54 26 54 22 48 C12 32 18 14 32 8 Z" fill={fill} transform={`rotate(${tilt} 32 32)`} />
);
export const small: ReactNode[] = [
  smallPetal("a", PEONY, -20),
  smallPetal("b", LILAC, 30),
  smallPetal("c", PEONY_LIGHT, 0),
  <path key="d" d={heartPath(32, 30, 22)} fill={PEONY_DEEP} />,
  smallPetal("e", PEACH, 50),
  smallPetal("f", LILAC_LIGHT, -40),
  <g key="g">{flower(32, 32, 26, 5, WHITE, "#d9d2e2")}</g>,
  smallPetal("h", BUTTER, 70),
];
