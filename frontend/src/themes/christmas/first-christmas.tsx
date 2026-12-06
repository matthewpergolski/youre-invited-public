import { BANNER, BANNER_WORDS, BLUSH, EDGE, FOLD, GOLD, GOLD_DEEP, GOWN, INK, SKIN } from "./angel";

// The first Christmas, around the herald angel, in her flat style and her colours, on a 64 by 64 grid: the stable she
// heralds, beside "Thank you" after a reply; the shepherd she flies over, in the corner; and what falls from her sky.
// Each face has `data-face`, and each of its two eyes `data-eye` with the same name, so that a test can find them.

const WOOD = "#8a5a2b";
const WOOD_DEEP = "#5e3a1a";
const WOOD_EDGE = "#3f2510";
const WOOD_LIGHT = "#b88448";
const LIT = "#f6dc96";
const GLOW = "#fff3c4";
const STRAW = "#e2b04f";
const STRAW_DEEP = "#b07f2a";
const MANTLE = "#3a6fc4";
const MANTLE_EDGE = "#22457e";
const HAIR_BROWN = "#6b4423";
const BEARD = "#7a5232";
const CLOTH = "#e9dcc0";
const ROBE = "#a8784a";
const CLOAK = "#6f8a4a";
const WOOL = "#fbf7ef";
const WOOL_EDGE = "#8a8478";
const MUZZLE = "#3d3530";
const HILL = "#3e6a3c";
const HILL_TOP = "#5d8a50";
const LIPS = "#b5605e";

const eyes = (face: string, [x1, y1]: [number, number], [x2, y2]: [number, number], r: number) => (
  <>
    <circle data-eye={face} cx={x1} cy={y1} r={r} fill={INK} />
    <circle data-eye={face} cx={x2} cy={y2} r={r} fill={INK} />
  </>
);

// The star of Bethlehem: five points, short rays all round, and one long ray down to the roof.
const bethlehem = (x: number, y: number, size: number) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path
      d="M0 -7.4 V-5.6 M5.4 -5 L4.2 -3.8 M-5.4 -5 L-4.2 -3.8 M7 1.4 L5.4 1 M-7 1.4 L-5.4 1"
      stroke={GOLD}
      strokeWidth="0.7"
      strokeLinecap="round"
    />
    <path d="M-0.5 3.4 L0 9.2 L0.5 3.4 Z" fill={GOLD} />
    <path
      d="M0 -4.6 L1.3 -1.5 L4.5 -1.4 L2 0.6 L2.8 3.8 L0 2 L-2.8 3.8 L-2 0.6 L-4.5 -1.4 L-1.3 -1.5 Z"
      fill={GOLD}
      stroke={GOLD_DEEP}
      strokeWidth="0.5"
      strokeLinejoin="round"
    />
    <circle r="0.9" fill="#fffbe6" />
  </g>
);

// The ribbon over the stable, with its two folded tails, and its words set to a width so that any phone's font fits.
const ribbon = (words: string) => (
  <>
    <path d="M9 4.6 L2.6 5.8 L5.2 9.2 L2.6 12.6 L9 11.6 Z" fill="#8e1820" stroke={GOLD_DEEP} strokeWidth="0.7" strokeLinejoin="round" />
    <path
      d="M55 4.6 L61.4 5.8 L58.8 9.2 L61.4 12.6 L55 11.6 Z"
      fill="#8e1820"
      stroke={GOLD_DEEP}
      strokeWidth="0.7"
      strokeLinejoin="round"
    />
    <path d="M7.6 3 Q32 0.4 56.4 3 L56.4 11 Q32 8.4 7.6 11 Z" fill={BANNER} stroke={GOLD_DEEP} strokeWidth="0.8" strokeLinejoin="round" />
    <text
      x="32"
      y="8.9"
      textAnchor="middle"
      fontFamily="system-ui, sans-serif"
      fontSize="7"
      fontWeight="800"
      fill={BANNER_WORDS}
      textLength="40"
      lengthAdjust="spacingAndGlyphs"
    >
      {words}
    </text>
  </>
);

