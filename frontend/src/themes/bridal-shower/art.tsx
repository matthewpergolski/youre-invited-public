import type { ReactNode } from "react";
import { eyes, glint, heartPath } from "../../drawing";

// A garden tea party for the bride-to-be. A bumblebee flies across with the bride's bouquet in its legs, on a looping
// trail of blossom. Blossom petals, china teacups, sugar cubes, macarons, and shower gifts fall, and a ladybug floats
// down under a lace parasol. In the corner, a china teapot tips now and then and pours a cup of tea, and a heart of
// steam rises from the cup. Beside "Thank you", a white bunny in a veil and a crown of blossom holds her teacup.

const BLOSSOM = "#f7b6c4";
const BLOSSOM_DEEP = "#c75d78";
const BLOSSOM_LIGHT = "#fde3ea";
// The look's title rose: words in it read at 6.2 to 1 on porcelain.
const ROSE_INK = "#a33d55";
const PEACH = "#f7ab8a";
const PEACH_DEEP = "#c4613c";
const PEACH_LIGHT = "#fdd9c8";
const DUCK_EGG = "#aee0dc";
const DUCK_EGG_DEEP = "#3f8f8a";
const CHINA = "#4f7fc4";
const CHINA_DEEP = "#2b538f";
const CHINA_LIGHT = "#d3e3f6";
const PORCELAIN = "#fffdf9";
const PORCELAIN_EDGE = "#8ea4c2";
const GOLD = "#e2b55a";
const GOLD_DEEP = "#a87c22";
const HONEY = "#ffd24a";
const HONEY_DEEP = "#c9921a";
const BEE_INK = "#3a3340";
// A pale edge round the bee's dark legs and feelers, so that they show on a dark page too.
const HALO = "#fff3c4";
const WING = "#eef8ff";
const WING_EDGE = "#8fb4d4";
const TEA = "#c07a42";
const TEA_DEEP = "#8a5226";
const LEAF = "#8cc47a";
const LEAF_DEEP = "#467f3e";
const FUR = "#fffaf7";
const FUR_EDGE = "#b6a49f";
const FUR_SHADE = "#efe4df";
const EAR_PINK = "#f6b7c4";
const NOSE = "#e98aa0";
const VEIL = "#fbf9ff";
const VEIL_EDGE = "#ada5c6";
const LADYBUG = "#e5484d";
const LADYBUG_DEEP = "#a52a30";
const SUGAR = "#ffffff";
const SUGAR_EDGE = "#c3bccb";
const STRAWBERRY = "#ec4f5f";
const STRAWBERRY_DEEP = "#a8303d";
const SEED = "#fff1a8";
const CHEEK = "#f6a3b8";
const INK = "#2c2a33";
const WHITE = "#ffffff";

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, and each loop ends as it starts. A part that
// turns or grows turns about a point on itself: its own box (`fill-box`), or a point in the drawing's units on a part
// that sits in no moved or placed group.
// - The bee's wings beat about their roots. The bouquet in its legs swings a little about its grip, and its ribbons
//   flutter about their knot. Two petals drop from the bouquet and fade, and blossoms on the trail twinkle.
// - The teapot's moves share one turn of 10 s: past half of it, the pot tips about the front of its foot, tea pours
//   from the spout into the cup, the tea ripples, the pot sets down, and a heart of steam rises from the cup. The
//   stream runs down from the spout, and at its end the last of it falls into the cup. Before the pour, a curl of steam
//   rises from the spout.
// - The bunny's veil sways about the crown it hangs from, and her upright ear twitches now and then. Both rest at the
//   start and the end of their loops: the email's picture shows them, and it starts and ends still.
const moves = (
  <style>{`@media (prefers-reduced-motion: no-preference) {
.bs-flap { transform-box: fill-box; transform-origin: 50% 100%; animation: bs-flap 0.16s ease-in-out infinite }
.bs-flap-late { animation-delay: -0.08s }
.bs-swing { transform-box: view-box; transform-origin: 236px 57px; animation: bs-swing 1.8s ease-in-out infinite }
.bs-flutter { transform-box: fill-box; transform-origin: 100% 0; animation: bs-flutter 0.6s ease-in-out infinite }
.bs-drop { transform-box: fill-box; transform-origin: 50% 50%; animation: bs-drop 2.4s ease-in infinite }
.bs-drop-late { animation-delay: -1.2s }
.bs-twinkle { transform-box: fill-box; transform-origin: 50% 50%; animation: bs-twinkle 1.6s ease-in-out infinite }
.bs-twinkle-2 { animation-delay: -0.55s }
.bs-twinkle-3 { animation-delay: -1.1s }
.bs-tip { transform-box: view-box; transform-origin: 33px 61px; animation: bs-tip 10s ease-in-out infinite }
.bs-lid { animation: bs-lid 10s ease-in-out infinite }
.bs-pour { animation: bs-pour 10s linear infinite }
.bs-ripple { transform-box: fill-box; transform-origin: 50% 50%; animation: bs-ripple 10s ease-out infinite }
.bs-ripple-late { animation-delay: -9.6s }
.bs-steam { animation: bs-steam 10s ease-out infinite }
.bs-cup-heart { animation: bs-cup-heart 10s ease-out infinite }
.bs-veil { transform-box: fill-box; transform-origin: 50% 0; animation: bs-veil 5s ease-in-out infinite }
.bs-twitch { transform-box: fill-box; transform-origin: 50% 100%; animation: bs-twitch 6s ease-in-out infinite }
}
@keyframes bs-flap { 0%, 100% { transform: none } 50% { transform: scaleY(0.45) } }
@keyframes bs-swing { 0%, 100% { transform: rotate(-4deg) } 50% { transform: rotate(5deg) } }
@keyframes bs-flutter { 0%, 100% { transform: none } 50% { transform: rotate(-9deg) } }
@keyframes bs-drop { 0%, 100% { transform: none; opacity: 0 } 15% { opacity: 1 } 85% { transform: translate(-24px, 3px) rotate(-120deg); opacity: 0 } }
@keyframes bs-twinkle { 0%, 100% { transform: scale(0.7); opacity: 0.55 } 50% { transform: scale(1.15); opacity: 1 } }
@keyframes bs-tip { 0%, 50% { transform: none } 56%, 72% { transform: translate(-1px, -3px) rotate(28deg) } 78%, 100% { transform: none } }
@keyframes bs-lid { 0%, 55% { transform: none } 57% { transform: translateY(-1.2px) } 59%, 100% { transform: none } }
@keyframes bs-pour { 0%, 57% { stroke-dashoffset: 1px; opacity: 0 } 59%, 70% { stroke-dashoffset: 0; opacity: 1 } 72%, 100% { stroke-dashoffset: -1px; opacity: 0 } }
@keyframes bs-ripple { 0%, 59% { transform: scale(0.3); opacity: 0 } 60% { transform: scale(0.35); opacity: 0.9 } 67% { transform: scale(1.25); opacity: 0 } 68%, 100% { transform: scale(0.3); opacity: 0 } }
@keyframes bs-steam { 0%, 4% { transform: none; opacity: 0 } 12% { transform: translateY(-1px); opacity: 0.9 } 38% { transform: translate(-1px, -6px); opacity: 0 } 39%, 100% { transform: none; opacity: 0 } }
@keyframes bs-cup-heart { 0%, 79% { transform: none; opacity: 0 } 83% { transform: translateY(-2px); opacity: 1 } 96% { transform: translateY(-10px); opacity: 0 } 97%, 100% { transform: none; opacity: 0 } }
@keyframes bs-veil { 0%, 10%, 90%, 100% { transform: none } 50% { transform: skewX(-5deg) } }
@keyframes bs-twitch { 0%, 30% { transform: none } 33% { transform: rotate(-12deg) } 36% { transform: rotate(4deg) } 39%, 100% { transform: none } }`}</style>
);

