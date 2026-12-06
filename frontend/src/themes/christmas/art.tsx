import type { ReactNode } from "react";

// The drawings of the Christmas theme, in the same flat style as Thanksgiving's (`components/dishArt.tsx`):
// shapes on a 64 by 64 grid, unless a drawing says otherwise. For the eye only.

const SKIN = "#f2c9a0";
const GOLD = "#e8b84a";
const RED = "#c4232a";
const GREEN = "#2f6b3a";
const SNOW = "#ffffff";

// A snowflake: six arms, each with a small fork near its end.
export const snowflake = (
  <g stroke={SNOW} strokeWidth="3.2" strokeLinecap="round" fill="none">
    {[0, 60, 120, 180, 240, 300].map((turn) => (
      <g key={turn} transform={`rotate(${turn} 32 32)`}>
        <path d="M32 32 V8" />
        <path d="M32 16 L26 10 M32 16 L38 10" />
      </g>
    ))}
  </g>
);

const ornamentOf = (body: string, band: string) => (
  <>
    <path d="M28 12 Q32 4 36 12" stroke={GOLD} strokeWidth="2.4" fill="none" />
    <rect x="26" y="12" width="12" height="7" rx="1.5" fill={GOLD} />
    <circle cx="32" cy="38" r="19" fill={body} />
    <path d="M14 36 Q32 44 50 36" stroke={band} strokeWidth="3" fill="none" />
    <ellipse cx="25" cy="30" rx="5" ry="7" fill={SNOW} opacity="0.35" transform="rotate(25 25 30)" />
  </>
);
export const ornamentRed = ornamentOf(RED, GOLD);
export const ornamentGreen = ornamentOf(GREEN, GOLD);
export const ornamentGold = ornamentOf(GOLD, RED);

// A candy cane: a white hook, with red stripes laid over it by a dashed line of the same path.
export const candyCane = (
  <>
    <path d="M40 58 V24 A10 10 0 0 0 20 24" stroke={SNOW} strokeWidth="9" strokeLinecap="round" fill="none" />
    <path d="M40 58 V24 A10 10 0 0 0 20 24" stroke={RED} strokeWidth="9" strokeDasharray="4 6" fill="none" />
  </>
);

export const mistletoe = (
  <>
    <path d="M32 10 V24" stroke="#5a7d3a" strokeWidth="2" />
    <path d="M26 8 Q32 2 38 8 Q32 12 26 8 Z" fill={RED} />
    <ellipse cx="22" cy="34" rx="13" ry="7" fill="#6f9a45" transform="rotate(-30 22 34)" />
    <ellipse cx="42" cy="34" rx="13" ry="7" fill="#5a8a3a" transform="rotate(30 42 34)" />
    <ellipse cx="32" cy="42" rx="12" ry="6" fill="#7aa84e" transform="rotate(90 32 42)" />
    <circle cx="30" cy="30" r="3.6" fill={SNOW} />
    <circle cx="36" cy="32" r="3.6" fill={SNOW} />
    <circle cx="33" cy="26" r="3.2" fill={SNOW} />
  </>
);

const hollyLeaf = "M0 0 L6 -5 L10 2 L16 -4 L20 3 L27 -1 L30 6 L22 9 L18 15 L12 10 L6 15 L4 8 Z";
export const holly = (
  <>
    <path d={hollyLeaf} fill={GREEN} transform="translate(4 28) rotate(-15)" />
    <path d={hollyLeaf} fill="#3c7f48" transform="translate(60 30) scale(-1 1) rotate(-15)" />
    <circle cx="28" cy="36" r="5" fill={RED} />
    <circle cx="36" cy="36" r="5" fill="#d93a3f" />
    <circle cx="32" cy="29" r="5" fill={RED} />
  </>
);

export const star = (
  <path d="M32 6 L39 24 L58 25 L43 37 L48 56 L32 45 L16 56 L21 37 L6 25 L25 24 Z" fill={GOLD} stroke="#c8902a" strokeWidth="1.5" />
);