// The stable: a thatched roof, two posts, a straw floor, and a back wall lit warm from the manger, solid so that the
// night does not show through.
const stable = (
  <>
    <path d="M9 34.6 L32 25.6 L55 34.6 V60 H9 Z" fill={LIT} />
    <circle cx="31" cy="47" r="11" fill={GLOW} opacity="0.7" />
    <path d="M20.4 30 V58 M43.6 30 V58" stroke="#e3bf72" strokeWidth="0.8" opacity="0.8" />
    <path
      d="M3 33.4 L32 21.6 L61 33.4 L59 36.4 L32 25.8 L5 36.4 Z"
      fill={WOOD}
      stroke={WOOD_EDGE}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path d="M4.6 33 L32 22 L59.4 33" stroke={WOOD_LIGHT} strokeWidth="0.9" strokeLinecap="round" fill="none" />
    <path
      d="M12 31 L13.4 33.6 M20 27.8 L21.2 30.6 M28 24.6 L29 27.4 M36 24.6 L35 27.4 M44 27.8 L42.8 30.6 M52 31 L50.6 33.6"
      stroke={WOOD_DEEP}
      strokeWidth="0.7"
      strokeLinecap="round"
    />
    <rect x="8" y="34" width="3.2" height="26.6" fill={WOOD} stroke={WOOD_EDGE} strokeWidth="0.8" />
    <rect x="52.8" y="34" width="3.2" height="26.6" fill={WOOD} stroke={WOOD_EDGE} strokeWidth="0.8" />
    <path d="M5.6 58.6 Q32 56.4 58.4 58.6 V62.4 H5.6 Z" fill={STRAW} stroke={STRAW_DEEP} strokeWidth="0.7" strokeLinejoin="round" />
    <path
      d="M10 60.4 L12.4 58.8 M17 60.8 L18.6 58.4 M46 60.8 L47.4 58.4 M53 60.4 L54.8 58.8"
      stroke={STRAW_DEEP}
      strokeWidth="0.6"
      strokeLinecap="round"
    />
  </>
);

// Mary, kneeling at the left in her blue mantle, her hands together, looking down at the baby.
const mary = (
  <>
    <path
      d="M19.8 32.2 C15 32.4 13.6 37 13.4 41 C12.8 47 11.4 53 10.8 58.6 H27.4 C26.8 53 25.6 48 24.8 44 C24.6 39 24 32.4 19.8 32.2 Z"
      fill={MANTLE}
      stroke={MANTLE_EDGE}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path d="M21 42 C22 47 22.8 52.6 23.4 58.6 H27.4 C26.8 53 25.6 48 24.8 44 Z" fill="#f1e6d6" stroke={MANTLE_EDGE} strokeWidth="0.6" />
    <path d="M15.4 44 C17 47 19.4 48.6 22.6 47.6" stroke={MANTLE_EDGE} strokeWidth="0.7" strokeLinecap="round" fill="none" />
    <ellipse cx="24.8" cy="42.6" rx="1.3" ry="1.9" fill={SKIN} stroke="#c99a7a" strokeWidth="0.5" transform="rotate(-18 24.8 42.6)" />
    <circle data-face="Mary" cx="20" cy="37.2" r="3.4" fill={SKIN} />
    <path d="M16.6 36.4 Q19.8 33.4 23.4 35.8 Q20.2 34.8 16.6 36.4 Z" fill={HAIR_BROWN} />
    <path d="M16.2 39.6 C15.8 35 18 33.6 20 33.6 C22 33.6 24 35 23.8 39" stroke={GOWN} strokeWidth="1" strokeLinecap="round" fill="none" />
    <circle cx="22.4" cy="39" r="0.9" fill={BLUSH} opacity="0.5" />
    <path d="M19.8 39.8 Q20.6 40.4 21.4 39.8" stroke={LIPS} strokeWidth="0.5" strokeLinecap="round" fill="none" />
    {eyes("Mary", [19, 37.7], [21.5, 37.5], 0.62)}
  </>
);

// Joseph, standing at the right with his staff: a head cloth, a brown beard, and a green cloak over his robe.
const joseph = (
  <>
    <path d="M50.6 30.6 V58.6" stroke={WOOD_DEEP} strokeWidth="1.4" strokeLinecap="round" />
    <path
      d="M40 42 C40 36 41 30.6 44.4 30.6 C47.8 30.6 48.8 36 48.8 42 Z"
      fill={CLOTH}
      stroke={WOOD_EDGE}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    <path
      d="M40.4 41.4 C42 40.2 46.8 40.2 48.4 41.4 C49.8 47 50.4 53 51 58.6 H38 C38.6 53 39.2 47 40.4 41.4 Z"
      fill={ROBE}
      stroke={WOOD_EDGE}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path
      d="M40.4 41.4 C42 40.6 44 40.6 45 41 C44 47 42.6 53 42.4 58.6 H38 C38.6 53 39.2 47 40.4 41.4 Z"
      fill={CLOAK}
      stroke={WOOD_EDGE}
      strokeWidth="0.7"
    />
    <circle cx="50.2" cy="44.4" r="1.4" fill={SKIN} stroke="#c99a7a" strokeWidth="0.5" />
    <circle data-face="Joseph" cx="44.4" cy="35.4" r="3.4" fill={SKIN} />
    <path
      d="M41.2 36.8 C41.4 41 43 42.4 44.4 42.4 C45.8 42.4 47.4 41 47.6 36.8 C46.4 38.4 45.4 38.8 44.4 38.8 C43.4 38.8 42.4 38.4 41.2 36.8 Z"
      fill={BEARD}
    />
    <path d="M43.7 39.8 Q44.4 40.2 45.1 39.8" stroke={WOOD_EDGE} strokeWidth="0.5" strokeLinecap="round" fill="none" />
    <path d="M40.8 33 Q44.4 31.4 48 33" stroke="#8a3a2a" strokeWidth="1.1" strokeLinecap="round" fill="none" />
    <path d="M42.4 34 L43.8 33.8 M45.2 33.8 L46.6 34" stroke={BEARD} strokeWidth="0.5" strokeLinecap="round" />
    {eyes("Joseph", [43.2, 35.4], [45.7, 35.4], 0.62)}
  </>
);

