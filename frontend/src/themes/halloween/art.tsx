import type { ReactNode } from "react";

// A dark shape has a pale rim, because the card can be light or dark, and the picture behind it is the host's.

const SOOT = "#231a33";
const RIM = "#8d7bb8";
const PURPLE = "#6b3fa0";
const PLUM = "#4a2a78";
const PUMPKIN = "#e8701a";
const PUMPKIN_LIGHT = "#f49a3c";
const PUMPKIN_DARK = "#b84f0a";
const CANDLE = "#ffd54a";
const STEM = "#6f9a3a";
const GHOST = "#f7f5ff";
const MIST = "#b4acd6";
const WOOD = "#7a4a20";
const BLUSH = "#f4a6b4";
const WITCH_SKIN = "#a9dc6e";

const pairOfEyes = (left: number, right: number, y: number, r = 2.4) => (
  <>
    <circle cx={left} cy={y} r={r} fill={SOOT} />
    <circle cx={right} cy={y} r={r} fill={SOOT} />
    <circle cx={left + r / 3} cy={y - r / 3} r={r / 3} fill={GHOST} />
    <circle cx={right + r / 3} cy={y - r / 3} r={r / 3} fill={GHOST} />
  </>
);

const wings =
  "M32 26 C27 18 18 16 4 19 C10 24 10 31 7 38 C14 33 19 35 23 42 C25 38 28 37 32 40 C36 37 39 38 41 42 C45 35 50 33 57 38 C54 31 54 24 60 19 C46 16 37 18 32 26 Z";
export const bat = (
  <>
    <path d={wings} fill={SOOT} stroke={RIM} strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M24 22 L25 12 L30 18 H34 L39 12 L40 22 Z" fill={SOOT} stroke={RIM} strokeWidth="1.4" strokeLinejoin="round" />
    <circle cx="32" cy="26" r="8.5" fill={SOOT} />
    <circle cx="28.5" cy="25" r="2.3" fill={CANDLE} />
    <circle cx="35.5" cy="25" r="2.3" fill={CANDLE} />
    <circle cx="28.8" cy="25" r="1" fill={SOOT} />
    <circle cx="35.8" cy="25" r="1" fill={SOOT} />
    <path d="M28.5 30 Q32 33 35.5 30 L34.2 31.1 L33.4 33.2 L32.4 31.8 Z" fill={GHOST} />
  </>
);

const LEAF_COLOURS = [PUMPKIN, "#d94f1e", "#e8b23a", "#8c3a12"];
export const leaf = (nth: number) => (
  <>
    <path
      d="M32 60 V48 C24 52 14 50 10 44 C14 42 15 40 13 36 C8 34 6 28 7 22 C12 24 16 24 19 21 C18 15 22 10 26 6 C28 11 30 13 32 14 C34 13 36 11 38 6 C42 10 46 15 45 21 C48 24 52 24 57 22 C58 28 56 34 51 36 C49 40 50 42 54 44 C50 50 40 52 32 48"
      fill={LEAF_COLOURS[nth % LEAF_COLOURS.length]}
    />
    <path
      d="M32 58 V20 M32 40 L20 32 M32 40 L44 32 M32 30 L24 22 M32 30 L40 22"
      stroke="#5c2a0c"
      strokeWidth="1.5"
      fill="none"
      strokeLinecap="round"
    />
  </>
);

export const candyCorn = (
  <g transform="rotate(14 32 32)">
    <path d="M32 5 C36 5 52 44 54 51 C55 57 49 59 32 59 C15 59 9 57 10 51 C12 44 28 5 32 5 Z" fill={CANDLE} />
    <path d="M24.8 23 C28 25 36 25 39.2 23 L47.2 42 C40 45 24 45 16.8 42 Z" fill={PUMPKIN} />
    <path d="M32 5 C34 5 37 14 39.2 23 C36 25 28 25 24.8 23 C27 14 30 5 32 5 Z" fill={GHOST} />
  </g>
);

export const wrappedCandy = (
  <g transform="rotate(-18 32 32)">
    <path d="M18 32 L4 21 L8 32 L4 43 Z" fill={PURPLE} />
    <path d="M46 32 L60 21 L56 32 L60 43 Z" fill={PURPLE} />
    <circle cx="32" cy="32" r="16" fill={PUMPKIN} />
    <path
      d="M22 20 Q30 32 22 44 M32 16 Q40 32 32 48 M42 20 Q50 32 42 44"
      stroke={CANDLE}
      strokeWidth="3.4"
      fill="none"
      strokeLinecap="round"
    />
    <ellipse cx="26" cy="24" rx="4" ry="2.4" fill={GHOST} opacity="0.55" transform="rotate(-30 26 24)" />
  </g>
);