export const sleighBell = (
  <>
    <circle cx="32" cy="12" r="5" fill="none" stroke="#b07a1e" strokeWidth="3" />
    <circle cx="32" cy="36" r="20" fill={GOLD} />
    <path d="M14 36 H50" stroke="#b07a1e" strokeWidth="2.5" />
    <path d="M32 40 V52" stroke="#5a3a10" strokeWidth="3" strokeLinecap="round" />
    <circle cx="32" cy="40" r="3.5" fill="#5a3a10" />
    <ellipse cx="24" cy="27" rx="5" ry="3.5" fill={SNOW} opacity="0.4" />
  </>
);

export const stocking = (
  <>
    <path d="M22 16 H42 V38 Q42 50 32 56 L18 56 Q10 56 10 49 Q10 43 18 42 L22 42 Z" fill={RED} />
    <rect x="19" y="8" width="26" height="11" rx="3" fill={SNOW} />
    <path d="M10 49 Q10 56 18 56 L22 56 L22 46 Q14 44 10 49 Z" fill={SNOW} />
  </>
);

export const gift = (
  <>
    <rect x="10" y="24" width="44" height="32" rx="2" fill={RED} />
    <rect x="8" y="18" width="48" height="10" rx="2" fill="#d93a3f" />
    <rect x="28" y="18" width="8" height="38" fill={GOLD} />
    <path d="M32 18 Q22 6 18 12 Q16 18 32 18 Q42 6 46 12 Q48 18 32 18 Z" fill={GOLD} />
  </>
);

// An elf: a pointed green hat with a white tip, pointed ears, a green coat with a belt, striped legs.
export const elf = (
  <>
    <path d="M20 22 L40 22 L46 4 Z" fill={GREEN} />
    <circle cx="46" cy="4" r="3.5" fill={SNOW} />
    <rect x="18" y="20" width="24" height="5" rx="2" fill={SNOW} />
    <path d="M18 30 L12 26 L19 34 Z M42 30 L48 26 L41 34 Z" fill={SKIN} />
    <circle cx="30" cy="31" r="9" fill={SKIN} />
    <circle cx="27" cy="30" r="1.3" fill="#1a120c" />
    <circle cx="33" cy="30" r="1.3" fill="#1a120c" />
    <path d="M27 35 Q30 37 33 35" stroke="#a0522d" strokeWidth="1.3" fill="none" />
    <path d="M20 40 H40 L42 52 H18 Z" fill="#3c8a4a" />
    <rect x="18" y="45" width="24" height="3.5" fill="#2a1a10" />
    <rect x="28" y="45" width="4" height="3.5" fill={GOLD} />
    <path d="M24 52 V60 M36 52 V60" stroke={RED} strokeWidth="4" strokeDasharray="2.5 2.5" />
  </>
);

export const snowman = (
  <>
    <circle cx="32" cy="46" r="15" fill={SNOW} stroke="#cfdde8" strokeWidth="1.5" />
    <circle cx="32" cy="24" r="11" fill={SNOW} stroke="#cfdde8" strokeWidth="1.5" />
    <rect x="24" y="6" width="16" height="10" fill="#1f1f24" />
    <rect x="20" y="15" width="24" height="3" fill="#1f1f24" />
    <circle cx="28" cy="22" r="1.6" fill="#1f1f24" />
    <circle cx="36" cy="22" r="1.6" fill="#1f1f24" />
    <path d="M32 25 L42 27 L32 28 Z" fill="#e07a22" />
    <path d="M22 33 Q32 38 42 33 L42 37 Q32 41 22 37 Z" fill={RED} />
    <path d="M38 36 L42 46 L37 46 Z" fill={RED} />
    <circle cx="32" cy="43" r="1.6" fill="#1f1f24" />
    <circle cx="32" cy="50" r="1.6" fill="#1f1f24" />
  </>
);

// ---- Santa's sleigh ----
// Santa is making a list, and checking it twice. It is so long that it streams out behind the sleigh. Beside "Thank you"
// he holds it up: a guest who replied is on the nice list, checked twice. A guest who cannot come is still nice.