// The baby in the manger: swaddled in white on the straw, in a soft gold light, awake.
const baby = (
  <>
    <path
      d="M25 54 L28.6 58.8 M28.6 54 L25 58.8 M34.4 54 L38 58.8 M38 54 L34.4 58.8"
      stroke={WOOD_DEEP}
      strokeWidth="1.3"
      strokeLinecap="round"
    />
    <path d="M23 49.6 H40 L38 54.6 H25 Z" fill={WOOD} stroke={WOOD_EDGE} strokeWidth="0.9" strokeLinejoin="round" />
    <path d="M24.4 52 H38.6" stroke={WOOD_DEEP} strokeWidth="0.6" />
    <circle cx="29.6" cy="46.6" r="6.4" fill={GLOW} opacity="0.75" />
    <path
      d="M22.2 49.8 Q24 47.2 26 48.4 Q28 46.6 31.5 47.6 Q35 46.6 37 48.4 Q39 47.2 40.8 49.8 Z"
      fill={STRAW}
      stroke={STRAW_DEEP}
      strokeWidth="0.5"
    />
    <ellipse cx="33.6" cy="47.4" rx="5.4" ry="2.5" fill={GOWN} stroke={EDGE} strokeWidth="0.7" />
    <path
      d="M31 45.4 C32 47 32 48.4 31.2 49.6 M34.8 45 C35.8 46.6 35.8 48.4 35 49.8"
      stroke={FOLD}
      strokeWidth="0.7"
      strokeLinecap="round"
      fill="none"
    />
    <circle cx="28" cy="46.4" r="3.7" fill="none" stroke={GOLD} strokeWidth="0.6" />
    <circle data-face="the baby" cx="28" cy="46.6" r="2.7" fill={SKIN} stroke="#d6a684" strokeWidth="0.4" />
    <circle cx="26.4" cy="47.6" r="0.6" fill={BLUSH} opacity="0.55" />
    <circle cx="29.6" cy="47.6" r="0.6" fill={BLUSH} opacity="0.55" />
    <path d="M27.5 48.3 Q28 48.7 28.5 48.3" stroke={LIPS} strokeWidth="0.4" strokeLinecap="round" fill="none" />
    {eyes("the baby", [27.1, 46.3], [28.9, 46.3], 0.52)}
  </>
);

// A lamb, lying in the straw at Joseph's feet, its face to the room.
const lamb = (
  <>
    <ellipse cx="46.6" cy="57.4" rx="5.4" ry="3" fill={WOOL} stroke={WOOL_EDGE} strokeWidth="0.7" />
    <path
      d="M42.6 55.6 Q43.6 54 45 55 Q46.2 53.6 47.6 54.8 Q49 53.8 50.2 55.2"
      stroke={WOOL_EDGE}
      strokeWidth="0.5"
      fill="none"
      strokeLinecap="round"
    />
    <ellipse cx="39.4" cy="55.6" rx="1.1" ry="0.6" fill={MUZZLE} transform="rotate(-25 39.4 55.6)" />
    <ellipse cx="44" cy="55.6" rx="1.1" ry="0.6" fill={MUZZLE} transform="rotate(25 44 55.6)" />
    <ellipse data-face="the lamb" cx="41.7" cy="56.4" rx="2.4" ry="2.2" fill={WOOL} stroke={WOOL_EDGE} strokeWidth="0.6" />
    <ellipse cx="41.7" cy="57.6" rx="0.6" ry="0.4" fill={MUZZLE} />
    {eyes("the lamb", [40.85, 56], [42.55, 56], 0.55)}
  </>
);

