import type { ReactNode } from "react";

// Postcard colours: warm and bright, so that each drawing reads on the sand, on the night, and on the host's picture.

const SOOT = "#17303a";
const FOAM = "#fffcf2";
const SAND = "#f4d9a0";
const SAND_DARK = "#d9ab62";
const SUN = "#ffc93c";
const SUN_DARK = "#f59a23";
const CORAL = "#f0563a";
const CORAL_DARK = "#b9361f";
const LAGOON = "#19a7ad";
const LAGOON_DARK = "#0d6f7a";
const SKY = "#8fdcea";
const PALM = "#2f9e5b";
const PALM_DARK = "#1b7043";
const BARK = "#8a5a2b";
const STEEL = "#8fa9b0";
const BLUSH = "#ff9d8a";
const SHELL = "#ffc9b0";

const mirrored = (half: ReactNode) => (
  <>
    {half}
    <g transform="matrix(-1 0 0 1 64 0)">{half}</g>
  </>
);

// Whoever wears them is on vacation. Centred on x 32, with the bridge at y 0.
const shades = (y: number, scale = 1) => (
  <g transform={`translate(${32 - 32 * scale} ${y}) scale(${scale})`}>
    {mirrored(<path d="M16 -2 H30 V3 Q30 9 23 9 Q16 9 16 3 Z" fill={SOOT} stroke={FOAM} strokeWidth="0.8" />)}
    <path d="M30 0 H34 M16 -1 L11 -3 M48 -1 L53 -3" stroke={SOOT} strokeWidth="2" strokeLinecap="round" />
    <path d="M19 1 L22 4 M36 1 L39 4" stroke={SKY} strokeWidth="1.6" strokeLinecap="round" />
  </g>
);

const claw = (
  <>
    <g className="vacation-claw">
      <path d="M16 36 C8 34 6 28 9 22" stroke={CORAL_DARK} strokeWidth="4.5" fill="none" strokeLinecap="round" />
      <path
        d="M9 24 C1 22 0 11 7 6 C7 11 9 13 12 13 C13 10 15 8 18 8 C20 16 16 24 9 24 Z"
        fill={CORAL}
        stroke={CORAL_DARK}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </g>
    <path d="M15 44 L6 42 M16 49 L7 51 M20 52 L14 59" stroke={CORAL_DARK} strokeWidth="3" strokeLinecap="round" />
    <path d="M27 28 V18" stroke={CORAL_DARK} strokeWidth="2.6" strokeLinecap="round" />
  </>
);
export const crab = (
  <>
    {mirrored(claw)}
    <ellipse cx="32" cy="40" rx="20" ry="15" fill={CORAL} stroke={CORAL_DARK} strokeWidth="1.2" />
    <ellipse cx="32" cy="46" rx="14" ry="7" fill={BLUSH} opacity="0.55" />
    {shades(21, 0.82)}
    <path d="M24 40 Q32 49 40 40 Q32 43 24 40 Z" fill={SOOT} />
    <path d="M27.5 42 Q32 46 36.5 42 Q32 43.4 27.5 42 Z" fill={BLUSH} />
  </>
);

export const sun = (
  <>
    <circle cx="32" cy="32" r="26" fill="none" stroke={SUN_DARK} strokeWidth="9" strokeDasharray="6 7.61" />
    <circle cx="32" cy="32" r="19.5" fill={SUN} stroke={SUN_DARK} strokeWidth="1.2" />
    {shades(26)}
    <path d="M24 40 Q32 48 40 40" stroke={SOOT} strokeWidth="2.2" fill="none" strokeLinecap="round" />
    <circle cx="19" cy="38" r="2.8" fill={BLUSH} />
    <circle cx="45" cy="38" r="2.8" fill={BLUSH} />
  </>
);

export const sparkle = (
  <>
    <path
      d="M32 3 C34 22 42 30 61 32 C42 34 34 42 32 61 C30 42 22 34 3 32 C22 30 30 22 32 3 Z"
      fill={SUN}
      stroke={SUN_DARK}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path d="M32 18 C33 27 37 31 46 32 C37 33 33 37 32 46 C31 37 27 33 18 32 C27 31 31 27 32 18 Z" fill={FOAM} />
  </>
);