const ghostBody =
  "M12 32 C12 14 21 5 32 5 C43 5 52 14 52 32 V56 C49 60 46 60 43 55 C40 60 36 60 32 55 C28 60 24 60 21 55 C18 60 15 60 12 56 Z";
export const ghost = (
  <>
    <path d={ghostBody} fill={GHOST} stroke={MIST} strokeWidth="1.8" strokeLinejoin="round" />
    <path
      d="M12 32 Q4 30 6 22 Q10 24 13 26 M52 32 Q60 30 58 22 Q54 24 51 26"
      fill={GHOST}
      stroke={MIST}
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    {pairOfEyes(25, 39, 24, 3.6)}
    <ellipse cx="20" cy="31" rx="3.4" ry="2.2" fill={BLUSH} />
    <ellipse cx="44" cy="31" rx="3.4" ry="2.2" fill={BLUSH} />
    <path d="M27 31 Q32 42 37 31 Z" fill={SOOT} />
    <path d="M29.5 34.5 Q32 39 34.5 34.5 Q32 36 29.5 34.5 Z" fill={BLUSH} />
  </>
);

const pumpkinBody = (face: ReactNode) => (
  <>
    <path d="M32 18 C31 11 35 8 40 6 L43 11 C39 12 37 14 37 18 Z" fill={STEM} />
    <path d="M38 12 C44 8 50 9 54 13 C49 16 43 16 38 12 Z" fill="#8bb54a" />
    <ellipse cx="14" cy="38" rx="11" ry="18" fill={PUMPKIN_DARK} />
    <ellipse cx="50" cy="38" rx="11" ry="18" fill={PUMPKIN_DARK} />
    <ellipse cx="22" cy="38" rx="12" ry="20" fill={PUMPKIN} />
    <ellipse cx="42" cy="38" rx="12" ry="20" fill={PUMPKIN} />
    <ellipse cx="32" cy="38" rx="10" ry="20.5" fill={PUMPKIN_LIGHT} />
    {face}
  </>
);
export const jackOLantern = pumpkinBody(
  <>
    <path d="M14 26 L25 22 L24 33 Z" fill={SOOT} />
    <path d="M50 26 L39 22 L40 33 Z" fill={SOOT} />
    <path d="M16.5 27.5 L23 25 L22.6 31 Z" fill={CANDLE} />
    <path d="M47.5 27.5 L41 25 L41.4 31 Z" fill={CANDLE} />
    <path d="M32 31 L35 36 H29 Z" fill={SOOT} />
    <path d="M11 40 Q32 50 53 40 Q50 53 32 53 Q14 53 11 40 Z" fill={SOOT} />
    <path d="M15 42.5 Q32 50.5 49 42.5 Q46 51 32 51 Q18 51 15 42.5 Z" fill={CANDLE} />
    <path d="M22 44.8 H27 V48.6 H22 Z M37 44.8 H42 V48.6 H37 Z M29 51.2 H35 V47.4 H29 Z" fill={SOOT} />
  </>,
);

export const blackCat = (
  <>
    <path
      d="M44 52 C56 52 58 40 52 34 C50 32 47 34 49 37 C52 42 49 47 42 46 Z"
      fill={SOOT}
      stroke={RIM}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M20 58 C16 46 20 34 32 34 C44 34 48 46 44 58 Z" fill={SOOT} stroke={RIM} strokeWidth="1.4" strokeLinejoin="round" />
    <path
      d="M16 12 L27 18 H37 L48 12 L47 28 C47 36 40 40 32 40 C24 40 17 36 17 28 Z"
      fill={SOOT}
      stroke={RIM}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M19 16 L24 19 L20 22 Z M45 16 L40 19 L44 22 Z" fill={BLUSH} />
    <ellipse cx="25.5" cy="26" rx="4.2" ry="4.6" fill={CANDLE} />
    <ellipse cx="38.5" cy="26" rx="4.2" ry="4.6" fill={CANDLE} />
    <ellipse cx="26" cy="26" rx="1.3" ry="3.8" fill={SOOT} />
    <ellipse cx="39" cy="26" rx="1.3" ry="3.8" fill={SOOT} />
    <path d="M30.6 31.5 H33.4 L32 33.2 Z" fill={BLUSH} />
    <path d="M32 33.2 Q30 36 27.5 34.6 M32 33.2 Q34 36 36.5 34.6" stroke={MIST} strokeWidth="1.1" fill="none" strokeLinecap="round" />
    <path d="M20 31 L9 29 M20 33.5 L10 35 M44 31 L55 29 M44 33.5 L54 35" stroke={MIST} strokeWidth="1" strokeLinecap="round" />
    <path d="M24 58 V50 M40 58 V50" stroke={RIM} strokeWidth="1.2" strokeLinecap="round" />
  </>
);

