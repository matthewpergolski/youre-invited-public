import type { ReactNode } from "react";

// A hedgehog is in charge of the balloons. Nobody thought that through: one balloon wears a plaster, and one has
// gone flat.

const RASPBERRY = "#e5275f";
const TANGERINE = "#ff8a1f";
const SUNNY = "#ffcf33";
const MINT = "#2cc4a6";
const TEAL = "#0c7067";
const BLUEBERRY = "#3f5fe0";
const WHITE = "#fffdf8";
const CREAM = "#fff0d6";
const SPONGE = "#f4c27f";
const FROSTING = "#ffc2d6";
const SPINE = "#6d4630";
const SPINE_TIP = "#e8cfa8";
const FACE = "#f8dfbd";
const INK = "#1c2148";
const BLUSH = "#ff9db4";
const STRING = "#8a8fb8";

// The moves that belong to a drawing, not to the page. A drawing that moves holds this. The names start with the
// theme's, because a style inside an SVG reaches the whole page. Each moving part's still picture is its first
// moment, so a person who asked for less motion sees a whole drawing.
const moves = (
  <style>{`@media (prefers-reduced-motion: no-preference) {
.birthday-flame { transform-box: fill-box; transform-origin: 50% 100%; animation: birthday-flicker 0.7s ease-in-out infinite alternate }
.birthday-blown { transform-box: fill-box; transform-origin: 0 50%; animation: birthday-blow 3.2s ease-in-out infinite }
.birthday-coil { animation: birthday-coil 3.2s linear infinite }
.birthday-lid { transform-box: fill-box; transform-origin: 0 100%; animation: birthday-lid 11s ease-in-out infinite }
.birthday-peek { animation: birthday-peek 11s ease-in-out infinite }
}
@keyframes birthday-flicker { from { transform: scale(0.9, 1.06) rotate(-4deg) } to { transform: scale(1.06, 0.9) rotate(5deg) } }
@keyframes birthday-blow { 0%, 22%, 92%, 100% { transform: scaleX(0) } 34%, 76% { transform: scaleX(1) } }
@keyframes birthday-coil { 0%, 22%, 92%, 100% { opacity: 1 } 26%, 88% { opacity: 0 } }
@keyframes birthday-lid { 0%, 72%, 96%, 100% { transform: none } 76%, 92% { transform: translateY(-2px) rotate(-32deg) } }
@keyframes birthday-peek { 0%, 74%, 96%, 100% { transform: none } 80%, 90% { transform: translateY(-27px) } }`}</style>
);

// A ring of points: a hedgehog's spines, and a star.
const points = (cx: number, cy: number, rx: number, ry: number, count: number, inner: number) =>
  `${Array.from({ length: count * 2 }, (_, nth) => {
    const reach = nth % 2 ? inner : 1;
    const angle = (nth * Math.PI) / count - Math.PI / 2;
    return `${nth ? "L" : "M"}${(cx + rx * reach * Math.cos(angle)).toFixed(1)} ${(cy + ry * reach * Math.sin(angle)).toFixed(1)}`;
  }).join(" ")}Z`;

const sprinkles = (dots: [x: number, y: number, tilt: number, colour: string][]) => (
  <>
    {dots.map(([x, y, tilt, colour]) => (
      <rect key={`${x} ${y}`} x={x - 2} y={y - 0.8} width="4" height="1.6" rx="0.8" fill={colour} transform={`rotate(${tilt} ${x} ${y})`} />
    ))}
  </>
);

// Not the shared eyes: their light is this look's own warm white.
const eyes = (left: number, right: number, y: number, r = 2.5) => (
  <>
    <circle cx={left} cy={y} r={r} fill={INK} />
    <circle cx={right} cy={y} r={r} fill={INK} />
    <circle cx={left + r / 3} cy={y - r / 3} r={r / 2.6} fill={WHITE} />
    <circle cx={right + r / 3} cy={y - r / 3} r={r / 2.6} fill={WHITE} />
  </>
);

// ---- Balloons ----