export const scallop = (
  <>
    <path d="M24 54 L22 60 H42 L40 54 Z" fill={BLUSH} stroke={CORAL_DARK} strokeWidth="1.2" strokeLinejoin="round" />
    <path
      d="M32 56 C20 56 8 44 5 30 C4 24 9 21 12 22 C12 15 18 12 22 14 C23 8 29 6 32 8 C35 6 41 8 42 14 C46 12 52 15 52 22 C55 21 60 24 59 30 C56 44 44 56 32 56 Z"
      fill={SHELL}
      stroke={CORAL_DARK}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path
      d="M32 54 V11 M32 54 L22 16 M32 54 L42 16 M32 54 L13 25 M32 54 L51 25 M32 54 L8 33 M32 54 L56 33"
      stroke={CORAL}
      strokeWidth="1.4"
      strokeLinecap="round"
    />
  </>
);

export const spiralShell = (
  <g transform="rotate(-20 32 32)">
    <path
      d="M6 44 C6 26 20 10 38 10 C52 10 60 22 58 34 C56 46 44 54 30 54 C20 54 12 52 6 44 Z"
      fill={SUN_DARK}
      stroke={CORAL_DARK}
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    <path d="M6 44 C14 46 18 44 22 40 C18 50 24 54 30 54 C20 54 12 52 6 44 Z" fill={SHELL} />
    <path
      d="M22 40 C18 26 30 16 42 20 C53 24 52 40 42 42 C33 44 28 36 34 30 C38 27 44 30 42 34"
      stroke={CORAL_DARK}
      strokeWidth="2.4"
      fill="none"
      strokeLinecap="round"
    />
  </g>
);

export const starfish = (
  <g transform="rotate(12 32 32)">
    <path
      d="M32 4 C35 4 37 16 40 22 C46 23 60 23 61 27 C62 31 50 37 46 41 C47 47 52 58 49 60 C46 62 37 54 32 51 C27 54 18 62 15 60 C12 58 17 47 18 41 C14 37 2 31 3 27 C4 23 18 23 24 22 C27 16 29 4 32 4 Z"
      fill={CORAL}
      stroke={CORAL_DARK}
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    <path
      d="M32 12 V22 M51 28 L42 30 M44 53 L38 44 M20 53 L26 44 M13 28 L22 30"
      stroke={SHELL}
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeDasharray="0.1 4.4"
    />
    <circle cx="27.5" cy="31" r="2" fill={SOOT} />
    <circle cx="36.5" cy="31" r="2" fill={SOOT} />
    <path d="M28 36 Q32 40 36 36" stroke={SOOT} strokeWidth="1.8" fill="none" strokeLinecap="round" />
  </g>
);

export const beachBall = (
  <g transform="rotate(-14 32 32)">
    <circle cx="32" cy="32" r="27" fill={FOAM} stroke={LAGOON_DARK} strokeWidth="1.2" />
    <path d="M28 21 C24 13 26 8 32 5 A27 27 0 0 1 57 22 C47 17 36 16 28 21 Z" fill={CORAL} />
    <path d="M28 21 C37 26 43 42 37 58.5 A27 27 0 0 1 17 54.5 C22 44 25 32 28 21 Z" fill={SUN} />
    <path d="M28 21 C18 21 9 24 5.4 36 A27 27 0 0 0 9 46 C14 36 20 27 28 21 Z" fill={LAGOON} />
    <circle cx="28" cy="21" r="4.6" fill={FOAM} stroke={LAGOON_DARK} strokeWidth="1" />
    <path d="M45 42 Q49 37 50 31" stroke={SKY} strokeWidth="3" fill="none" strokeLinecap="round" />
  </g>
);

const flipFlop = (ground: string, strap: string) => (
  <>
    <path
      d="M18 5 C27 5 30 15 29 27 C28 37 28 50 21 56 C14 60 8 54 8 44 C8 32 6 26 8 16 C9 9 13 5 18 5 Z"
      fill={ground}
      stroke={LAGOON_DARK}
      strokeWidth="1.3"
    />
    <path
      d="M9 30 C10 22 14 17 18 12 C22 17 26 22 28 29"
      stroke={strap}
      strokeWidth="3.4"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="18" cy="12" r="2.4" fill={FOAM} />
  </>
);
const eyesAndSmile = (y: number) => (
  <>
    <circle cx="27" cy={y} r="2.1" fill={SOOT} />
    <circle cx="37" cy={y} r="2.1" fill={SOOT} />
    <circle cx="27.7" cy={y - 0.7} r="0.7" fill={FOAM} />
    <circle cx="37.7" cy={y - 0.7} r="0.7" fill={FOAM} />
    <path d={`M27 ${y + 5} Q32 ${y + 10} 37 ${y + 5}`} stroke={SOOT} strokeWidth="1.8" fill="none" strokeLinecap="round" />
  </>
);
export const flipFlops = (
  <>
    <g transform="rotate(-10 18 32)">{flipFlop(LAGOON, CORAL)}</g>
    <g transform="translate(30 3) rotate(9 18 32)">{flipFlop(SUN, CORAL)}</g>
  </>
);