// Beside "Thank you" after a reply: the stable, the star over it, and the words of the good news on a ribbon above.
const nativity = (words: string) => (
  <>
    {ribbon(words)}
    {bethlehem(32, 17, 1)}
    {stable}
    {joseph}
    {mary}
    {baby}
    {lamb}
  </>
);
export const goodNews = nativity("GOOD NEWS!");
export const joyToYou = nativity("JOY TO YOU");

// A four-pointed twinkle, as of a star.
const twinkle = (x: number, y: number, r: number) => (
  <path
    transform={`translate(${x} ${y}) scale(${r / 10})`}
    d="M0 -10 C0.9 -2 2 -0.9 10 0 C2 0.9 0.9 2 0 10 C-0.9 2 -2 0.9 -10 0 C-2 -0.9 -0.9 -2 0 -10 Z"
    fill={GOLD}
  />
);

// In the corner, in place of a second stable: a shepherd on his hill at night, with his crook and his lamb. He points
// up, his mouth open in wonder, at the angel who flies over him.
export const shepherd = (
  <>
    {twinkle(53, 9, 3)}
    {twinkle(60, 21, 2)}
    {twinkle(8, 6, 1.8)}
    <path d="M0 64 V60 Q14 55.4 32 57.4 Q50 59.2 64 56 V64 Z" fill={HILL} />
    <path d="M0 60 Q14 55.4 32 57.4 Q50 59.2 64 56" stroke={HILL_TOP} strokeWidth="1.2" fill="none" />
    <path d="M40.4 60 V14.4 C40.4 9 34.2 9 34.4 13.6" stroke={WOOD_DEEP} strokeWidth="2" strokeLinecap="round" fill="none" />
    <path
      d="M21.4 24 C21 15.4 24.4 13.6 28 13.6 C31.8 13.6 35 15.4 34.6 24 L36.4 32 H19.6 Z"
      fill={CLOTH}
      stroke={WOOD_EDGE}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path d="M22.2 27 L21.4 31 M34 27 L34.8 31" stroke="#b07a3a" strokeWidth="0.9" strokeLinecap="round" />
    <path
      d="M21.4 30.4 C24 29 32.4 29 35 30.4 C37 39 38.4 49 39.2 58.8 H17 C17.8 49 19.2 39 21.4 30.4 Z"
      fill={ROBE}
      stroke={WOOD_EDGE}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M19.6 42 Q28 44 37.2 42" stroke="#7a3a2a" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    <path d="M22.4 32.4 Q16.4 28.4 14.6 20.8" stroke={WOOD_EDGE} strokeWidth="4.4" strokeLinecap="round" fill="none" />
    <path d="M22.4 32.4 Q16.4 28.4 14.6 20.8" stroke={ROBE} strokeWidth="2.8" strokeLinecap="round" fill="none" />
    <circle cx="14.4" cy="19.6" r="1.9" fill={SKIN} stroke="#c99a7a" strokeWidth="0.6" />
    <path d="M34.4 32.4 Q37.6 35 39.6 36" stroke={WOOD_EDGE} strokeWidth="4.4" strokeLinecap="round" fill="none" />
    <path d="M34.4 32.4 Q37.6 35 39.6 36" stroke={ROBE} strokeWidth="2.8" strokeLinecap="round" fill="none" />
    <circle cx="40.2" cy="36" r="1.9" fill={SKIN} stroke="#c99a7a" strokeWidth="0.6" />
    <circle data-face="the shepherd" cx="28" cy="22.4" r="5.2" fill={SKIN} />
    <path d="M22.8 18.6 Q28 16.4 33.2 18.6" stroke="#8a3a2a" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    <path
      d="M24.4 20.2 Q25.6 19.4 26.8 20 M29 19.8 Q30.2 19.2 31.4 20"
      stroke={HAIR_BROWN}
      strokeWidth="0.6"
      strokeLinecap="round"
      fill="none"
    />
    <circle cx="24.6" cy="24.6" r="1.1" fill={BLUSH} opacity="0.45" />
    <circle cx="31.4" cy="24.6" r="1.1" fill={BLUSH} opacity="0.45" />
    <ellipse cx="28" cy="25.8" rx="0.8" ry="1.05" fill="#8a3a3a" />
    {eyes("the shepherd", [25.8, 22], [30, 21.8], 0.8)}
    <ellipse cx="47.6" cy="54.6" rx="7" ry="4.4" fill={WOOL} stroke={WOOL_EDGE} strokeWidth="0.9" />
    <path
      d="M42.6 52.4 Q44 50.4 45.8 51.6 Q47.4 49.8 49.2 51.4 Q50.8 50.2 52 52"
      stroke={WOOL_EDGE}
      strokeWidth="0.6"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M43.6 58.4 V61.8 M46.4 58.8 V62.2 M49.4 58.8 V62.2 M52 58.2 V61.6" stroke={MUZZLE} strokeWidth="1.4" strokeLinecap="round" />
    <ellipse cx="50.4" cy="48.6" rx="1.5" ry="0.8" fill={MUZZLE} transform="rotate(-25 50.4 48.6)" />
    <ellipse cx="56.6" cy="48.6" rx="1.5" ry="0.8" fill={MUZZLE} transform="rotate(25 56.6 48.6)" />
    <ellipse data-face="his lamb" cx="53.5" cy="50" rx="3.1" ry="2.8" fill={WOOL} stroke={WOOL_EDGE} strokeWidth="0.7" />
    <ellipse cx="53.5" cy="51.6" rx="0.8" ry="0.5" fill={MUZZLE} />
    {eyes("his lamb", [52.4, 49.6], [54.6, 49.6], 0.75)}
  </>
);