export const witchHat = (
  <g transform="rotate(-10 32 32)">
    <ellipse cx="32" cy="50" rx="27" ry="8" fill={SOOT} stroke={RIM} strokeWidth="1.4" />
    <path
      d="M18 49 C22 36 26 22 37 6 C38 12 42 16 48 16 C43 20 43 34 46 49 Q32 54 18 49 Z"
      fill={PLUM}
      stroke={RIM}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M18.5 44 Q32 49 45.5 44 L46 50 Q32 55 18 50 Z" fill={PUMPKIN} />
    <rect x="27" y="43" width="10" height="10" rx="1.5" fill="none" stroke={CANDLE} strokeWidth="2.4" />
  </g>
);

export const spider = (
  <>
    <path d="M32 0 V24" stroke={MIST} strokeWidth="1.2" />
    <path
      d="M22 34 Q10 24 6 32 M22 38 Q9 34 5 42 M23 43 Q12 44 9 53 M26 46 Q19 51 18 59 M42 34 Q54 24 58 32 M42 38 Q55 34 59 42 M41 43 Q52 44 55 53 M38 46 Q45 51 46 59"
      stroke={RIM}
      strokeWidth="2.6"
      fill="none"
      strokeLinecap="round"
    />
    <circle cx="32" cy="36" r="13" fill={SOOT} stroke={RIM} strokeWidth="1.4" />
    <circle cx="27" cy="33" r="5" fill={GHOST} />
    <circle cx="37" cy="33" r="5" fill={GHOST} />
    <circle cx="28" cy="34" r="2.4" fill={SOOT} />
    <circle cx="38" cy="34" r="2.4" fill={SOOT} />
    <path d="M27 42 Q32 46 37 42" stroke={PUMPKIN_LIGHT} strokeWidth="1.8" fill="none" strokeLinecap="round" />
  </>
);

export const cauldron = (
  <>
    <circle cx="18" cy="16" r="4" fill="#a9dc6e" />
    <circle cx="44" cy="10" r="3" fill="#a9dc6e" />
    <circle cx="32" cy="5" r="2" fill="#c8ec9c" />
    <path d="M10 26 Q18 16 26 24 Q34 14 42 24 Q48 18 54 26 V32 H10 Z" fill="#7cc24a" />
    <path d="M8 30 H56 C57 46 50 54 42 56 H22 C14 54 7 46 8 30 Z" fill={SOOT} stroke={RIM} strokeWidth="1.4" strokeLinejoin="round" />
    <rect x="5" y="26" width="54" height="6" rx="3" fill={SOOT} stroke={RIM} strokeWidth="1.4" />
    <path d="M20 40 Q19 48 25 51" stroke={RIM} strokeWidth="2" fill="none" strokeLinecap="round" />
    <path d="M18 56 L14 62 M46 56 L50 62" stroke={RIM} strokeWidth="3.6" strokeLinecap="round" />
    <path d="M26 58 Q32 50 38 58 Q36 63 32 63 Q28 63 26 58 Z" fill={PUMPKIN} />
    <path d="M29 59 Q32 55 35 59 Q34 62 32 62 Q30 62 29 59 Z" fill={CANDLE} />
  </>
);

export const owl = (
  <>
    <path d="M6 54 H58" stroke={WOOD} strokeWidth="5" strokeLinecap="round" />
    <path
      d="M14 22 L12 8 L24 15 C28 13 36 13 40 15 L52 8 L50 22 C54 32 52 50 32 52 C12 50 10 32 14 22 Z"
      fill="#8a5a2b"
      stroke="#e0c49a"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    <ellipse cx="32" cy="40" rx="11" ry="10" fill="#d9b48a" />
    <path d="M26 37 Q28 40 30 37 M34 37 Q36 40 38 37 M30 43 Q32 46 34 43" stroke="#8a5a2b" strokeWidth="1.3" fill="none" />
    <circle cx="24" cy="25" r="8.5" fill={GHOST} />
    <circle cx="40" cy="25" r="8.5" fill={GHOST} />
    <circle cx="25" cy="26" r="4" fill={SOOT} />
    <circle cx="39" cy="26" r="4" fill={SOOT} />
    <circle cx="26.3" cy="24.6" r="1.3" fill={GHOST} />
    <circle cx="40.3" cy="24.6" r="1.3" fill={GHOST} />
    <path d="M29.5 30 H34.5 L32 34.5 Z" fill={CANDLE} />
    <path d="M24 52 V56 M28 52 V56 M36 52 V56 M40 52 V56" stroke={CANDLE} strokeWidth="2.2" strokeLinecap="round" />
  </>
);