export const coconutDrink = (
  <>
    <path d="M38 24 L46 3" stroke={CORAL} strokeWidth="3" strokeLinecap="round" />
    <path d="M46 3 L55 7" stroke={CORAL} strokeWidth="3" strokeLinecap="round" />
    <path d="M18 22 L24 12" stroke={BARK} strokeWidth="1.4" />
    <path
      d="M9 13 Q22 0 34 12 Q29 10 26 13 Q22 10 18 13 Q14 10 9 13 Z"
      fill={LAGOON}
      stroke={LAGOON_DARK}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M9 34 C9 21 55 21 55 34 C55 50 45 60 32 60 C19 60 9 50 9 34 Z" fill={BARK} stroke="#e0c49a" strokeWidth="1.2" />
    <ellipse cx="32" cy="27" rx="21" ry="6.4" fill={FOAM} />
    <ellipse cx="32" cy="27.6" rx="15.5" ry="3.8" fill={SKY} />
    <circle cx="52" cy="24" r="7" fill="#a6d84a" stroke={PALM_DARK} strokeWidth="1.3" />
    <path d="M52 18 V30 M46 24 H58" stroke={FOAM} strokeWidth="1" />
    {eyesAndSmile(41)}
  </>
);

export const iceCream = (
  <g transform="rotate(10 32 32)">
    <path d="M18 30 H46 L32 62 Z" fill={SAND_DARK} stroke={BARK} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M23 31 L37 50 M31 31 L41 44 M41 31 L28 52 M33 31 L24 44" stroke={BARK} strokeWidth="1" />
    <circle cx="32" cy="14" r="10.5" fill={SHELL} />
    <path
      d="M16 28 C12 18 22 14 32 18 C44 14 52 20 48 28 C48 36 44 36 43 31 C41 36 37 33 36 31 C33 39 28 38 27 31 C24 34 21 33 20 31 C18 34 16 32 16 28 Z"
      fill={FOAM}
      stroke={SAND_DARK}
      strokeWidth="1"
    />
    <circle cx="33" cy="4.5" r="3.6" fill={CORAL} />
  </g>
);

export const suitcase = (
  <g transform="rotate(-6 32 32)">
    <path d="M23 16 V10 Q23 7 26 7 H38 Q41 7 41 10 V16" stroke={BARK} strokeWidth="3.4" fill="none" />
    <rect x="5" y="15" width="54" height="40" rx="6" fill={LAGOON} stroke={LAGOON_DARK} strokeWidth="1.4" />
    <path d="M17 15 V55 M47 15 V55" stroke={BARK} strokeWidth="4.5" />
    <circle cx="31" cy="30" r="8" fill={SUN} stroke={SUN_DARK} strokeWidth="1" />
    <path d="M25 42 L38 38 L40 47 L27 51 Z" fill={FOAM} />
    <path d="M28 43.5 Q33 40.5 37 41 M29 47 L37 44.6" stroke={CORAL} strokeWidth="1.4" fill="none" strokeLinecap="round" />
    <path d="M9 55 V59 M55 55 V59" stroke={SOOT} strokeWidth="3.4" strokeLinecap="round" />
  </g>
);

export const postcard = (
  <g transform="rotate(-8 32 32)">
    <rect x="2" y="13" width="60" height="40" rx="2.5" fill={FOAM} stroke={SAND_DARK} strokeWidth="1.2" />
    <rect x="5" y="16" width="29" height="34" rx="1" fill={SKY} />
    <circle cx="20" cy="33" r="8.5" fill={SUN} />
    <path d="M5 37 Q12 33 19.5 37 T34 37 V50 H5 Z" fill={LAGOON} />
    <path d="M5 43 Q12 40 19.5 43 T34 43" stroke={FOAM} strokeWidth="1.3" fill="none" />
    <path d="M37 33 H58 M37 39 H58 M37 45 H52" stroke={SAND_DARK} strokeWidth="1.5" strokeLinecap="round" />
    <rect x="49" y="17" width="9.5" height="11" fill={CORAL} stroke={FOAM} strokeWidth="1" strokeDasharray="1.5 1" />
  </g>
);