const SANTA = {
  fur: "#fffaf2",
  furShade: "#e4dacb",
  coatShade: "#9e1a21",
  ink: "#1f1a1c",
  cheek: "#ee8f85",
  nose: "#e07f6c",
  mouth: "#8a2a22",
  sack: "#7a4a28",
  sackShade: "#5e3820",
  paper: "#fffaf0",
  paperEdge: "#a8875a",
  writing: "#c2b08c",
  words: "#2a1d16",
  deer: "#8a5a2b",
  deerFar: "#6f4520",
  deerLight: "#b98656",
  belly: "#e3c39b",
  hoof: "#3a2414",
  antler: "#7a4a20",
  rudolph: "#ff2b2b",
};

// The moves of the sleigh: the reindeer gallop, Rudolph's nose glows, and the list flutters in the wind. Only the sleigh
// that crosses has `go` on it; a person who asked for less motion sees no sleigh at all.
const sleighMoves = (
  <style>{`@media (prefers-reduced-motion: no-preference) {
.go .santa-leg { animation: santa-gallop 0.44s ease-in-out infinite }
.go .santa-leg.far { animation-delay: -0.22s }
.go .santa-deer { animation: santa-bound 0.44s ease-in-out infinite }
.go .santa-deer.second { animation-delay: -0.15s }
.go .santa-deer.third { animation-delay: -0.3s }
.go .santa-list { transform-origin: 40px 13px; animation: santa-flutter 0.8s ease-in-out infinite }
.go .santa-glow { animation: santa-glow 1.4s ease-in-out infinite }
}
@keyframes santa-gallop { 0%, 100% { transform: rotate(-20deg) } 50% { transform: rotate(20deg) } }
@keyframes santa-bound { 0%, 100% { transform: none } 50% { transform: translateY(-1.5px) } }
@keyframes santa-flutter { 0%, 100% { transform: rotate(-2.5deg) } 50% { transform: rotate(3deg) } }
@keyframes santa-glow { 0%, 100% { opacity: 0.2 } 50% { opacity: 0.6 } }`}</style>
);

// A leg that swings from its hip. The hip is in the sleigh's own units: the point the leg turns on.
const deerLeg = (hip: [number, number], foot: [number, number], far: boolean) => (
  <g className={far ? "santa-leg far" : "santa-leg"} style={{ transformOrigin: `${hip[0]}px ${hip[1]}px` }}>
    <path
      d={`M${hip[0]} ${hip[1]} L${foot[0]} ${foot[1]}`}
      stroke={far ? SANTA.deerFar : SANTA.deer}
      strokeWidth="3"
      strokeLinecap="round"
    />
    <circle cx={foot[0]} cy={foot[1]} r="1.7" fill={SANTA.hoof} />
  </g>
);