export const mummy = (
  <>
    <path
      d="M14 26 C14 12 22 6 32 6 C42 6 50 12 50 26 V58 H14 Z"
      fill="#efe6d2"
      stroke="#a89878"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M14 16 L46 10 M14 24 L50 18 M16 44 L50 38 M14 52 L50 46 M14 58 L48 54"
      stroke="#b8a888"
      strokeWidth="2"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M14 28 L50 22 V36 L14 40 Z" fill={SOOT} />
    <circle cx="25" cy="31" r="5" fill={GHOST} />
    <circle cx="40" cy="29.5" r="3.8" fill={GHOST} />
    <circle cx="26" cy="32" r="2.2" fill={SOOT} />
    <circle cx="39.5" cy="30.5" r="1.7" fill={SOOT} />
    <path d="M26 46 Q32 50 38 45" stroke="#7a6a4c" strokeWidth="1.8" fill="none" strokeLinecap="round" />
  </>
);

export const moon = (
  <>
    <circle cx="32" cy="32" r="28" fill="#ffe9a8" />
    <circle cx="20" cy="22" r="5" fill="#f2d78c" />
    <circle cx="44" cy="44" r="7" fill="#f2d78c" />
    <circle cx="44" cy="20" r="3" fill="#f2d78c" />
    <g transform="translate(12 16) scale(0.62)">
      <path d={wings} fill={SOOT} />
      <path d="M24 22 L25 12 L30 18 H34 L39 12 L40 22 Z" fill={SOOT} />
      <circle cx="32" cy="26" r="8.5" fill={SOOT} />
    </g>
  </>
);

const pail = (x: number, y: number, scale: number) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <path d="M12 28 Q32 -8 52 28" stroke={RIM} strokeWidth="3" fill="none" />
    <circle cx="24" cy="22" r="6" fill={PURPLE} />
    <circle cx="38" cy="20" r="6" fill="#d94f1e" />
    <path d="M28 14 L36 12 L34 24 L26 24 Z" fill={CANDLE} />
    <path d="M10 26 H54 C56 42 50 58 40 60 H24 C14 58 8 42 10 26 Z" fill={PUMPKIN} />
    <path d="M10 26 H54 V30 H10 Z" fill={PUMPKIN_DARK} />
    <path d="M18 36 L26 34 L25 42 Z M46 36 L38 34 L39 42 Z" fill={SOOT} />
    <path d="M18 46 Q32 54 46 46 Q42 56 32 56 Q22 56 18 46 Z" fill={SOOT} />
  </g>
);
export const candyPail = pail(0, 0, 1);