// ---- Shapes the look draws more than once ----

// A blossom of five notched petals about (x, y), `r` from its middle to a petal's tip.
const blossom = (x: number, y: number, r: number, fill: string, edge: string, turn = 0) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${r / 10})`}>
    {[0, 72, 144, 216, 288].map((angle) => (
      <path
        key={angle}
        d="M0 -1 C-3.6 -3 -4.6 -7.4 -2.6 -9.6 L0 -8.2 L2.6 -9.6 C4.6 -7.4 3.6 -3 0 -1 Z"
        transform={`rotate(${angle})`}
        fill={fill}
        stroke={edge}
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
    ))}
    <circle r="2" fill={HONEY} stroke={HONEY_DEEP} strokeWidth="0.6" />
  </g>
);

// A garden rose seen from above, about (x, y), `r` across its half: a ring of round petals and a curl in the middle.
const ROSE_RIM = `M10 0 ${Array.from({ length: 7 }, (_, nth) => {
  const [from, to] = [(nth * 2 * Math.PI) / 7, ((nth + 1) * 2 * Math.PI) / 7];
  const middle = (from + to) / 2;
  return `Q${(12.6 * Math.cos(middle)).toFixed(2)} ${(12.6 * Math.sin(middle)).toFixed(2)} ${(10 * Math.cos(to)).toFixed(2)} ${(10 * Math.sin(to)).toFixed(2)}`;
}).join(" ")} Z`;
const rose = (x: number, y: number, r: number, fill: string, edge: string) => (
  <g transform={`translate(${x} ${y}) scale(${r / 11.3})`}>
    <path d={ROSE_RIM} fill={fill} stroke={edge} strokeWidth="1" strokeLinejoin="round" />
    <circle r="6.6" fill={fill} stroke={edge} strokeWidth="0.9" />
    <path
      d="M-4.4 2.4 C-5.4 -2 -2.4 -5 1 -4.4 C4.4 -3.8 5.4 0 3.6 2.4 M-2.2 1.6 C-2.8 -1 -0.6 -2.6 1.4 -2 C3 -1.4 3 0.8 1.6 1.6 M-0.4 0.6 C-0.6 -0.4 0.4 -0.8 0.9 -0.1"
      stroke={edge}
      strokeWidth="0.9"
      fill="none"
      strokeLinecap="round"
    />
  </g>
);

// One leaf, from (x, y) toward `angle` degrees (0 is right), `length` long.
const leaf = (x: number, y: number, length: number, angle: number) => (
  <path
    d={`M0 0 C${length * 0.3} ${-length * 0.32} ${length * 0.7} ${-length * 0.3} ${length} 0 C${length * 0.7} ${length * 0.3} ${length * 0.3} ${length * 0.32} 0 0 Z`}
    transform={`translate(${x} ${y}) rotate(${angle})`}
    fill={LEAF}
    stroke={LEAF_DEEP}
    strokeWidth="0.7"
    strokeLinejoin="round"
  />
);

// A blossom petal as it tumbles: round, with the notch at its tip.
const petal = (fill: string, edge: string, tilt: number) => (
  <g transform={`rotate(${tilt} 32 32)`}>
    <path
      d="M32 58 C16 50 12 30 20 16 C23 11 27 10 29 14 L32 19 L35 14 C37 10 41 11 44 16 C52 30 48 50 32 58 Z"
      fill={fill}
      stroke={edge}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path d="M32 24 C31 34 31 44 32 52" stroke={edge} strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.45" />
    <path d="M23 24 C21.6 30 22 37 24 42" stroke={WHITE} strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.55" />
  </g>
);

// A china teacup on its saucer, the saucer's middle at (x, y), `r` 1 about 30 wide. `pattern`: the colour of the
// flowers painted on it.
const teacup = (x: number, y: number, r: number, pattern: string, patternDeep: string, tea = true) => (
  <g transform={`translate(${x} ${y}) scale(${r})`}>
    <ellipse cx="0" cy="0" rx="15" ry="3.6" fill={PORCELAIN} stroke={PORCELAIN_EDGE} strokeWidth="0.9" />
    <ellipse cx="0" cy="-0.4" rx="10.6" ry="2" fill="none" stroke={GOLD} strokeWidth="0.7" />
    <path
      d="M9.6 -12.6 C14.6 -13.4 16.4 -9.6 14.4 -6.6 C13 -4.6 10.6 -4 8.6 -4.4"
      stroke={PORCELAIN_EDGE}
      strokeWidth="3"
      fill="none"
      strokeLinecap="round"
    />
    <path
      d="M9.6 -12.6 C14.6 -13.4 16.4 -9.6 14.4 -6.6 C13 -4.6 10.6 -4 8.6 -4.4"
      stroke={PORCELAIN}
      strokeWidth="1.6"
      fill="none"
      strokeLinecap="round"
    />
    <path
      d="M-11 -14 C-11 -6 -6.4 -1.4 0 -1.4 C6.4 -1.4 11 -6 11 -14 Z"
      fill={PORCELAIN}
      stroke={PORCELAIN_EDGE}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path d="M-9.6 -10 C-6 -8.6 6 -8.6 9.6 -10" stroke={GOLD} strokeWidth="0.8" fill="none" />
    {blossom(-4.4, -6, 2.6, pattern, patternDeep)}
    {blossom(3.6, -5, 2, pattern, patternDeep, 30)}
    {leaf(0, -5.6, 3, -60)}
    <ellipse cx="0" cy="-14" rx="11" ry="2.4" fill={tea ? TEA : PORCELAIN} stroke={PORCELAIN_EDGE} strokeWidth="0.9" />
    {tea && <ellipse cx="-2.6" cy="-14.4" rx="4" ry="0.8" fill={WHITE} opacity="0.35" />}
    <path d="M-7.4 -11.6 C-7.6 -8 -6.4 -5.4 -4.6 -3.6" stroke={WHITE} strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.8" />
  </g>
);

// ---- The bee with the bouquet: the crosser ----

export const BEE_BOX = "0 0 300 90";

// A band of the bee's stripes from x1 to x2, on its body (cx 232, cy 36, 22 by 17).
const stripe = (x1: number, x2: number) => {
  const half = (x: number) => 17 * Math.sqrt(1 - ((x - 232) / 22) ** 2);
  const [t1, t2, b1, b2] = [36 - half(x1), 36 - half(x2), 36 + half(x1), 36 + half(x2)].map((y) => y.toFixed(2));
  return `M${x1} ${t1} A22 17 0 0 1 ${x2} ${t2} Q${x2 + 3} 36 ${x2} ${b2} A22 17 0 0 1 ${x1} ${b1} Q${x1 + 3} 36 ${x1} ${t1} Z`;
};

// The bouquet, hanging by its handle from the bee's grip at (236, 57): a satin handle tied with a bow, roses and
// blossom below it, drawn a little wider than tall. It swings about the grip.
const hangingBouquet = (
  <g className="bs-swing">
    <g transform="translate(236 57) scale(1.22 1.08) translate(-236 -57)">
      <path
        className="bs-handle"
        d="M234 55.6 L238.6 56.4 L236 66.4 L231.4 65.6 Z"
        fill={PORCELAIN}
        stroke={PORCELAIN_EDGE}
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
      <path d="M235 58.4 L237.8 58.9 M234.4 61 L237.2 61.5 M233.8 63.6 L236.6 64.1" stroke={PORCELAIN_EDGE} strokeWidth="0.5" />
      {leaf(232, 67, 9, 160)}
      {leaf(235, 67, 9, 20)}
      {leaf(233.4, 68, 8, 100)}
      {rose(227, 72.6, 5.4, PEACH, PEACH_DEEP)}
      {rose(239.6, 72.4, 5, BLOSSOM, BLOSSOM_DEEP)}
      {rose(233.4, 79.4, 5.6, PEACH_LIGHT, PEACH_DEEP)}
      {blossom(225.6, 80.4, 3.6, WHITE, "#bdb5c6", 20)}
      {blossom(241.4, 80, 3.4, WHITE, "#bdb5c6", -10)}
      {blossom(233.6, 70.4, 2.8, DUCK_EGG, DUCK_EGG_DEEP)}
      {[
        [222.4, 75.6],
        [244.6, 76],
        [229.6, 85.4],
        [237.8, 85.6],
        [230.4, 68],
      ].map(([x, y]) => (
        <circle key={`${x} ${y}`} cx={x} cy={y} r="1.1" fill={WHITE} stroke="#bdb5c6" strokeWidth="0.4" />
      ))}
      <g className="bs-flutter">
        <path
          d="M233.6 62.6 C228 62 224 64.6 219 63.4 C221.6 66 226.6 66.4 233.4 63.8 Z"
          fill={PEACH}
          stroke={PEACH_DEEP}
          strokeWidth="0.5"
        />
        <path
          d="M233.6 63 C229.4 65.4 226 69.4 221.4 70 C224.6 71.6 228.6 69.6 233.8 64.2 Z"
          fill={PEACH}
          stroke={PEACH_DEEP}
          strokeWidth="0.5"
        />
      </g>
      <path
        className="bs-bow"
        d="M234.6 62.8 C231.4 59.6 229.4 61.6 231 63.6 C231.8 64.4 233.4 64 234.6 63.4 C235.6 64.6 237.4 65.4 238.4 64.2 C239.6 62.2 237.6 60.2 234.6 62.8 Z"
        fill={PEACH}
        stroke={PEACH_DEEP}
        strokeWidth="0.6"
      />
      <circle cx="234.6" cy="63.2" r="1" fill={PEACH_DEEP} />
    </g>
  </g>
);

// The bumblebee, facing right, its front foot gripping the top of the bouquet's handle.
const bee = (
  <>
    <g className="bs-flap">
      <ellipse
        className="bs-wing"
        cx="228"
        cy="14.6"
        rx="8.4"
        ry="12.6"
        transform="rotate(-24 228 14.6)"
        fill={WING}
        stroke={WING_EDGE}
        strokeWidth="0.9"
        opacity="0.92"
      />
    </g>
    <path d="M227 49 L224.6 54.6 M233 51.6 L232 57" stroke={HALO} strokeWidth="3.2" strokeLinecap="round" opacity="0.8" />
    <path d="M227 49 L224.6 54.6 M233 51.6 L232 57" stroke={BEE_INK} strokeWidth="1.8" strokeLinecap="round" />
    <ellipse className="bs-body" cx="232" cy="36" rx="22" ry="17" fill={HONEY} stroke={HONEY_DEEP} strokeWidth="1" />
    <path d={stripe(219, 226)} fill={BEE_INK} />
    <path d={stripe(233, 240)} fill={BEE_INK} />
    <path d="M216 28 C219 23 225 21 230 21.4" stroke={WHITE} strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.6" />
    <path d="M211 37 L205.6 38.4 L211.2 40.4 Z" fill={BEE_INK} strokeLinejoin="round" />
    <path d="M240 50.6 L237.4 54.2" stroke={HALO} strokeWidth="3.2" strokeLinecap="round" opacity="0.8" />
    <path className="bs-leg" d="M240 50.6 L237.4 54.2" stroke={BEE_INK} strokeWidth="1.8" strokeLinecap="round" />
    <circle className="bs-grip" cx="236.3" cy="56.4" r="2.4" fill={BEE_INK} stroke={HALO} strokeWidth="0.7" />
    <path
      d="M258 18.6 C256.6 13 253.6 9.6 250 8.4 M266 18.4 C267.6 12.6 270.6 9 274 8"
      stroke={HALO}
      strokeWidth="2.9"
      fill="none"
      strokeLinecap="round"
      opacity="0.8"
    />
    <path
      d="M258 18.6 C256.6 13 253.6 9.6 250 8.4 M266 18.4 C267.6 12.6 270.6 9 274 8"
      stroke={BEE_INK}
      strokeWidth="1.3"
      fill="none"
      strokeLinecap="round"
    />
    <circle cx="249.4" cy="8.2" r="2.1" fill={BLOSSOM} stroke={BLOSSOM_DEEP} strokeWidth="0.8" />
    <circle cx="274.6" cy="7.8" r="2.1" fill={BLOSSOM} stroke={BLOSSOM_DEEP} strokeWidth="0.8" />
    <circle className="bs-head" cx="262" cy="31" r="13" fill={HONEY} stroke={HONEY_DEEP} strokeWidth="1" />
    {eyes(258.6, 267.6, 29, 2.3, INK)}
    <ellipse cx="255.4" cy="35" rx="2.4" ry="1.5" fill={CHEEK} opacity="0.85" />
    <ellipse cx="270.6" cy="35" rx="2.4" ry="1.5" fill={CHEEK} opacity="0.85" />
    <path d="M259.4 35.6 C261.4 38 264.6 38 266.4 35.6" stroke={INK} strokeWidth="1.1" fill="none" strokeLinecap="round" />
    <g className="bs-flap bs-flap-late">
      <ellipse
        className="bs-wing"
        cx="240.6"
        cy="13"
        rx="8"
        ry="12"
        transform="rotate(16 240.6 13)"
        fill={WING}
        stroke={WING_EDGE}
        strokeWidth="0.9"
        opacity="0.92"
      />
      <path d="M238 6 C239.6 9 240.4 13 240.2 18" stroke={WHITE} strokeWidth="1.4" fill="none" strokeLinecap="round" opacity="0.8" />
    </g>
  </>
);

// Its trail: a looping line of dashes, with blossom along it.
const TRAIL = "M18 58 C40 66 60 64 74 52 C86 42 80 28 70 30 C60 32 62 48 78 54 C104 64 150 58 196 44";

// Two petals drop from the bouquet as it goes, and fade.
const bouquetPetal = (x: number, y: number, fill: string, edge: string, className: string) => (
  <path
    className={className}
    d={`M${x} ${y + 3} C${x - 2.4} ${y + 1.8} ${x - 3} ${y - 1.4} ${x - 1.8} ${y - 3.2} L${x} ${y - 2.4} L${x + 1.8} ${y - 3.2} C${x + 3} ${y - 1.4} ${x + 2.4} ${y + 1.8} ${x} ${y + 3} Z`}
    fill={fill}
    stroke={edge}
    strokeWidth="0.5"
  />
);

export const bumblebee = (
  <>
    {moves}
    <path d={TRAIL} stroke={BLOSSOM_DEEP} strokeWidth="1.6" strokeDasharray="3 4" strokeLinecap="round" fill="none" opacity="0.7" />
    <g className="bs-twinkle">{blossom(30, 62, 4.6, BLOSSOM, BLOSSOM_DEEP, 10)}</g>
    <g className="bs-twinkle bs-twinkle-2">{blossom(70, 30, 4, PEACH_LIGHT, PEACH_DEEP, -20)}</g>
    <g className="bs-twinkle bs-twinkle-3">{blossom(130, 60.6, 4.2, WHITE, "#bdb5c6", 30)}</g>
    <g className="bs-twinkle bs-twinkle-2">{glint(104, 46, 3.4, GOLD)}</g>
    <g className="bs-twinkle">{glint(170, 40, 3, WHITE)}</g>
    {bouquetPetal(224, 82, BLOSSOM, BLOSSOM_DEEP, "bs-drop")}
    {bouquetPetal(240, 82, PEACH, PEACH_DEEP, "bs-drop bs-drop-late")}
    {hangingBouquet}
    {bee}
  </>
);

// ---- The teapot in the corner ----

// The spout's tip at rest, and the point the pot tips about: the front of its foot.
const SPOUT_TIP = [47, 34.7] as const;

// A china teapot, its foot at y 61, its spout to the right.
const teapot = (
  <>
    <path
      d="M11 39.6 C3.4 37.6 0.8 45.6 3.6 50.6 C5.6 54.2 9 55.2 12 53.4"
      stroke={PORCELAIN_EDGE}
      strokeWidth="3.6"
      fill="none"
      strokeLinecap="round"
    />
    <path
      d="M11 39.6 C3.4 37.6 0.8 45.6 3.6 50.6 C5.6 54.2 9 55.2 12 53.4"
      stroke={PORCELAIN}
      strokeWidth="2"
      fill="none"
      strokeLinecap="round"
    />
    <path
      className="bs-spout"
      d="M34.6 46.6 C39 45.6 41.4 41.6 43.2 37.8 L45.6 33.6 L48.4 35.6 L45.8 40.4 C43.6 45.4 40.2 51 35 53.2 Z"
      fill={PORCELAIN}
      stroke={PORCELAIN_EDGE}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <ellipse
      className="bs-spout-tip"
      cx={SPOUT_TIP[0]}
      cy={SPOUT_TIP[1]}
      rx="1.7"
      ry="0.8"
      transform={`rotate(34 ${SPOUT_TIP[0]} ${SPOUT_TIP[1]})`}
      fill={CHINA_DEEP}
    />
    <path d="M14 58 L32 58 L33 61 L13 61 Z" fill={PORCELAIN} stroke={PORCELAIN_EDGE} strokeWidth="0.9" strokeLinejoin="round" />
    <path
      className="bs-pot"
      d="M10 46 C10 36 16 31 23 31 C30 31 36 36 36 46 C36 53 31 58.6 23 58.6 C15 58.6 10 53 10 46 Z"
      fill={PORCELAIN}
      stroke={PORCELAIN_EDGE}
      strokeWidth="1"
    />
    <path d="M10.6 41.4 C16 43.4 30 43.4 35.4 41.4 M10.6 50.2 C16 52.4 30 52.4 35.4 50.2" stroke={GOLD} strokeWidth="0.9" fill="none" />
    <path d="M10.8 44 C16 46 30 46 35.2 44 L35.4 48 C30 50 16 50 10.6 48 Z" fill={CHINA_LIGHT} />
    {blossom(17, 46.4, 3, CHINA, CHINA_DEEP)}
    {blossom(25.4, 47, 3.4, CHINA, CHINA_DEEP, 20)}
    {blossom(32.4, 46, 2.4, CHINA, CHINA_DEEP, 40)}
    <path d="M14.6 37 C16.4 34.4 19 33 21.6 32.8" stroke={WHITE} strokeWidth="1.4" fill="none" strokeLinecap="round" opacity="0.9" />
    <g className="bs-lid">
      <path d="M16 32 C16 27.6 19.4 25.8 23 25.8 C26.6 25.8 30 27.6 30 32 Z" fill={PORCELAIN} stroke={PORCELAIN_EDGE} strokeWidth="0.9" />
      <ellipse cx="23" cy="32" rx="8.6" ry="1.6" fill={PORCELAIN} stroke={PORCELAIN_EDGE} strokeWidth="0.9" />
      <path d="M17.6 30.4 C20 29.4 26 29.4 28.4 30.4" stroke={GOLD} strokeWidth="0.7" fill="none" />
      <circle cx="23" cy="24.4" r="2" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="0.7" />
    </g>
  </>
);

// The cup the tea pours into, on its saucer at the right, its handle toward the pot so that the corner holds it.
const pouredCup = (
  <>
    <ellipse cx="55.5" cy="60.6" rx="8" ry="2" fill={PORCELAIN} stroke={PORCELAIN_EDGE} strokeWidth="0.9" />
    <path
      d="M49.8 53.2 C47 52.8 46.4 55.8 48.6 57 C49.2 57.3 49.8 57.3 50.6 57"
      stroke={PORCELAIN_EDGE}
      strokeWidth="2.2"
      fill="none"
      strokeLinecap="round"
    />
    <path
      d="M49.8 53.2 C47 52.8 46.4 55.8 48.6 57 C49.2 57.3 49.8 57.3 50.6 57"
      stroke={PORCELAIN}
      strokeWidth="1"
      fill="none"
      strokeLinecap="round"
    />
    <path
      className="bs-cup-body"
      d="M49.4 52.2 C49.4 57 52 59.8 55.5 59.8 C59 59.8 61.6 57 61.6 52.2 Z"
      fill={PORCELAIN}
      stroke={PORCELAIN_EDGE}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    {blossom(55.5, 56, 2.2, CHINA, CHINA_DEEP)}
    <ellipse className="bs-tea" cx="55.5" cy="52.2" rx="6.1" ry="1.4" fill={TEA} stroke={PORCELAIN_EDGE} strokeWidth="0.8" />
  </>
);

// Where the tea leaves the spout when the pot is tipped: the tip, turned 28 degrees about the foot's front at (33, 61),
// and lifted by (-1, -3), as `bs-tip` does.
const TIPPED_TIP = (() => {
  const turn = (28 * Math.PI) / 180;
  const [x, y] = [SPOUT_TIP[0] - 33, SPOUT_TIP[1] - 61];
  return [33 + x * Math.cos(turn) - y * Math.sin(turn) - 1, 61 + x * Math.sin(turn) + y * Math.cos(turn) - 3].map((at) => +at.toFixed(2));
})();

export const teapotCorner = (
  <>
    {moves}
    {pouredCup}
    <path
      className="bs-pour"
      opacity="0"
      pathLength="1"
      strokeDasharray="1 1"
      d={`M${TIPPED_TIP[0]} ${TIPPED_TIP[1]} C${TIPPED_TIP[0] + 0.4} ${TIPPED_TIP[1] + 3} ${TIPPED_TIP[0]} ${TIPPED_TIP[1] + 7} ${TIPPED_TIP[0] - 0.1} 52.2`}
      stroke={TEA}
      strokeWidth="2.4"
      fill="none"
      strokeLinecap="round"
    />
    <ellipse
      className="bs-ripple"
      opacity="0"
      cx={TIPPED_TIP[0] - 0.1}
      cy="52.2"
      rx="2.6"
      ry="0.7"
      fill="none"
      stroke={PEACH_LIGHT}
      strokeWidth="0.6"
    />
    <ellipse
      className="bs-ripple bs-ripple-late"
      opacity="0"
      cx={TIPPED_TIP[0] - 0.1}
      cy="52.2"
      rx="2.6"
      ry="0.7"
      fill="none"
      stroke={PEACH_LIGHT}
      strokeWidth="0.6"
    />
    <g className="bs-cup-heart" opacity="0">
      <path d="M54.6 50 C53.4 48.4 55.6 47 54.6 45.2" stroke={PORCELAIN_EDGE} strokeWidth="0.9" fill="none" strokeLinecap="round" />
      <path d={heartPath(56, 41.6, 2.4)} fill={BLOSSOM} stroke={BLOSSOM_DEEP} strokeWidth="0.6" />
    </g>
    <path
      className="bs-steam"
      opacity="0"
      d="M47.2 33 C45.6 30.6 48.6 28.6 47.2 26 C46.2 24.2 47.4 22.6 48.2 22"
      stroke={PORCELAIN_EDGE}
      strokeWidth="1"
      fill="none"
      strokeLinecap="round"
    />
    <g className="bs-tip">{teapot}</g>
    <g className="bs-twinkle">{glint(6, 22, 2.8, GOLD)}</g>
    <g className="bs-twinkle bs-twinkle-3">{glint(59, 30, 2.4, BLOSSOM_LIGHT)}</g>
  </>
);

// ---- The bunny in a veil, beside "Thank you" ----

// The veil, from the crown at the back of her head to the ground behind her, with tulle dots.
const veil = (
  <g className="bs-veil">
    <path
      className="bs-veil-cloth"
      d="M28.4 17.4 C20 18.6 14 26 11 36 C8.4 45 5 53 4.4 60.6 Q7.6 58.8 10.8 60.8 Q14 58.8 17.2 60.8 Q20.4 58.8 23.6 60.8 Q25.6 59.4 27 60.6 C23 50 22.6 32 28.4 17.4 Z"
      fill={VEIL}
      fillOpacity="0.85"
      stroke={VEIL_EDGE}
      strokeWidth="0.7"
      strokeLinejoin="round"
    />
    <path
      d="M25.6 20 C19 28 14.6 42 12.8 58 M25 26 C21.4 36 19.4 46 19.6 58"
      stroke={VEIL_EDGE}
      strokeWidth="0.5"
      fill="none"
      strokeLinecap="round"
      opacity="0.7"
    />
    {[
      [20, 28],
      [15, 38],
      [21, 40],
      [11, 50],
      [16, 52],
      [22, 55],
      [8, 56],
    ].map(([x, y]) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r="0.6" fill={VEIL_EDGE} opacity="0.7" />
    ))}
  </g>
);

// Her crown of blossom, over the roots of her ears.
const crown = (
  <g className="bs-crown">
    {leaf(25, 20, 5, 200)}
    {leaf(43.4, 18.6, 5, -20)}
    {blossom(25.8, 19.4, 2.8, PEACH, PEACH_DEEP)}
    {blossom(29.8, 16.6, 2.6, BLOSSOM, BLOSSOM_DEEP, 20)}
    {blossom(34.2, 15.6, 2.8, WHITE, "#bdb5c6", 40)}
    {blossom(38.6, 16.2, 2.6, DUCK_EGG, DUCK_EGG_DEEP, 10)}
    {blossom(42.4, 18.4, 2.8, BLOSSOM, BLOSSOM_DEEP, -10)}
  </g>
);

// The bunny, a little turned to the right: her veil, body, ears, head, crown, and face. `front`: what she holds.
const bunnyWith = (front: ReactNode) => (
  <>
    <ellipse cx="30" cy="62" rx="22" ry="1.8" fill={FUR_EDGE} opacity="0.3" />
    {veil}
    <path
      className="bs-bunny-body"
      d="M19 61 C15 50 18 38 31 36 C44 36 48 48 45 61 Z"
      fill={FUR}
      stroke={FUR_EDGE}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M24 59 C22.4 52 25 44 31 42 C37.6 44 40 52 38.6 59 Z" fill={FUR_SHADE} opacity="0.6" />
    <ellipse cx="24" cy="60.4" rx="5.6" ry="2.4" fill={FUR} stroke={FUR_EDGE} strokeWidth="0.9" />
    <ellipse cx="40" cy="60.4" rx="5.6" ry="2.4" fill={FUR} stroke={FUR_EDGE} strokeWidth="0.9" />
    <g className="bs-twitch">
      <path
        d="M26.6 19 C24 12.6 23 5.6 25 2.6 C27.4 0.8 30.8 4 31.6 10.4 C32 13.6 31.8 16.4 31.2 19 Z"
        fill={FUR}
        stroke={FUR_EDGE}
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <path d="M27.6 16.6 C26 11.4 25.6 6.8 26.6 4.6 C28 3.8 29.8 7.2 30.2 11.2 C30.4 13.6 30.2 15.6 29.8 16.8 Z" fill={EAR_PINK} />
    </g>
    <g className="bs-flop">
      <path
        d="M36.6 18.8 C37.6 12.4 41 8.2 46 7 C50 6.2 52.4 8.4 50.4 11 C48 13.8 43.8 15.4 41.6 19 Z"
        fill={FUR}
        stroke={FUR_EDGE}
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <path d="M38.8 17 C39.8 12.8 42.4 10 46 9 C48.2 8.6 49.4 9.6 48.2 11 C46 13 42.8 14.6 41 17.4 Z" fill={EAR_PINK} />
    </g>
    <circle className="bs-bunny-head" cx="34" cy="26" r="11" fill={FUR} stroke={FUR_EDGE} strokeWidth="1" />
    {crown}
    {eyes(30.6, 39, 26.2, 1.9, INK)}
    <path d="M34.4 29.4 C35.2 28.8 36.6 28.8 37.4 29.4 C37 30.4 36.4 30.9 35.9 30.9 C35.4 30.9 34.8 30.4 34.4 29.4 Z" fill={NOSE} />
    <path
      d="M35.9 30.9 V31.8 M33.8 32.4 C34.8 33.3 35.9 32.8 35.9 31.8 C35.9 32.8 37 33.3 38 32.4"
      stroke={INK}
      strokeWidth="0.8"
      fill="none"
      strokeLinecap="round"
    />
    <ellipse cx="27.6" cy="30.4" rx="2.4" ry="1.5" fill={CHEEK} opacity="0.85" />
    <ellipse cx="43" cy="30" rx="2.2" ry="1.5" fill={CHEEK} opacity="0.85" />
    <path d="M40.4 31.6 L45 31 M40.4 32.8 L44.8 33.4" stroke={FUR_EDGE} strokeWidth="0.5" strokeLinecap="round" />
    {front}
  </>
);

// Her teacup, on its saucer in her paws.
const heldCup = (
  <g className="bs-cup">
    <ellipse cx="34" cy="47.6" rx="9" ry="2.2" fill={PORCELAIN} stroke={PORCELAIN_EDGE} strokeWidth="0.9" />
    <path
      d="M38.8 41.6 C41.6 41.2 42.6 43.6 41.4 45 C40.6 45.8 39.6 46 38.6 45.8"
      stroke={PORCELAIN_EDGE}
      strokeWidth="1.8"
      fill="none"
      strokeLinecap="round"
    />
    <path
      d="M38.8 41.6 C41.6 41.2 42.6 43.6 41.4 45 C40.6 45.8 39.6 46 38.6 45.8"
      stroke={PORCELAIN}
      strokeWidth="0.8"
      fill="none"
      strokeLinecap="round"
    />
    <path
      d="M28.8 40.4 C28.8 44.6 31 47 34 47 C37 47 39.2 44.6 39.2 40.4 Z"
      fill={PORCELAIN}
      stroke={PORCELAIN_EDGE}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    {blossom(34, 44, 1.8, CHINA, CHINA_DEEP)}
    <ellipse cx="34" cy="40.4" rx="5.2" ry="1.2" fill={TEA} stroke={PORCELAIN_EDGE} strokeWidth="0.7" />
    <circle className="bs-paw" cx="25.4" cy="48" r="2.8" fill={FUR} stroke={FUR_EDGE} strokeWidth="0.9" />
    <circle className="bs-paw" cx="42.6" cy="48" r="2.8" fill={FUR} stroke={FUR_EDGE} strokeWidth="0.9" />
  </g>
);

// Beside "Thank you", in the welcome, and in the link's picture: the bunny in her veil holds her teacup.
export const bunny = (
  <>
    {moves}
    {bunnyWith(heldCup)}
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

// After a reply: the bunny holds up a lace-edged card with blossom in its top corners, and it says so.
const sign = (lines: ReactNode) => (
  <>
    {moves}
    {bunnyWith(
      <>
        <rect className="bs-sign" x="6" y="36" width="52" height="21.4" rx="1.8" fill={PORCELAIN} stroke={BLOSSOM_DEEP} strokeWidth="0.9" />
        <rect x="8" y="38" width="48" height="17.4" rx="1" fill="none" stroke={BLOSSOM} strokeWidth="0.6" strokeDasharray="1.4 1" />
        {blossom(10.4, 39.6, 2.6, BLOSSOM, BLOSSOM_DEEP)}
        {blossom(53.6, 39.6, 2.6, PEACH, PEACH_DEEP, 30)}
        {lines}
        <circle className="bs-sign-paw" cx="11" cy="57.4" r="2.8" fill={FUR} stroke={FUR_EDGE} strokeWidth="0.9" />
        <circle className="bs-sign-paw" cx="53" cy="57.4" r="2.8" fill={FUR} stroke={FUR_EDGE} strokeWidth="0.9" />
      </>,
    )}
  </>
);
export const seeYouThere = sign(
  <>
    {words("SEE YOU", 45.6, 8, 30, INK)}
    {words("THERE!", 54, 8.4, 26, ROSE_INK)}
  </>,
);
export const missYou = sign(
  <>
    {words("WE'LL", 45.6, 8, 22, INK)}
    {words("MISS YOU", 54, 8.4, 34, ROSE_INK)}
  </>,
);

// ---- What falls ----

export const teacupBlue = (
  <>
    {teacup(32, 54, 1.5, CHINA, CHINA_DEEP)}
    <path d={heartPath(32, 14, 5)} fill={BLOSSOM} stroke={BLOSSOM_DEEP} strokeWidth="1" />
    <path
      d="M28 26 C26.6 24 29 22.6 28 20.6 M36 26 C34.6 24 37 22.6 36 20.6"
      stroke={PORCELAIN_EDGE}
      strokeWidth="1.2"
      fill="none"
      strokeLinecap="round"
    />
  </>
);

export const teacupBlossom = teacup(32, 52, 1.5, BLOSSOM, BLOSSOM_DEEP);

export const blossomPetal = petal(BLOSSOM, BLOSSOM_DEEP, -22);
export const peachPetal = petal(PEACH, PEACH_DEEP, 26);
export const duckEggPetal = petal(DUCK_EGG, DUCK_EGG_DEEP, 50);

// Two sugar cubes, one with a heart on its side.
const cube = (x: number, y: number, size: number) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path d="M0 -10 L9 -5 L0 0 L-9 -5 Z" fill={SUGAR} stroke={SUGAR_EDGE} strokeWidth="0.8" strokeLinejoin="round" />
    <path d="M-9 -5 L0 0 L0 10 L-9 5 Z" fill="#f2eff5" stroke={SUGAR_EDGE} strokeWidth="0.8" strokeLinejoin="round" />
    <path d="M9 -5 L0 0 L0 10 L9 5 Z" fill="#e6e1ec" stroke={SUGAR_EDGE} strokeWidth="0.8" strokeLinejoin="round" />
    {[
      [-5, -5],
      [3, -6],
      [-4, 3],
      [5, 4],
    ].map(([dx, dy]) => (
      <circle key={`${dx} ${dy}`} cx={dx} cy={dy} r="0.5" fill={SUGAR_EDGE} />
    ))}
  </g>
);
export const sugarCubes = (
  <>
    {cube(22, 40, 1.5)}
    {cube(42, 28, 1.3)}
    <path d={heartPath(15.2, 43.8, 3)} fill={BLOSSOM} transform="translate(15.2 43.8) skewY(29) translate(-15.2 -43.8)" />
    {glint(52, 50, 4, GOLD)}
  </>
);

// A peach macaron from the side: two shells and the cream between.
export const macaron = (
  <>
    <path d="M10 34 C10 22 20 17 32 17 C44 17 54 22 54 34 Z" fill={PEACH} stroke={PEACH_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <path
      d="M10 34 C14 32 18 36 22 33.6 C26 36 30 32 34 34.4 C38 32 42 36 46 33.6 C50 36 52 32 54 34"
      stroke={PEACH_DEEP}
      strokeWidth="1"
      fill="none"
    />
    <rect x="11" y="34" width="42" height="6" rx="3" fill={PORCELAIN} stroke={SUGAR_EDGE} strokeWidth="1" />
    <path d="M10 40 C10 50 20 54 32 54 C44 54 54 50 54 40 Z" fill={PEACH} stroke={PEACH_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M18 24 C22 21 27 20 31 20.4" stroke={WHITE} strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.6" />
  </>
);

// A tea bag on its string, with a tag that has a heart on it.
export const teaBag = (
  <>
    <path d="M27 24 C30 18 36 14 44 14" stroke={SUGAR_EDGE} strokeWidth="1" fill="none" />
    <rect
      x="40"
      y="6"
      width="17"
      height="14"
      rx="1.6"
      fill={PORCELAIN}
      stroke={PEACH_DEEP}
      strokeWidth="1.2"
      transform="rotate(12 48.5 13)"
    />
    <path d={heartPath(48.6, 12.6, 3.2)} fill={BLOSSOM} stroke={BLOSSOM_DEEP} strokeWidth="0.6" transform="rotate(12 48.5 13)" />
    <path
      d="M14 26 L40 26 L38 56 Q37.6 58 35.6 58 L18.4 58 Q16.4 58 16 56 Z"
      fill="#f3e3c7"
      stroke={TEA_DEEP}
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    <path d="M14 26 L40 26 L39.4 31 L14.6 31 Z" fill="#e9d2a9" stroke={TEA_DEEP} strokeWidth="1" strokeLinejoin="round" />
    <circle cx="27" cy="28.4" r="1.4" fill={TEA_DEEP} />
    {[
      [22, 38],
      [30, 42],
      [25, 48],
      [33, 51],
      [20, 53],
    ].map(([x, y]) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r="1" fill={TEA} opacity="0.6" />
    ))}
  </>
);

// A garden rose with two leaves.
export const gardenRose = (
  <>
    {leaf(26, 46, 20, 150)}
    {leaf(38, 46, 20, 30)}
    {rose(32, 32, 20, PEACH, PEACH_DEEP)}
  </>
);

// A ladybug floats down under a lace parasol, its handle's end in her hand. She says so.
const PARASOL_EDGE = Array.from({ length: 8 }, (_, nth) => {
  const x = 50 - nth * 5.25;
  return `Q${(x - 2.625).toFixed(3)} 25.4 ${(x - 5.25).toFixed(2)} 22`;
}).join(" ");
export const ladybug = (
  <>
    <path className="bs-parasol-handle" d="M29 21 V38.6" stroke={GOLD_DEEP} strokeWidth="1.4" strokeLinecap="round" />
    <path
      d={`M8 22 C8 12 18 5 29 5 C40 5 50 12 50 22 ${PARASOL_EDGE} Z`}
      fill={PORCELAIN}
      stroke={VEIL_EDGE}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M29 5.6 C24 10 21 15 18.6 22.4 M29 5.6 V22 M29 5.6 C34 10 37 15 39.4 22.4" stroke={VEIL_EDGE} strokeWidth="0.7" fill="none" />
    {[
      [14, 17],
      [22, 12],
      [29, 14],
      [36, 12],
      [44, 17],
      [24, 19],
      [34, 19],
    ].map(([x, y]) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r="1" fill={BLOSSOM} />
    ))}
    <circle cx="29" cy="3.8" r="1.4" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="0.5" />
    <path
      d="M31.4 34.4 C30.6 31 29 29.4 27 29 M36.6 34.4 C37.6 31 39.4 29.6 41.4 29.4"
      stroke={BEE_INK}
      strokeWidth="1"
      fill="none"
      strokeLinecap="round"
    />
    <circle cx="34" cy="40" r="6.6" fill={BEE_INK} />
    <circle cx="31.6" cy="39.4" r="2.2" fill={WHITE} />
    <circle cx="36.6" cy="39.4" r="2.2" fill={WHITE} />
    {eyes(32, 37, 39.8, 1.1, INK)}
    <path d="M32.2 43 C33.4 44 34.8 44 35.8 43" stroke={WHITE} strokeWidth="0.8" fill="none" strokeLinecap="round" />
    <circle cx="34" cy="52" r="10.4" fill={LADYBUG} stroke={LADYBUG_DEEP} strokeWidth="1" />
    <path d="M34 41.8 V62.2" stroke={BEE_INK} strokeWidth="1.2" />
    {[
      [28.4, 48],
      [39.6, 48],
      [27, 55.4],
      [41, 55.4],
      [31, 59.6],
      [37, 59.6],
    ].map(([x, y]) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r="1.9" fill={BEE_INK} />
    ))}
    <path d="M28 44.6 C29.6 43.4 31 43 32.4 43" stroke={WHITE} strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.6" />
    <path d="M26.8 46.6 L28.4 39.6" stroke={BEE_INK} strokeWidth="1.8" strokeLinecap="round" />
    <circle className="bs-hand" cx="29" cy="38" r="2.1" fill={BEE_INK} />
    {glint(52, 34, 3.4, GOLD)}
    {glint(12, 36, 2.4, BLOSSOM_LIGHT)}
  </>
);

// A petit four: a little square cake with pink icing and a blossom on top.
export const petitFour = (
  <>
    <path d="M14 30 L32 22 L50 30 L32 38 Z" fill={BLOSSOM_LIGHT} stroke={BLOSSOM_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M14 30 L32 38 L32 56 L14 48 Z" fill="#f9cfd8" stroke={BLOSSOM_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M50 30 L32 38 L32 56 L50 48 Z" fill={BLOSSOM} stroke={BLOSSOM_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path
      d="M14 33 C17 36 19 34 22 38 C24 36 27 40 32 41 C37 40 40 36 42 38 C45 34 47 36 50 33"
      stroke={PORCELAIN}
      strokeWidth="1.6"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M14 44 L32 52 L50 44" stroke={PEACH_LIGHT} strokeWidth="1.4" fill="none" />
    {blossom(32, 28, 6, WHITE, "#bdb5c6", 10)}
  </>
);

// A silver teaspoon with a heart at the end of its handle.
export const teaspoon = (
  <g transform="rotate(-38 32 32)">
    <ellipse cx="32" cy="14" rx="7.4" ry="10" fill="#e8ebf1" stroke="#8d93a3" strokeWidth="1.3" />
    <ellipse cx="30.4" cy="12" rx="3" ry="5.4" fill={WHITE} opacity="0.75" />
    <path d="M30.4 23.4 L29.6 50 L34.4 50 L33.6 23.4 Z" fill="#e8ebf1" stroke="#8d93a3" strokeWidth="1.2" strokeLinejoin="round" />
    <path d={heartPath(32, 53, 5)} fill="#e8ebf1" stroke="#8d93a3" strokeWidth="1.2" />
    <path d={heartPath(32, 53, 2.4)} fill={BLOSSOM} />
  </g>
);

// A peach ribbon tied in a bow.
export const ribbonBow = (
  <>
    <path
      d="M30 34 C22 40 18 50 16 58 L22 55 L25 60 C27 50 29 42 32 36 Z"
      fill={PEACH}
      stroke={PEACH_DEEP}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path
      d="M34 34 C42 40 46 50 48 58 L42 55 L39 60 C37 50 35 42 32 36 Z"
      fill={PEACH}
      stroke={PEACH_DEEP}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path d="M30 31 C20 20 8 20 8 30 C8 40 20 40 30 35 Z" fill={PEACH} stroke={PEACH_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M34 31 C44 20 56 20 56 30 C56 40 44 40 34 35 Z" fill={PEACH} stroke={PEACH_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path
      d="M14 30 C16 26 22 26 27 30 M50 30 C48 26 42 26 37 30"
      stroke={PEACH_DEEP}
      strokeWidth="1"
      fill="none"
      strokeLinecap="round"
      opacity="0.6"
    />
    <rect x="28" y="28.4" width="8" height="9.2" rx="2.4" fill={PEACH} stroke={PEACH_DEEP} strokeWidth="1.2" />
    <path d="M12 27 C14 24.6 17 23.6 20 24" stroke={WHITE} strokeWidth="1.4" fill="none" strokeLinecap="round" opacity="0.6" />
  </>
);

// A strawberry with its leaves.
export const strawberry = (
  <>
    <path
      d="M32 58 C20 52 12 40 14 30 C15.6 22 24 20 32 22 C40 20 48.4 22 50 30 C52 40 44 52 32 58 Z"
      fill={STRAWBERRY}
      stroke={STRAWBERRY_DEEP}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    {[
      [22, 30],
      [30, 28],
      [38, 28],
      [44, 32],
      [20, 38],
      [28, 36],
      [36, 36],
      [43, 40],
      [25, 45],
      [33, 44],
      [39, 47],
      [31, 52],
    ].map(([x, y]) => (
      <ellipse key={`${x} ${y}`} cx={x} cy={y} rx="0.9" ry="1.4" fill={SEED} />
    ))}
    <path
      d="M32 24 L24 18 L29 21 L26 12 L32 19 L38 12 L35 21 L40 18 Z"
      fill={LEAF}
      stroke={LEAF_DEEP}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M32 18 C32 14 33 10 35 7" stroke={LEAF_DEEP} strokeWidth="1.6" fill="none" strokeLinecap="round" />
    <path d="M19 34 C19 30 21 28 24 27" stroke={WHITE} strokeWidth="1.6" fill="none" strokeLinecap="round" opacity="0.55" />
  </>
);

// A shower gift: a box wrapped in duck-egg paper with a peach ribbon and bow.
export const giftBox = (
  <>
    <rect x="12" y="28" width="40" height="30" rx="2" fill={DUCK_EGG} stroke={DUCK_EGG_DEEP} strokeWidth="1.4" />
    <rect x="9" y="22" width="46" height="9" rx="2" fill={DUCK_EGG} stroke={DUCK_EGG_DEEP} strokeWidth="1.4" />
    {[
      [18, 38],
      [44, 36],
      [20, 51],
      [45, 50],
    ].map(([x, y]) => (
      <g key={`${x} ${y}`}>{blossom(x, y, 3, WHITE, DUCK_EGG_DEEP)}</g>
    ))}
    <rect x="29" y="22" width="6" height="36" fill={PEACH} stroke={PEACH_DEEP} strokeWidth="1" />
    <path
      d="M32 22 C26 12 16 12 18 18 C19.6 22 26 22.6 32 22 Z"
      fill={PEACH}
      stroke={PEACH_DEEP}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path
      d="M32 22 C38 12 48 12 46 18 C44.4 22 38 22.6 32 22 Z"
      fill={PEACH}
      stroke={PEACH_DEEP}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <circle cx="32" cy="21.4" r="2.4" fill={PEACH} stroke={PEACH_DEEP} strokeWidth="1" />
  </>
);

// ---- For the maker's line ----

export const littleTeacup = (
  <>
    {teacup(30, 56, 1.4, CHINA, CHINA_DEEP)}
    <path d={heartPath(30, 16, 6)} fill={BLOSSOM} stroke={BLOSSOM_DEEP} strokeWidth="1" />
  </>
);

// The bee by itself, with a heart in its grip.
export const littleBee = (
  <>
    {moves}
    <g transform="translate(-161 4) scale(0.8)">
      {bee}
      <path d={heartPath(237, 63, 4.6)} fill={BLOSSOM} stroke={BLOSSOM_DEEP} strokeWidth="1" />
    </g>
  </>
);

// ---- The eight small ones: blossom petals, a blossom, and a little heart. ----

const smallPetal = (key: string, fill: string, tilt: number) => (
  <path
    key={key}
    d="M32 58 C16 50 12 30 20 16 C23 11 27 10 29 14 L32 19 L35 14 C37 10 41 11 44 16 C52 30 48 50 32 58 Z"
    fill={fill}
    transform={`rotate(${tilt} 32 32)`}
  />
);
export const small: ReactNode[] = [
  smallPetal("a", BLOSSOM, -20),
  smallPetal("b", PEACH, 30),
  smallPetal("c", BLOSSOM_LIGHT, 0),
  <path key="d" d={heartPath(32, 30, 22)} fill={BLOSSOM_DEEP} />,
  smallPetal("e", WHITE, 50),
  smallPetal("f", DUCK_EGG, -40),
  <g key="g">{blossom(32, 32, 28, BLOSSOM_LIGHT, BLOSSOM)}</g>,
  smallPetal("h", PEACH_LIGHT, 70),
];