const balloon = (x: number, y: number, r: number, colour: string) => (
  <>
    <path d={`M${x} ${y + r * 1.14} l${-r * 0.2} ${r * 0.28} h${r * 0.4} Z`} fill={colour} />
    <ellipse cx={x} cy={y} rx={r} ry={r * 1.18} fill={colour} />
    <ellipse
      cx={x - r * 0.36}
      cy={y - r * 0.46}
      rx={r * 0.2}
      ry={r * 0.32}
      fill={WHITE}
      opacity="0.75"
      transform={`rotate(24 ${x - r * 0.36} ${y - r * 0.46})`}
    />
  </>
);
const onAString = (colour: string, extra?: ReactNode) => (
  <>
    <path d="M32 49 Q27 54 32 58 Q36 61 32 64" stroke={STRING} strokeWidth="1.4" fill="none" strokeLinecap="round" />
    {balloon(32, 24, 19, colour)}
    {extra}
  </>
);
const plaster = (x: number, y: number, size: number) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <rect x="-7" y="-2.4" width="14" height="4.8" rx="1.6" fill={SPONGE} transform="rotate(38)" />
    <rect x="-7" y="-2.4" width="14" height="4.8" rx="1.6" fill={CREAM} transform="rotate(-38)" />
  </g>
);

export const tealBalloon = onAString(MINT);
// What the eight small sprites draw, in turn. The Scene makes the fourth and the eighth the largest: those are the
// balloons, because confetti of that size looks like a dropped plate.
export const bits = [
  <rect key="a" x="16" y="24" width="32" height="16" rx="2" fill={RASPBERRY} transform="rotate(-24 32 32)" />,
  <circle key="b" cx="32" cy="32" r="16" fill={SUNNY} />,
  <path key="c" d="M8 40 Q16 16 24 34 T40 30 T56 22" stroke={MINT} strokeWidth="9" fill="none" strokeLinecap="round" />,
  onAString(TANGERINE),
  <path key="e" d="M32 8 L56 52 H8 Z" fill={BLUEBERRY} />,
  <rect key="f" x="20" y="14" width="24" height="36" rx="2" fill={TANGERINE} transform="rotate(30 32 32)" />,
  <path key="g" d={points(32, 32, 28, 28, 5, 0.46)} fill={RASPBERRY} />,
  onAString(BLUEBERRY),
];
export const patchedBalloon = onAString(RASPBERRY, plaster(40, 30, 1.2));
export const flatBalloon = (
  <>
    <path d="M34 42 Q44 52 38 64" stroke={STRING} strokeWidth="1.4" fill="none" strokeLinecap="round" />
    <path
      d="M34 44 C22 44 18 36 22 30 C25 25 18 22 22 15 C26 9 33 14 36 11 C42 6 50 12 47 19 C45 24 50 28 46 34 C43 40 39 44 34 44 Z"
      fill={BLUEBERRY}
    />
    <path d="M34 43 l-3 5 h6 Z" fill={BLUEBERRY} />
    <path d="M27 18 Q33 22 38 17 M30 32 Q35 28 41 31" stroke={INK} strokeWidth="1.3" opacity="0.45" fill="none" strokeLinecap="round" />
  </>
);

// ---- The cake ----

const flame = (x: number, y: number, late: number) => (
  <g transform={`translate(${x} ${y})`}>
    <g className="birthday-flame" style={{ animationDelay: `${late}s` }}>
      <path d="M0 -9 C3 -5 4 -3 4 -1 A4 4 0 0 1 -4 -1 C-4 -3 -3 -5 0 -9 Z" fill={TANGERINE} />
      <path d="M0 -5 C1.6 -3 2 -2 2 -1 A2 2 0 0 1 -2 -1 C-2 -2 -1.6 -3 0 -5 Z" fill={SUNNY} />
    </g>
  </g>
);
const candle = (x: number, top: number, colour: string, late: number) => (
  <>
    {flame(x, top - 1.5, late)}
    <rect x={x - 2} y={top} width="4" height={22 - top} rx="1" fill={colour} />
    <path d={`M${x - 2} ${top + 5} l4 -2 M${x - 2} ${top + 10} l4 -2`} stroke={WHITE} strokeWidth="1.3" />
  </>
);
const icing = (left: number, right: number, y: number, colour: string) => {
  const [near, far] = [left + (right - left) / 3, right - (right - left) / 3];
  const drips = `C${right} 4 ${far} 8 ${far} 3 C${far} 9 ${near} 9 ${near} 3 C${near} 6 ${left} 6 ${left} 3`;
  return <path d={`M${left} 0 H${right} ${drips} Z`} fill={colour} transform={`translate(0 ${y})`} />;
};
const tiers = (
  <>
    <ellipse cx="32" cy="59" rx="30" ry="3.6" fill={MINT} />
    <rect x="8" y="39" width="48" height="20" rx="3" fill={CREAM} />
    {icing(8, 56, 39, RASPBERRY)}
    {sprinkles([
      [14, 53, 30, MINT],
      [23, 51, -40, BLUEBERRY],
      [33, 54, 15, TANGERINE],
      [43, 52, -20, MINT],
      [50, 54, 50, BLUEBERRY],
    ])}
    <rect x="16" y="22" width="32" height="17" rx="3" fill={FROSTING} />
    {icing(16, 48, 22, WHITE)}
    {sprinkles([
      [21, 34, 40, BLUEBERRY],
      [32, 35, -30, TANGERINE],
      [42, 33, 20, TEAL],
    ])}
  </>
);
const candles = (
  <>
    {candle(22, 10, MINT, 0)}
    {candle(32, 7, SUNNY, -0.3)}
    {candle(42, 10, BLUEBERRY, -0.5)}
  </>
);
export const cake = (
  <>
    {moves}
    {candles}
    {tiers}
  </>
);