const ghostOnARope = (
  <>
    <path d="M100 56 Q72 66 44 48" stroke={MIST} strokeWidth="1.8" fill="none" />
    <g transform="translate(6 20) scale(0.72)">
      <path
        d="M18 32 C18 16 26 8 36 8 C46 8 54 16 54 32 C54 42 46 50 34 50 C24 54 12 56 2 52 C8 50 12 46 8 44 C14 42 18 40 18 32 Z"
        fill={GHOST}
        stroke={MIST}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M54 30 Q62 36 56 42" stroke={MIST} strokeWidth="5" fill="none" strokeLinecap="round" />
      {pairOfEyes(35, 46, 24, 3)}
      <path d="M36 32 Q42 40 47 31 Z" fill={SOOT} />
      <ellipse cx="29" cy="30" rx="3" ry="2" fill={BLUSH} />
    </g>
  </>
);
const broom = (
  <>
    <path d="M126 46 L250 33" stroke={WOOD} strokeWidth="4.5" strokeLinecap="round" />
    <path
      d="M128 46 C112 36 96 34 84 34 C92 40 88 44 80 46 C88 48 90 52 84 58 C98 58 114 56 128 46 Z"
      fill="#e0a83a"
      stroke="#a87418"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    <path d="M122 46 L90 40 M122 47 L88 47 M122 48 L92 54" stroke="#a87418" strokeWidth="1.2" />
    <rect x="122" y="40" width="7" height="12" rx="2" fill={PURPLE} transform="rotate(-6 125 46)" />
  </>
);
const catOnTheBroom = (
  <g transform="translate(130 22) scale(0.42)">
    <path d="M12 46 C2 44 2 30 10 26" stroke={RIM} strokeWidth="9" fill="none" strokeLinecap="round" />
    <path d="M12 46 C2 44 2 30 10 26" stroke={SOOT} strokeWidth="5.5" fill="none" strokeLinecap="round" />
    <path d="M12 54 C10 40 16 30 30 30 C42 30 46 42 44 54 Z" fill={SOOT} stroke={RIM} strokeWidth="2" strokeLinejoin="round" />
    <path
      d="M26 10 L36 16 H46 L56 10 L55 26 C55 34 48 38 41 38 C34 38 27 34 27 26 Z"
      fill={SOOT}
      stroke={RIM}
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <circle cx="36" cy="24" r="4" fill={CANDLE} />
    <circle cx="48" cy="24" r="4" fill={CANDLE} />
    <ellipse cx="37" cy="24" rx="1.4" ry="3.4" fill={SOOT} />
    <ellipse cx="49" cy="24" rx="1.4" ry="3.4" fill={SOOT} />
  </g>
);
const witch = (
  <>
    <path d="M182 22 C170 24 158 34 150 44 C160 42 172 42 184 40 Z" fill={PLUM} />
    <path d="M178 42 C168 32 174 18 186 16 C198 16 206 26 208 38 L204 40 Z" fill={PURPLE} />
    <path d="M186 40 L222 36 L221 41 L188 46 Z" fill={GHOST} />
    <path
      d="M192 39.4 L197 38.8 L197.4 44 L192.4 44.6 Z M202 38.2 L207 37.6 L207.4 42.6 L202.4 43.2 Z M212 37 L217 36.4 L217.2 41 L212.4 41.8 Z"
      fill={PUMPKIN}
    />
    <path d="M220 34 L232 31 C235 31 235 36 232 37 L221 41 Z" fill={SOOT} stroke={RIM} strokeWidth="1" />
    <path d="M190 26 Q204 28 216 34" stroke={PURPLE} strokeWidth="6" fill="none" strokeLinecap="round" />
    <circle cx="217" cy="35" r="3.2" fill={WITCH_SKIN} />
    <path d="M186 2 C174 4 162 12 156 26 C160 22 164 22 167 25 C170 20 174 20 177 23 C180 19 184 19 188 20 Z" fill={PUMPKIN} />
    <circle cx="190" cy="12" r="10.5" fill={WITCH_SKIN} />
    <circle cx="186.4" cy="11.6" r="3.2" fill={GHOST} stroke={SOOT} strokeWidth="1.2" />
    <circle cx="194.8" cy="11.6" r="3.2" fill={GHOST} stroke={SOOT} strokeWidth="1.2" />
    <circle cx="187.2" cy="11.8" r="1.3" fill={SOOT} />
    <circle cx="195.6" cy="11.8" r="1.3" fill={SOOT} />
    <path d="M200 12 L205 15 L199.6 16 Z" fill="#8fc45a" />
    <path d="M186 17 Q191 21 196 16.5" stroke={SOOT} strokeWidth="1.4" fill="none" strokeLinecap="round" />
    <ellipse cx="183" cy="16.5" rx="2.2" ry="1.4" fill={BLUSH} />
    <path d="M179 4 C180 -3 176 -7 165 -9 C177 -10 192 -7 201 3 Z" fill={PLUM} stroke={RIM} strokeWidth="1" strokeLinejoin="round" />
    <path d="M180 1.6 Q190 3 200.4 0.6 L201 4 Q190 6.6 179.4 4.4 Z" fill={PUMPKIN} />
    <ellipse cx="190.5" cy="5" rx="20" ry="2.6" fill={SOOT} stroke={RIM} strokeWidth="1" transform="rotate(-5 190.5 5)" />
  </>
);
export const BROOM_BOX = "0 0 256 72";
export const witchOnABroom = (
  <>
    {ghostOnARope}
    <g transform="translate(0 10)">
      {broom}
      {catOnTheBroom}
      {witch}
      {pail(232, 29, 0.34)}
    </g>
    <g transform="translate(232 6) scale(0.34)">{bat}</g>
  </>
);