export const bottle = (
  <g transform="rotate(38 32 32)">
    <rect x="27" y="1" width="10" height="7" rx="1.5" fill={BARK} />
    <path
      d="M27 8 H37 V18 C37 22 44 24 44 32 V56 Q44 62 38 62 H26 Q20 62 20 56 V32 C20 24 27 22 27 18 Z"
      fill={LAGOON}
      fillOpacity="0.8"
      stroke={SKY}
      strokeWidth="1.5"
    />
    <rect x="25" y="29" width="14" height="23" rx="2" fill={SAND} transform="rotate(8 32 40)" />
    <path d="M28 35 H36 M28 40 H36 M28 45 H33" stroke={BARK} strokeWidth="1.2" strokeLinecap="round" transform="rotate(8 32 40)" />
    <path d="M24 30 V52" stroke={FOAM} strokeWidth="2" strokeLinecap="round" opacity="0.8" />
  </g>
);

const panels = "M32 7 C17 7 6 18 4 32 Q11 26 17.5 32 Q24 26 32 32 Q40 26 46.5 32 Q53 26 60 32 C58 18 47 7 32 7 Z";
export const umbrella = (
  <>
    <path d="M6 60 Q32 48 58 60 Z" fill={SAND} stroke={SAND_DARK} strokeWidth="1.2" />
    <path d="M33 6 L33 55" stroke={BARK} strokeWidth="3" strokeLinecap="round" />
    <path d={panels} fill={CORAL} stroke={CORAL_DARK} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M32 7 C25 12 19 21 17.5 32 Q24 26 32 32 Q40 26 46.5 32 C45 21 39 12 32 7 Z" fill={FOAM} />
    <path d="M32 7 C29 14 28 24 32 32 C36 24 35 14 32 7 Z" fill={SUN} />
  </>
);

export const surfboard = (
  <g transform="rotate(32 32 32)">
    <path d="M32 1 C43 12 45 44 37 60 Q32 64 27 60 C19 44 21 12 32 1 Z" fill={FOAM} stroke={LAGOON_DARK} strokeWidth="1.4" />
    <path d="M23.3 27 C28 31 36 31 40.7 27 L41 36 C36 40 28 40 23 36 Z" fill={CORAL} />
    <path d="M23 40 C28 44 36 44 41 40 L40.2 45 C36 49 28 49 23.8 45 Z" fill={SUN} />
    <path d="M32 2 V60" stroke={LAGOON} strokeWidth="1.2" />
  </g>
);

const coconuts = (
  <>
    <circle cx="36" cy="23" r="3.3" fill={BARK} />
    <circle cx="42" cy="24.5" r="3" fill="#6e4520" />
  </>
);
// A palm on a small island, with a neighbour on the sand.
export const island = (
  <>
    <path d="M1 57 Q10 52 17 56 T32 56 T47 56 T63 57 V62 Q48 64 32 62 T1 62 Z" fill={LAGOON} stroke={LAGOON_DARK} strokeWidth="1" />
    <path d="M6 56 C14 44 48 42 58 56 Q32 61 6 56 Z" fill={SAND} stroke={SAND_DARK} strokeWidth="1.2" />
    <path d="M28 49 C31 37 33 30 38 22 L42 24 C38 31 36 38 35 49 Z" fill={BARK} stroke="#6e4520" strokeWidth="0.8" strokeLinejoin="round" />
    <path
      d="M39 22 C30 12 18 12 8 22 C15 19 20 19 24 21 C20 22 16 26 14 33 C22 25 31 22 39 22 Z"
      fill={PALM}
      stroke={PALM_DARK}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M39 22 C36 12 28 5 17 4 C25 7 29 12 30 15 C34 14 37 17 39 22 Z" fill={PALM_DARK} />
    <path
      d="M39 22 C45 11 54 9 62 15 C55 14 51 16 49 18 C54 19 58 23 60 31 C53 24 46 22 39 22 Z"
      fill={PALM}
      stroke={PALM_DARK}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M39 22 C40 13 45 7 53 4 C49 9 47 12 46 15 C43 16 41 18 39 22 Z" fill={PALM_DARK} />
    {coconuts}
    <g transform="translate(5 42) scale(0.26)">{crab}</g>
  </>
);