export const slice = (
  <>
    {moves}
    {flame(30, 12, -0.2)}
    <rect x="28" y="12" width="4" height="12" rx="1" fill={MINT} />
    <path d="M6 32 L32 16 L58 26 V52 L6 58 Z" fill={SPONGE} />
    <path d="M6 42 L58 37 V42 L6 47 Z" fill={FROSTING} />
    <path
      d="M6 32 L32 16 L58 26 C58 34 54 33 52 30 C50 36 44 36 42 31 C38 38 30 39 28 33 C24 40 18 41 16 34 C12 39 6 38 6 32 Z"
      fill={RASPBERRY}
    />
    {eyes(24, 39, 46, 2.3)}
    <path d="M27 50 Q32 54 36 49.6" stroke={INK} strokeWidth="1.7" fill="none" strokeLinecap="round" />
    <ellipse cx="18" cy="50" rx="3" ry="1.9" fill={BLUSH} />
    <ellipse cx="46" cy="47" rx="3" ry="1.9" fill={BLUSH} />
  </>
);

export const cupcake = (
  <>
    {moves}
    {flame(32, 12, -0.4)}
    <rect x="30" y="11" width="4" height="10" rx="1" fill={BLUEBERRY} />
    <path d="M12 38 L18 60 H46 L52 38 Z" fill={MINT} />
    <path d="M21 40 L24 60 M32 40 V60 M43 40 L40 60" stroke={TEAL} strokeWidth="1.6" />
    <path d="M9 38 C5 31 12 26 16 27 C16 20 25 17 32 19 C39 17 48 20 48 27 C52 26 59 31 55 38 C50 43 14 43 9 38 Z" fill={FROSTING} />
    {sprinkles([
      [19, 31, 30, RASPBERRY],
      [28, 26, -30, BLUEBERRY],
      [37, 34, 60, TANGERINE],
      [45, 28, 10, MINT],
    ])}
  </>
);

export const donut = (
  <>
    <circle cx="32" cy="32" r="19" fill="none" stroke={SPONGE} strokeWidth="20" />
    <path
      d="M32 8 C46 8 56 18 56 30 C56 35 52 37 50 33 C47 38 42 37 42 33 A10 10 0 1 0 25 41 C27 46 22 49 19 45 C16 50 10 46 12 42 C4 26 16 8 32 8 Z"
      fill={RASPBERRY}
    />
    {sprinkles([
      [20, 16, 40, WHITE],
      [33, 13, -20, SUNNY],
      [46, 19, 60, MINT],
      [15, 30, 80, SUNNY],
      [50, 28, 10, WHITE],
      [18, 40, -30, MINT],
    ])}
  </>
);

// ---- The party ----