// A reindeer seen from the side, facing right, the way the sleigh goes: one eye, an ear, a muzzle, and a smile.
// `x` is where it stands in the sleigh's box. `nose` is Rudolph's.
function reindeer(x: number, nth: "first" | "second" | "third", nose?: string): ReactNode {
  return (
    <g className={`santa-deer ${nth}`}>
      {deerLeg([x + 11, 38], [x + 6, 49], true)}
      {deerLeg([x + 29, 38], [x + 34, 49], true)}
      <g transform={`translate(${x} 0)`}>
        <path d="M7 30 Q1 27 3 23 Q7 24 9 29 Z" fill={SANTA.fur} />
        <ellipse cx="20" cy="34" rx="14" ry="7.5" fill={SANTA.deer} />
        <ellipse cx="21" cy="37.6" rx="10" ry="3" fill={SANTA.belly} />
        <path d="M27 32 Q31 24 36 17 L43 19 Q39 28 33 36 Z" fill={SANTA.deer} />
        <path d="M30.5 23.5 Q35 29 39.5 25.5" stroke={RED} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        <circle cx="35.5" cy="28.5" r="1.9" fill={GOLD} />
        <path
          d="M38 11 Q37 5 33 1.5 M36.4 6.4 L32 6.6 M41 11 Q43 5 47 2.5 M43 6.4 L46.6 7.6"
          stroke={SANTA.antler}
          strokeWidth="1.8"
          strokeLinecap="round"
          fill="none"
        />
        <path d="M36 12.6 Q30.5 9.5 31.5 13.6 Q33.5 15.6 37 14.4 Z" fill={SANTA.deerFar} />
        <g className="reindeer-face">
          <ellipse cx="40.5" cy="15.5" rx="6.2" ry="4.8" fill={SANTA.deer} />
          <ellipse cx="46.5" cy="18" rx="4.4" ry="3.1" fill={SANTA.deerLight} />
        </g>
        <g className="reindeer-eye">
          <circle cx="42" cy="14" r="1.9" fill={SANTA.fur} />
          <circle cx="42.7" cy="14.1" r="1.15" fill={SANTA.ink} />
        </g>
        <path d="M44.4 20.6 Q46.6 22 48.6 20.4" stroke={SANTA.hoof} strokeWidth="0.8" fill="none" strokeLinecap="round" />
        {nose && <circle className="santa-glow" cx="50.6" cy="17.6" r="6" fill={nose} opacity="0.35" />}
        <circle cx="50.6" cy="17.6" r={nose ? 2.6 : 1.8} fill={nose ?? SANTA.hoof} />
        {nose && <circle cx="49.8" cy="16.8" r="0.8" fill={SANTA.fur} opacity="0.8" />}
      </g>
      {deerLeg([x + 11, 38], [x + 5, 50], false)}
      {deerLeg([x + 29, 38], [x + 35, 50], false)}
    </g>
  );
}

// Santa's face, as a person sees it from the front: two eyes, white brows, cheeks, a round nose, a moustache, and an
// open mouth for the "Ho!". The face is 15 units across, at (cx, cy).
function santasFace(cx: number, cy: number): ReactNode {
  const eye = (x: number) => (
    <g className="santa-eye">
      <ellipse cx={x} cy={cy - 1} rx="1.35" ry="1.65" fill={SANTA.ink} />
      <circle cx={x + 0.45} cy={cy - 1.6} r="0.45" fill={SANTA.fur} />
    </g>
  );
  return (
    <g>
      <circle cx={cx - 7.4} cy={cy + 0.6} r="1.8" fill={SKIN} />
      <circle cx={cx + 7.4} cy={cy + 0.6} r="1.8" fill={SKIN} />
      <circle className="santa-face" cx={cx} cy={cy} r="7.5" fill={SKIN} />
      <path
        d={`M${cx - 7} ${cy + 0.5} Q${cx - 8.5} ${cy + 9} ${cx - 4} ${cy + 13} Q${cx} ${cy + 16} ${cx + 4} ${cy + 13} Q${cx + 8.5} ${cy + 9} ${cx + 7} ${cy + 0.5} Q${cx + 4} ${cy + 7} ${cx} ${cy + 7} Q${cx - 4} ${cy + 7} ${cx - 7} ${cy + 0.5} Z`}
        fill={SANTA.fur}
      />
      <path
        d={`M${cx - 4} ${cy + 11.5} Q${cx} ${cy + 13.5} ${cx + 4} ${cy + 11.5}`}
        stroke={SANTA.furShade}
        strokeWidth="0.8"
        fill="none"
      />
      <ellipse cx={cx - 4.4} cy={cy + 2.4} rx="1.9" ry="1.3" fill={SANTA.cheek} opacity="0.75" />
      <ellipse cx={cx + 4.4} cy={cy + 2.4} rx="1.9" ry="1.3" fill={SANTA.cheek} opacity="0.75" />
      {eye(cx - 2.8)}
      {eye(cx + 2.8)}
      <path
        d={`M${cx - 4.6} ${cy - 3.6} Q${cx - 2.8} ${cy - 4.8} ${cx - 1.1} ${cy - 3.7} M${cx + 1.1} ${cy - 3.7} Q${cx + 2.8} ${cy - 4.8} ${cx + 4.6} ${cy - 3.6}`}
        stroke={SANTA.fur}
        strokeWidth="1.3"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d={`M${cx} ${cy + 4.3} Q${cx - 3.6} ${cy + 3.2} ${cx - 5.6} ${cy + 5.8} Q${cx - 2.8} ${cy + 7.2} ${cx} ${cy + 5.8} Q${cx + 2.8} ${cy + 7.2} ${cx + 5.6} ${cy + 5.8} Q${cx + 3.6} ${cy + 3.2} ${cx} ${cy + 4.3} Z`}
        fill={SANTA.fur}
        stroke={SANTA.furShade}
        strokeWidth="0.5"
      />
      <circle cx={cx} cy={cy + 2.6} r="1.8" fill={SANTA.nose} />
      <circle cx={cx - 0.6} cy={cy + 2} r="0.5" fill={SANTA.fur} opacity="0.8" />
      <path d={`M${cx - 1.5} ${cy + 6.6} Q${cx} ${cy + 9} ${cx + 1.5} ${cy + 6.6} Z`} fill={SANTA.mouth} />
    </g>
  );
}