const flap = (wings: string) => <animate attributeName="d" dur="0.5s" repeatCount="indefinite" values={wings} />;
// She wants the pilot's sandwich. Her call is the sound of a pass.
const gull = (
  <g transform="translate(0 28)">
    <path d="M4 22 L12 20 L12 28 Z" fill={FOAM} stroke={LAGOON_DARK} strokeWidth="0.8" />
    <path
      d="M10 22 C14 14 28 13 35 19 C38 14 44 14 46 19 C47 24 42 27 36 28 C26 32 15 30 10 22 Z"
      fill={FOAM}
      stroke={LAGOON_DARK}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M46 18 L55 21 L46 23 Z" fill={SUN_DARK} />
    <circle cx="41" cy="18.5" r="1.5" fill={SOOT} />
    <path d="M22 19 C20 10 12 3 3 2 C8 10 12 18 28 21 Z" fill="#c9d6da" stroke={LAGOON_DARK} strokeWidth="1" strokeLinejoin="round">
      {flap(
        "M22 19 C20 10 12 3 3 2 C8 10 12 18 28 21 Z;M22 22 C18 26 10 32 2 34 C8 36 18 32 28 23 Z;M22 19 C20 10 12 3 3 2 C8 10 12 18 28 21 Z",
      )}
    </path>
  </g>
);

const flutter = (edge: (top: number, bottom: number) => string) => (
  <animate attributeName="d" dur="0.8s" repeatCount="indefinite" values={[edge(28, 54), edge(32, 58), edge(28, 54)].join(";")} />
);
const bannerEdge = (top: number, bottom: number) =>
  `M58 ${top} Q90 ${top + 5} 124 ${top + 1} T192 30 V52 Q158 ${bottom + 1} 124 ${bottom - 1} T58 ${bottom} L66 ${(top + bottom) / 2} Z`;
const banner = (
  <>
    <path d={bannerEdge(28, 54)} fill={FOAM} stroke={CORAL} strokeWidth="1.6" strokeLinejoin="round">
      {flutter(bannerEdge)}
    </path>
    <text x="129" y="45" textAnchor="middle" fill={CORAL_DARK} fontFamily="system-ui, sans-serif" fontSize="10.5" fontWeight="800">
      WISH YOU WERE HERE
    </text>
    <path d="M192 30 L204 40 M192 52 L204 40 H216" stroke={STEEL} strokeWidth="1.2" fill="none" />
  </>
);

const seaplane = (
  <>
    <path d="M216 34 L208 14 H220 L234 32 Z" fill={LAGOON} stroke={LAGOON_DARK} strokeWidth="1" strokeLinejoin="round" />
    <path d="M250 50 L244 66 M272 50 L276 66" stroke={STEEL} strokeWidth="2.4" strokeLinecap="round" />
    <path
      d="M228 66 H286 Q294 66 296 62 Q294 73 282 73 H236 Q229 73 228 66 Z"
      fill={FOAM}
      stroke={LAGOON_DARK}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path
      d="M214 37 C232 26 262 22 280 26 Q292 30 292 40 Q290 52 270 54 C250 56 228 50 214 37 Z"
      fill={CORAL}
      stroke={CORAL_DARK}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path d="M222 40 C240 45 268 45 291 38 V42 C268 50 240 49 226 43 Z" fill={FOAM} />
    <path
      d="M256 28 C256 18 262 14 270 14 C278 14 283 21 283 30 Z"
      fill={SKY}
      stroke={LAGOON_DARK}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <g transform="translate(251 5) scale(0.5)">
      <ellipse cx="32" cy="30" rx="17" ry="14" fill={CORAL} stroke={CORAL_DARK} strokeWidth="1.2" />
      {shades(24, 0.8)}
      <path d="M25 36 Q32 42 39 36" stroke={SOOT} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </g>
    <path d="M244 3 H286 Q290 6 286 9 H240 Q238 5 244 3 Z" fill={SUN} stroke={SUN_DARK} strokeWidth="1" strokeLinejoin="round" />
    <path d="M249 9 L256 28 M281 9 L278 28" stroke={STEEL} strokeWidth="1.6" />
    <rect x="290" y="35" width="6" height="8" rx="2" fill={STEEL} />
    <ellipse cx="297" cy="39" rx="2.4" ry="17" fill={STEEL} fillOpacity="0.7">
      <animate attributeName="ry" dur="0.12s" repeatCount="indefinite" values="17;4;17" />
    </ellipse>
  </>
);
export const PLANE_BOX = "0 0 300 90";
export const seaplaneWithABanner = (
  <>
    {gull}
    {banner}
    {seaplane}
  </>
);