const hat = (x: number, y: number, size: number, tilt: number) => (
  <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${size})`}>
    <path d="M-12 0 L0 -26 L12 0 Q0 5 -12 0 Z" fill={RASPBERRY} />
    <path d="M-7.6 -9.5 L-4.2 -17 L5.6 -12 L8 -7 Z M-11 -2.5 L-9 -6.5 L9.6 -4.5 L11 -1 Q0 3 -11 -2.5 Z" fill={SUNNY} />
    <path d={points(0, -27, 5, 5, 7, 0.55)} fill={MINT} />
  </g>
);
export const partyHat = hat(32, 52, 1.7, 10);

const ribbonBox = (
  <>
    <rect x="10" y="30" width="44" height="30" rx="3" fill={BLUEBERRY} />
    <rect x="27" y="30" width="10" height="30" fill={SUNNY} />
  </>
);
const ribbonLid = (
  <>
    <path d="M32 21 C24 8 12 10 15 17 C17 21 26 22 32 21 C38 22 47 21 49 17 C52 10 40 8 32 21 Z" fill={TANGERINE} />
    <circle cx="32" cy="20" r="3.4" fill={SUNNY} />
    <rect x="6" y="21" width="52" height="11" rx="3" fill={RASPBERRY} />
    <rect x="27" y="21" width="10" height="11" fill={SUNNY} />
  </>
);
export const gift = (
  <>
    {ribbonBox}
    {ribbonLid}
  </>
);

// The candle that will not say how old anyone is.
export const whoIsCounting = (
  <>
    {moves}
    <path
      d="M18 28 C18 18 26 14 33 14 C43 14 49 21 49 28 C49 38 38 39 38 47"
      stroke={RASPBERRY}
      strokeWidth="9"
      fill="none"
      strokeLinecap="round"
    />
    <path
      d="M18 28 C18 18 26 14 33 14 C43 14 49 21 49 28 C49 38 38 39 38 47"
      stroke={FROSTING}
      strokeWidth="2"
      strokeDasharray="4 5"
      fill="none"
      strokeLinecap="round"
    />
    <circle cx="38" cy="59" r="5" fill={RASPBERRY} />
    {flame(32, 10, -0.1)}
  </>
);

// One blow, from the mouth at (0, 0) to the right. It rests rolled up.
const blower = (length: number) => (
  <>
    <circle cx="4" cy="1" r="5" fill="none" stroke={RASPBERRY} strokeWidth="3.4" className="birthday-coil" />
    <g className="birthday-blown">
      <path
        d={`M0 -2.2 H${length - 3} Q${length} -2.2 ${length} 3 Q${length} 7 ${length - 4} 6 H${length - 3} Q${length - 2.5} 2.2 ${length - 4} 2.2 H0 Z`}
        fill={RASPBERRY}
      />
      <path d={`M${length * 0.25} -2.2 V2.2 M${length * 0.5} -2.2 V2.2 M${length * 0.75} -2.2 V2.2`} stroke={SUNNY} strokeWidth="2.4" />
    </g>
    <rect x="-3" y="-2.6" width="4" height="5.2" rx="1" fill={BLUEBERRY} />
  </>
);
export const partyBlower = (
  <g transform="rotate(-18 32 32)">
    <circle cx="44" cy="30" r="11" fill="none" stroke={RASPBERRY} strokeWidth="6" />
    <circle cx="44" cy="30" r="3.6" fill="none" stroke={SUNNY} strokeWidth="3" />
    <path d="M10 41 H44" stroke={RASPBERRY} strokeWidth="6" />
    <path d="M19 38 V44 M31 38 V44" stroke={SUNNY} strokeWidth="3" />
    <rect x="4" y="37" width="9" height="8" rx="2" fill={BLUEBERRY} />
  </g>
);

const BANDS = [RASPBERRY, SUNNY, MINT, BLUEBERRY];
export const pinata = (
  <>
    <path d="M30 26 V0" stroke={STRING} strokeWidth="1.4" />
    <path d="M10 30 L2 42" stroke={TANGERINE} strokeWidth="4" strokeLinecap="round" />
    {BANDS.map((colour, nth) => (
      <rect key={colour} x="10" y={26 + nth * 5} width="34" height="5.4" fill={colour} />
    ))}
    {BANDS.map((colour, nth) => (
      <rect key={colour} x="38" y={10 + nth * 5} width="12" height="5.4" fill={colour} />
    ))}
    <rect x="13" y="46" width="7" height="13" fill={BLUEBERRY} />
    <rect x="34" y="46" width="7" height="13" fill={RASPBERRY} />
    <path d="M40 11 L36 1 L45 8 Z M46 10 L47 0 L52 9 Z" fill={SUNNY} />
    <rect x="38" y="8" width="23" height="11" rx="4" fill={RASPBERRY} />
    <circle cx="47" cy="12" r="1.8" fill={INK} />
    <path d="M53 16 Q57 17 59 14" stroke={INK} strokeWidth="1.3" fill="none" strokeLinecap="round" />
  </>
);

// ---- The hedgehog ----

const spines = points(32, 37, 28, 26, 17, 0.78);
const head = (
  <>
    <path d={spines} fill={SPINE} stroke={SPINE_TIP} strokeWidth="1.4" strokeLinejoin="round" />
    <circle cx="15" cy="32" r="4.6" fill={FACE} stroke={SPINE} strokeWidth="1.2" />
    <circle cx="49" cy="32" r="4.6" fill={FACE} stroke={SPINE} strokeWidth="1.2" />
    <path d="M32 26 C43 26 50 35 50 44 C50 54 42 59 32 59 C22 59 14 54 14 44 C14 35 21 26 32 26 Z" fill={FACE} />
    {eyes(25, 39, 41)}
    <ellipse cx="20" cy="48" rx="3.2" ry="2" fill={BLUSH} />
    <ellipse cx="44" cy="48" rx="3.2" ry="2" fill={BLUSH} />
    <ellipse cx="32" cy="46.5" rx="3.2" ry="2.5" fill={INK} />
    <path d="M27.5 51 Q32 55.5 36.5 51" stroke={INK} strokeWidth="1.6" fill="none" strokeLinecap="round" />
  </>
);
export const hedgehog = (
  <>
    {head}
    {hat(36, 20, 0.7, 12)}
  </>
);
export const hedgehogWithBalloon = (
  <>
    <g className="birthday-balloon">
      <path d="M11 22 Q6 36 13 50" stroke={STRING} strokeWidth="1.2" fill="none" />
      {balloon(11, 12, 10, MINT)}
      {plaster(14, 16, 0.55)}
    </g>
    {hedgehog}
  </>
);

// The gift in the corner. Now and then the lid hops, and the hedgehog looks out. Between times it is a gift.
export const surprise = (
  <>
    {moves}
    <g transform="translate(5 9) scale(0.85)">
      <g transform="translate(13 1) scale(0.6)">
        <g transform="translate(0 27)">
          <g className="birthday-peek">{head}</g>
        </g>
      </g>
      {ribbonBox}
      <g className="birthday-lid">{ribbonLid}</g>
    </g>
  </>
);

// Side on, facing right, with the blower at its mouth.
const ridingHedgehog = (
  <>
    <path d={points(23, 38, 22, 20, 13, 0.76)} fill={SPINE} stroke={SPINE_TIP} strokeWidth="1.5" strokeLinejoin="round" />
    <ellipse cx="22" cy="56" rx="6" ry="3" fill={FACE} stroke={SPINE} />
    <ellipse cx="38" cy="56" rx="6" ry="3" fill={FACE} stroke={SPINE} />
    <path d="M20 54 C18 36 30 28 40 30 C49 32 58 38 62 43 C63 46 60 49 56 50 C50 53 42 56 32 56 C27 56 21 56 20 54 Z" fill={FACE} />
    <circle cx="32" cy="29" r="4.6" fill={FACE} stroke={SPINE} strokeWidth="1.2" />
    <circle cx="45" cy="38" r="2.7" fill={INK} />
    <circle cx="46" cy="37" r="1" fill={WHITE} />
    <ellipse cx="42" cy="47" rx="3.6" ry="2.2" fill={BLUSH} />
    <circle cx="61.5" cy="44" r="2.8" fill={INK} />
    {hat(37, 28, 0.7, -12)}
  </>
);

export const CAKE_RIDE_BOX = "0 0 300 90";
export const cakeRide = (
  <>
    {moves}
    {/* A gift that came along, on the end of the bunting. */}
    <path d="M136 30 Q86 54 34 44" stroke={STRING} strokeWidth="1.2" fill="none" />
    <path d="M118 41 l6 9 l4 -11 Z M84 49 l4 10 l6 -9 Z M52 48 l2 11 l7 -10 Z" fill={RASPBERRY} />
    <path d="M101 46 l5 10 l5 -9 Z M68 49 l3 11 l6 -10 Z" fill={MINT} />
    {balloon(34, 24, 11, TANGERINE)}
    <path d="M34 38 V58" stroke={STRING} strokeWidth="1.2" />
    <g transform="translate(14 54) scale(0.62)">{gift}</g>

    {/* The strings run from the balloons to the plate, as under a hot-air balloon. */}
    <path d="M136 32 L166 85 M152 36 L176 70 M190 38 L192 62 M206 34 L216 85" stroke={STRING} strokeWidth="1.1" fill="none" />
    {balloon(206, 19, 14, MINT)}
    {balloon(136, 19, 13, BLUEBERRY)}
    {balloon(153, 17, 13.5, SUNNY)}
    {balloon(190, 19.5, 15, BLUEBERRY)}
    {balloon(171, 20, 15.5, RASPBERRY)}
    {plaster(179, 26, 0.95)}

    <g transform="translate(160 42) scale(0.75)">
      {candles}
      {tiers}
    </g>
    <path d="M160 86 H262" stroke={MINT} strokeWidth="3" strokeLinecap="round" />
    <g transform="translate(210 48) scale(0.66)">{ridingHedgehog}</g>
    <g transform="translate(250 77)">{blower(44)}</g>
  </>
);