// His hat. `tip` is the side its tip falls to: behind him on the sleigh, where the wind takes it.
const santasHat = (cx: number, cy: number, tip: -1 | 1) => (
  <g transform={`translate(${cx} ${cy}) scale(${tip} 1)`}>
    <path d="M-7 -6.5 Q-6 -16 3 -15.5 Q10 -15 12.5 -7 L9.5 -8.6 L7.5 -6.5 Z" fill={RED} />
    <circle cx="13" cy="-6.6" r="2.8" fill={SANTA.fur} />
    <rect x="-8.2" y="-9" width="16.4" height="4.6" rx="2.3" fill={SANTA.fur} />
  </g>
);

// The list he reads in the sleigh, held up in one hand and streaming back over the sack.
const streamingList = (
  <g className="santa-list">
    <path
      d="M40 9 C33 5 27 12 20 8 C13 4 8 10 3 7 L3 15 C8 18 13 12 20 16 C27 20 33 13 40 17 Z"
      fill={SANTA.paper}
      stroke={SANTA.paperEdge}
      strokeWidth="0.8"
    />
    <path
      d="M34 11 L37 12.4 M27 12 L31 13.4 M21 11 L25 12.6 M14 9 L18 10.6 M8 10 L11 10.6"
      stroke={SANTA.writing}
      strokeWidth="1.2"
      strokeLinecap="round"
    />
    <ellipse cx="3" cy="11" rx="2" ry="4.4" fill="#efe3c8" stroke={SANTA.paperEdge} strokeWidth="0.8" />
  </g>
);