// What falls in the angel's look, from her sky: stars, feathers from her wings, doves with an olive sprig, and her
// golden notes. Drawn larger than in her, so that each one reads as it falls.
export const star = (
  <>
    <path
      d="M32 8 L38.2 24.4 L55.6 25 L41.8 35.8 L46.6 52.8 L32 43 L17.4 52.8 L22.2 35.8 L8.4 25 L25.8 24.4 Z"
      fill={GOLD}
      stroke={GOLD_DEEP}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  </>
);

export const sparkle = (
  <>
    {twinkle(32, 32, 26)}
    <circle cx="32" cy="32" r="3.4" fill="#fffbe6" />
  </>
);

export const feather = (
  <g transform="rotate(18 32 32)">
    <path d="M32 4 C45 14 46 36 34 57 C23 40 21 18 32 4 Z" fill={GOWN} stroke={EDGE} strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M33.4 60 C34.4 42 34.2 20 32 7" stroke={EDGE} strokeWidth="1.4" strokeLinecap="round" fill="none" />
    <path
      d="M33.6 18 L40.4 14.6 M34 28 L42.4 24 M34 38 L41.6 35 M33.4 24 L26.4 20 M33.6 34 L25.8 31 M33.4 44 L27.4 42"
      stroke={FOLD}
      strokeWidth="1.2"
      strokeLinecap="round"
    />
  </g>
);

export const dove = (
  <>
    <path d="M12 37 L3 31.4 L5 39 L2.6 45.6 L13.4 41.6 Z" fill={GOWN} stroke={EDGE} strokeWidth="1.4" strokeLinejoin="round" />
    <path
      d="M11 37.6 C19 35.6 27 40 35 40 C41 40 44 36 48 32 C50.4 29.2 54.4 28.4 57.4 30.4 L62 31.6 L57.6 33.4 C56 38.4 50 44.4 42 46.4 C32 49 20 47 11 37.6 Z"
      fill={GOWN}
      stroke={EDGE}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path
      d="M24 40.6 C21.6 28 26 15 37 6.6 C36.6 17 38.6 26 43 36.4 C36 40 30 41 24 40.6 Z"
      fill="#f3f6ff"
      stroke={EDGE}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M30 37 C29.6 29 31 21 34.4 14 M36.4 37.6 C35.4 31 35.6 25 36.6 19"
      stroke={FOLD}
      strokeWidth="1.3"
      strokeLinecap="round"
      fill="none"
    />
    <path d="M61 32.4 Q63.4 37 61.6 42.4" stroke="#4f7a3a" strokeWidth="1.2" strokeLinecap="round" fill="none" />
    <ellipse cx="59.8" cy="38" rx="2.4" ry="1.1" fill="#6f9a45" transform="rotate(-50 59.8 38)" />
    <ellipse cx="63" cy="40.4" rx="2.2" ry="1" fill="#6f9a45" transform="rotate(40 63 40.4)" />
  </>
);

export const notes = (
  <g fill={GOLD} stroke={GOLD_DEEP} strokeWidth="1.4" strokeLinejoin="round">
    <ellipse cx="18" cy="48" rx="8" ry="5.8" transform="rotate(-22 18 48)" />
    <ellipse cx="44" cy="42" rx="8" ry="5.8" transform="rotate(-22 44 42)" />
    <path d="M24.6 46 V14 L50.6 8 V40" fill="none" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M24.6 13 L50.6 7 V14.4 L24.6 20.4 Z" />
  </g>
);