// Santa's sleigh, pulled by three reindeer, with Rudolph in front. 256 by 72: wider than a turkey.
export const SLEIGH_BOX = "0 0 256 72";
export const santasSleigh = (
  <>
    {sleighMoves}
    <path d="M71 39 Q88 44 104 37 M130 37 Q140 39 150 37 M178 37 Q188 39 198 37" stroke="#5a3a10" strokeWidth="1.3" fill="none" />
    {reindeer(98, "first")}
    {reindeer(146, "second")}
    {reindeer(194, "third", SANTA.rudolph)}
    <path d="M5 62 Q2 68 10 68 H82 Q92 68 96 58" stroke={GOLD} strokeWidth="3" fill="none" strokeLinecap="round" />
    <path d="M24 57 V67 M66 57 V67" stroke={GOLD} strokeWidth="2.4" />
    <path d="M14 46 Q10 30 19 25 L35 25 Q42 32 38 46 Z" fill={SANTA.sack} />
    <path d="M30 26 Q38 32 36 46 L38 46 Q42 32 35 25 Z" fill={SANTA.sackShade} />
    <g transform="rotate(-12 22 22)">
      <rect x="17" y="17" width="10" height="9" rx="1" fill={GREEN} />
      <rect x="21" y="17" width="2.2" height="9" fill={GOLD} />
    </g>
    <g transform="rotate(10 32 22)">
      <rect x="28" y="18" width="8" height="8" rx="1" fill="#3a7bd5" />
      <rect x="28" y="21" width="8" height="2" fill={SANTA.fur} />
    </g>
    <ellipse cx="27" cy="25.6" rx="9.5" ry="2" fill={SANTA.sackShade} />
    <path d="M40 46 Q37 30 52 28 Q67 30 64 46 Z" fill={RED} />
    <path d="M58 29 Q66 32 64 46 L59 46 Z" fill={SANTA.coatShade} />
    <path d="M60 33 Q66 34 69.5 38.5" stroke={RED} strokeWidth="4.4" strokeLinecap="round" fill="none" />
    <circle cx="69.5" cy="38.5" r="2.1" fill={SANTA.fur} />
    <circle cx="71.4" cy="39.6" r="2.3" fill={SANTA.ink} />
    {santasFace(52, 18)}
    {santasHat(52, 18, -1)}
    <path d="M44.5 32 Q39 28 40 18" stroke={RED} strokeWidth="4.4" strokeLinecap="round" fill="none" />
    <circle cx="40" cy="18.5" r="2.1" fill={SANTA.fur} />
    {streamingList}
    <circle cx="40.4" cy="14.6" r="2.4" fill={SANTA.ink} />
    <path d="M6 26 Q14 24 16 32 Q18 46 30 46 H72 Q80 46 84 40 Q88 34 94 36 Q91 39 89 46 Q83 60 68 60 H24 Q8 60 6 44 Z" fill={RED} />
    <path d="M7 46 Q9 58 24 59 H68 Q82 59 88 48 Q84 54 68 55 H24 Q12 55 7 46 Z" fill={SANTA.coatShade} />
    <path
      d="M6 26 Q14 24 16 32 Q18 46 30 46 H72 Q80 46 84 40 Q88 34 94 36"
      stroke={GOLD}
      strokeWidth="2"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M30 52 Q37 48 44 52 Q51 56 58 52" stroke={GOLD} strokeWidth="1.6" fill="none" strokeLinecap="round" />
    <circle cx="9" cy="30" r="2.2" fill={GOLD} />
  </>
);

// The tree in the corner, with gifts under it.
export const treeWithGifts = (
  <>
    <rect x="29" y="46" width="6" height="8" fill="#6a3e1a" />
    <path d="M32 10 L50 32 H14 Z" fill="#2f7a40" />
    <path d="M32 18 L54 44 H10 Z" fill={GREEN} />
    <path d="M32 6 L34 11 L39 11 L35 14 L36.5 19 L32 16 L27.5 19 L29 14 L25 11 L30 11 Z" fill={GOLD} />
    <circle cx="24" cy="36" r="2.4" fill={RED} />
    <circle cx="38" cy="30" r="2.4" fill={GOLD} />
    <circle cx="42" cy="40" r="2.4" fill="#3a7bd5" />
    <circle cx="30" cy="25" r="2.2" fill={RED} />
    <path d="M18 40 Q32 34 46 38" stroke={GOLD} strokeWidth="1.4" fill="none" />
    <rect x="6" y="48" width="16" height="12" fill={RED} />
    <rect x="13" y="48" width="3" height="12" fill={GOLD} />
    <rect x="40" y="50" width="18" height="10" fill="#3a7bd5" />
    <rect x="48" y="50" width="3" height="10" fill={SNOW} />
  </>
);

// ---- Santa beside "Thank you", and on the link's picture ----

// Santa standing, seen from the front, at the middle of x = `cx`. His right arm (at the picture's right) is `holds`:
// down at his side, or up to hold his list.
const standingSanta = (cx: number, holds: boolean) => (
  <g transform={`translate(${cx - 32} 0)`}>
    <path d="M19 57 H30 V61.5 H17.5 Q17 58.5 19 57 Z M34 57 H45 Q47 58.5 46.5 61.5 H34 Z" fill={SANTA.ink} />
    <path d="M18 36 Q32 30 46 36 L49 57 H15 Z" fill={RED} />
    <path d="M40 33.4 Q45.5 34.6 46 36 L49 57 H42.5 Z" fill={SANTA.coatShade} />
    <rect x="30" y="34" width="4" height="21" fill={SANTA.fur} />
    <rect x="14.5" y="54" width="35" height="4.4" rx="2.2" fill={SANTA.fur} />
    <rect x="16" y="44" width="32" height="4.2" fill={SANTA.ink} />
    <rect x="28" y="43" width="8" height="6.2" rx="1" fill="none" stroke={GOLD} strokeWidth="1.8" />
    <path d="M19 37 Q12.5 41 13 48" stroke={RED} strokeWidth="6" strokeLinecap="round" fill="none" />
    <ellipse cx="13" cy="48.6" rx="3.6" ry="2" fill={SANTA.fur} />
    <circle cx="13" cy="51.4" r="3" fill={SANTA.ink} />
    {holds ? (
      <path d="M45 37 Q50.5 42 50 49" stroke={RED} strokeWidth="6" strokeLinecap="round" fill="none" />
    ) : (
      <>
        <path d="M45 37 Q51.5 41 51 48" stroke={RED} strokeWidth="6" strokeLinecap="round" fill="none" />
        <ellipse cx="51" cy="48.6" rx="3.6" ry="2" fill={SANTA.fur} />
        <circle cx="51" cy="51.4" r="3" fill={SANTA.ink} />
      </>
    )}
    {santasFace(32, 20)}
    {santasHat(32, 20, -1)}
  </g>
);

const listWords = (text: string, y: number, size: number, length: number, fill = SANTA.words) => (
  <text
    x="50.5"
    y={y}
    textAnchor="middle"
    fontFamily="system-ui, sans-serif"
    fontSize={size}
    fontWeight="800"
    fill={fill}
    textLength={length}
    lengthAdjust="spacingAndGlyphs"
  >
    {text}
  </text>
);
// One line of other people's names on the list, and a tick for the guest's line.
const writing = (y: number, long: number) => (
  <path d={`M43.5 ${y} H${43.5 + long}`} stroke={SANTA.writing} strokeWidth="1.3" strokeLinecap="round" />
);
const tick = (x: number, y: number) => (
  <path d={`M${x} ${y} l1.2 1.5 l2.4 -3.4`} stroke={RED} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
);
// The list in his hand: a scroll, its heading, other people's lines, and the guest's line with two ticks. Its words are
// set to a width, so that any phone's font fits.
const heldList = (heading: ReactNode, top: number) => (
  <g transform="rotate(4 50 34)">
    <rect x="41" y="13.5" width="19" height="40" fill={SANTA.paper} stroke={SANTA.paperEdge} strokeWidth="0.8" />
    <rect x="39.5" y="10.5" width="22" height="4.2" rx="2.1" fill="#efe3c8" stroke={SANTA.paperEdge} strokeWidth="0.8" />
    <rect x="39.5" y="52.2" width="22" height="4.2" rx="2.1" fill="#efe3c8" stroke={SANTA.paperEdge} strokeWidth="0.8" />
    {heading}
    {writing(top, 13)}
    {writing(top + 4.4, 10)}
    {writing(top + 8.8, 12)}
    <path d={`M43.5 ${top + 14.4} H51`} stroke={SANTA.words} strokeWidth="1.5" strokeLinecap="round" />
    {tick(52.2, top + 15)}
    {tick(56.4, top + 15)}
  </g>
);
const listInHand = (heading: ReactNode, top: number) => (
  <>
    {standingSanta(25, true)}
    {heldList(heading, top)}
    <ellipse cx="43" cy="49.8" rx="3.6" ry="2" fill={SANTA.fur} />
    <circle cx="43.4" cy="53" r="3" fill={SANTA.ink} />
  </>
);

// After a yes: on the nice list.
export const onTheNiceList = listInHand(listWords("NICE", 23, 7.6, 15, GREEN), 28.5);
// After a no: still on it.
export const stillNice = listInHand(
  <>
    {listWords("STILL", 21, 6.5, 14)}
    {listWords("NICE", 28.4, 7.6, 15, GREEN)}
  </>,
  33,
);

// The link's picture: Santa as himself, his list not yet out. What he holds beside "Thank you" stays for a guest who
// replies.
export const santa = standingSanta(32, false);
