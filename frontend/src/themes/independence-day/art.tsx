// A summer evening in a small town: the parade has passed, the grill is on, and the fireworks have begun. Stars and
// bunting in place of a flag. A dark shape has a pale rim, because the card can be light or dark.

const NAVY = "#16264f";
const BLUE = "#2f5fb3";
const SKY = "#8db8ee";
const RED = "#d1293a";
const RED_DEEP = "#9d1a2a";
const CREAM = "#fff7e8";
const GOLD = "#ffc94a";
const AMBER = "#f28c28";
const RIM = "#c9d6f2";
const INK = "#1b2340";
const BROWN = "#4f3320";
const BROWN_LIGHT = "#7a5233";
const FEATHER = "#b89a7c";
const MIST = "#cfc8bc";
const BLUSH = "#f4a6a6";
const GREEN = "#3f9a4f";
const GREEN_DEEP = "#256b36";
const BUN = "#e3a95c";
const BRONZE = "#b98a3e";
const BRONZE_DEEP = "#7d5a23";

// The Scene draws its corner in every look and for every person, and hides the rest from one who asked for less
// motion. So the theme's small motions are named once, in the corner's drawing, and only for those who did not ask.
// Each is slow, and fades or turns: no flash.
const motion = (
  <style>{`
@media (prefers-reduced-motion: no-preference) {
  .july-bloom { transform-origin: 32px 32px; animation: july-bloom 7s ease-out infinite; }
  .july-glint { transform-origin: 32px 32px; animation: july-glint 3.4s ease-in-out infinite; }
  .july-fuse { transform-origin: 41px 11px; animation: july-glint 1.8s ease-in-out infinite; }
  .july-wing { transform-origin: 186px 40px; animation: july-flap 1.1s ease-in-out infinite; }
  .july-far-wing { animation-delay: -0.12s; }
  @keyframes july-bloom {
    0% { transform: scale(0.25); opacity: 0; }
    30% { opacity: 1; }
    70% { transform: scale(1); opacity: 0.9; }
    100% { transform: scale(1.06); opacity: 0; }
  }
  @keyframes july-glint {
    50% { transform: scale(0.72) rotate(24deg); opacity: 0.7; }
  }
  @keyframes july-flap {
    50% { transform: rotate(26deg); }
  }
}`}</style>
);

const STAR_POINTS = "32,5 39.6,23.5 59,25 44.2,37.6 48.8,57 32,46.5 15.2,57 19.8,37.6 5,25 24.4,23.5";
const star = (fill: string, rim: string) => (
  <polygon points={STAR_POINTS} fill={fill} stroke={rim} strokeWidth="2.4" strokeLinejoin="round" />
);
const redStar = star(RED, CREAM);
const whiteStar = star(CREAM, SKY);
const blueStar = star(BLUE, RIM);
export const goldStar = (
  <>
    {star(GOLD, AMBER)}
    <circle cx="25.6" cy="30" r="2.6" fill={INK} />
    <circle cx="38.4" cy="30" r="2.6" fill={INK} />
    <path d="M26 37 Q32 43 38 37" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
    <ellipse cx="20.5" cy="36" rx="2.6" ry="1.7" fill={BLUSH} />
    <ellipse cx="43.5" cy="36" rx="2.6" ry="1.7" fill={BLUSH} />
  </>
);

// A spark that turns slowly as it falls.
const spark = (fill: string) => (
  <g className="july-glint">
    <path d="M32 3 Q34.5 29.5 61 32 Q34.5 34.5 32 61 Q29.5 34.5 3 32 Q29.5 29.5 32 3 Z" fill={fill} />
    <circle cx="32" cy="32" r="4.5" fill={CREAM} />
  </g>
);

// A firework: rings of rays that open from the middle. `late` starts it at another moment of its bloom.
const turns = (count: number, first = 0) => Array.from({ length: count }, (_, nth) => first + (nth * 360) / count);
const ring = (count: number, from: number, to: number, colour: string, width: number, first = 0) =>
  turns(count, first).map((turn) => (
    <g key={turn} transform={`rotate(${turn} 32 32)`}>
      <path d={`M32 ${32 - from} V${32 - to}`} stroke={colour} strokeWidth={width} strokeLinecap="round" />
      <circle cx="32" cy={32 - to - width} r={width * 0.75} fill={colour} />
    </g>
  ));
const firework = (outer: string, inner: string, heart: string, late: number) => (
  <g className="july-bloom" style={{ animationDelay: `-${late}s` }}>
    {ring(14, 13, 25, outer, 1.8)}
    {ring(7, 5, 13, inner, 1.6, 12)}
    <circle cx="32" cy="32" r="3" fill={heart} />
  </g>
);
export const redBurst = firework(RED, GOLD, CREAM, 0);
export const blueBurst = firework(SKY, CREAM, GOLD, 3);
export const goldBurst = firework(GOLD, RED, CREAM, 5);

const SMALL = [redStar, spark(GOLD), blueStar, firework(GOLD, CREAM, RED, 1), whiteStar, spark(SKY), redStar, firework(SKY, RED, CREAM, 4)];
export const small = (nth: number) => SMALL[nth % SMALL.length];

export const rocket = (
  <g transform="rotate(24 32 32)">
    <path d="M36 44 L38 62" stroke={BRONZE} strokeWidth="2.6" strokeLinecap="round" />
    <path d="M24 42 L18 52 L28 48 Z M40 42 L46 52 L36 48 Z" fill={BLUE} stroke={RIM} strokeWidth="1" strokeLinejoin="round" />
    <path d="M32 3 C38 9 41 16 41 22 V44 H23 V22 C23 16 26 9 32 3 Z" fill={RED} stroke={CREAM} strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M23 26 H41 V34 H23 Z" fill={CREAM} />
    <polygon points="32,26.6 33.4,29.2 36.2,29.6 34.1,31.4 34.7,33.6 32,32.4 29.3,33.6 29.9,31.4 27.8,29.6 30.6,29.2" fill={BLUE} />
    <path d="M26 46 Q32 58 38 46 Z" fill={AMBER} />
    <path d="M29 46 Q32 52 35 46 Z" fill={GOLD} />
  </g>
);

export const sparkler = (
  <g transform="rotate(-20 32 32)">
    <path d="M32 26 V62" stroke={MIST} strokeWidth="2.6" strokeLinecap="round" />
    <path d="M32 26 V44" stroke={BRONZE_DEEP} strokeWidth="3.4" strokeLinecap="round" />
    <path d="M32 2 V34 M16 18 H48 M21 7 L43 29 M43 7 L21 29" stroke={GOLD} strokeWidth="1.8" strokeLinecap="round" />
    <path d="M25 4 L39 32 M39 4 L25 32 M18 11 L46 25 M46 11 L18 25" stroke={AMBER} strokeWidth="1.1" strokeLinecap="round" />
    <circle cx="32" cy="18" r="5" fill={CREAM} />
    <circle cx="14" cy="24" r="1.5" fill={GOLD} />
    <circle cx="50" cy="12" r="1.5" fill={GOLD} />
    <circle cx="46" cy="33" r="1.2" fill={AMBER} />
  </g>
);

export const watermelon = (
  <g transform="rotate(-14 32 32)">
    <path d="M4 22 H60 C60 40 48 54 32 54 C16 54 4 40 4 22 Z" fill={GREEN} />
    <path d="M8 22 H56 C56 37 46 49 32 49 C18 49 8 37 8 22 Z" fill={CREAM} />
    <path d="M11 22 H53 C53 35 44 46 32 46 C20 46 11 35 11 22 Z" fill={RED} />
    <path
      d="M20 29 l1.6 4 l-3.2 0 Z M32 28 l1.6 4 l-3.2 0 Z M44 29 l1.6 4 l-3.2 0 Z M26 37 l1.6 4 l-3.2 0 Z M38 37 l1.6 4 l-3.2 0 Z"
      fill={INK}
    />
  </g>
);

export const icePop = (
  <g transform="rotate(16 32 32)">
    <rect x="28.5" y="44" width="7" height="18" rx="3.5" fill={BUN} />
    <path d="M20 16 C20 8 26 3 32 3 C38 3 44 8 44 16 V20 H20 Z" fill={RED} />
    <path d="M20 20 H44 V33 H20 Z" fill={CREAM} />
    <path d="M20 33 H44 V44 C44 47 42 48 40 48 H24 C22 48 20 47 20 44 Z" fill={BLUE} />
    <path d="M25 10 V40" stroke={CREAM} strokeOpacity="0.55" strokeWidth="2.6" strokeLinecap="round" />
  </g>
);

export const hotDog = (
  <g transform="rotate(-10 32 32)">
    <path d="M8 30 C4 44 14 52 32 52 C50 52 60 44 56 30 Z" fill={BUN} />
    <rect x="3" y="21" width="58" height="15" rx="7.5" fill="#c4553a" />
    <path
      d="M7 25 q6 -3 6 0 M6 26 Q10 32 15 26 Q20 32 25 26 Q30 32 35 26 Q40 32 45 26 Q50 32 55 26"
      stroke={GOLD}
      strokeWidth="2.4"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M8 30 C10 18 20 15 32 15 C44 15 54 18 56 30 C50 24 14 24 8 30 Z" fill="#f0bd76" />
    <circle cx="25" cy="41" r="2.2" fill={INK} />
    <circle cx="39" cy="41" r="2.2" fill={INK} />
    <path d="M28 44 Q32 47.5 36 44" stroke={INK} strokeWidth="1.6" fill="none" strokeLinecap="round" />
  </g>
);

export const libertyBell = (
  <g transform="rotate(-8 32 32)">
    <path d="M26 9 Q32 1 38 9" stroke={BRONZE_DEEP} strokeWidth="4" fill="none" />
    <path
      d="M32 8 C23 8 19 14 19 24 C19 36 16 42 9 50 H55 C48 42 45 36 45 24 C45 14 41 8 32 8 Z"
      fill={BRONZE}
      stroke="#e7c98a"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M20 19 H44 M18.5 35 H45.5" stroke={BRONZE_DEEP} strokeWidth="1.6" />
    <path d="M36 50 L33 45 L36.5 41 L33 36 L35 31 L33.5 27" stroke={INK} strokeWidth="1.4" fill="none" strokeLinejoin="round" />
    <rect x="8" y="49" width="48" height="5" rx="2.5" fill={BRONZE_DEEP} />
    <circle cx="27" cy="57" r="4.2" fill={BRONZE_DEEP} />
  </g>
);

export const lemonade = (
  <>
    <path d="M42 4 L36 18" stroke={RED} strokeWidth="3" strokeLinecap="round" />
    <path d="M16 16 H48 L44 60 H20 Z" fill="#fff0a8" stroke={RIM} strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M17.6 24 H46.4 L44 56 H20 Z" fill={GOLD} />
    <rect x="23" y="29" width="8" height="8" rx="1.6" fill={CREAM} opacity="0.8" transform="rotate(12 27 33)" />
    <rect x="33" y="39" width="7" height="7" rx="1.6" fill={CREAM} opacity="0.8" transform="rotate(-10 36 42)" />
    <circle cx="48" cy="17" r="9" fill="#f7dc4a" stroke={CREAM} strokeWidth="2" />
    <path d="M48 9 V25 M40 17 H56 M42.4 11.4 L53.6 22.6 M53.6 11.4 L42.4 22.6" stroke={CREAM} strokeWidth="1.1" />
  </>
);

export const corn = (
  <g transform="rotate(32 32 32)">
    <path
      d="M32 3 C42 3 45 16 45 30 C45 42 40 50 32 50 C24 50 19 42 19 30 C19 16 22 3 32 3 Z"
      fill={GOLD}
      stroke={AMBER}
      strokeWidth="1.2"
    />
    <path d="M19.5 18 H44.5 M19 26 H45 M19 34 H45 M21 42 H43 M26 6 V49 M32 3 V50 M38 6 V49" stroke={AMBER} strokeWidth="1.1" />
    <path d="M32 62 C20 58 12 44 15 26 C22 34 28 46 32 62 Z" fill={GREEN} />
    <path d="M32 62 C44 58 52 44 49 26 C42 34 36 46 32 62 Z" fill={GREEN_DEEP} />
  </g>
);

export const tricorn = (
  <g transform="rotate(-8 32 32)">
    <path
      d="M3 34 C14 40 22 22 32 18 C42 22 50 40 61 34 C58 46 46 52 32 52 C18 52 6 46 3 34 Z"
      fill={NAVY}
      stroke={RIM}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path d="M8 38 C18 44 24 28 32 24 C40 28 46 44 56 38" stroke={GOLD} strokeWidth="2" fill="none" />
    <circle cx="32" cy="38" r="5" fill={CREAM} />
    <circle cx="32" cy="38" r="2.4" fill={RED} />
  </g>
);

export const rosette = (
  <>
    <path d="M24 38 L16 62 L25 56 L31 62 L33 40 Z" fill={BLUE} />
    <path d="M40 38 L48 62 L39 56 L33 62 L31 40 Z" fill={RED} />
    {turns(12).map((turn, nth) => (
      <circle
        key={turn}
        cx="32"
        cy="9"
        r="6.4"
        fill={nth % 2 ? CREAM : RED}
        stroke={MIST}
        strokeWidth="0.8"
        transform={`rotate(${turn} 32 26)`}
      />
    ))}
    <circle cx="32" cy="26" r="13" fill={NAVY} stroke={CREAM} strokeWidth="1.6" />
    <g transform="translate(19.2 13.2) scale(0.4)">
      <polygon points={STAR_POINTS} fill={GOLD} />
    </g>
  </>
);

export const starPie = (
  <>
    <ellipse cx="32" cy="42" rx="28" ry="14" fill={BRONZE} />
    <ellipse cx="32" cy="36" rx="28" ry="14" fill={BUN} stroke={BRONZE_DEEP} strokeWidth="1.2" />
    <ellipse cx="32" cy="35" rx="22.5" ry="10" fill={RED_DEEP} />
    {[
      [15, 24, RED],
      [27, 22, BLUE],
      [39, 23, RED],
      [21, 31, CREAM],
      [34, 31, BUN],
    ].map(([x, y, colour]) => (
      <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(0.2 0.15)`}>
        <polygon points={STAR_POINTS} fill={colour as string} />
      </g>
    ))}
  </>
);

export const snareDrum = (
  <>
    <path d="M38 22 L60 3 M26 22 L4 3" stroke={BRONZE} strokeWidth="3" strokeLinecap="round" />
    <circle cx="60" cy="3" r="2.6" fill={BRONZE} />
    <circle cx="4" cy="3" r="2.6" fill={BRONZE} />
    <path d="M8 26 V50 C8 56 56 56 56 50 V26 Z" fill={RED} stroke={CREAM} strokeWidth="1.4" />
    <path d="M8 28 L20 50 L32 28 L44 50 L56 28" stroke={CREAM} strokeWidth="1.8" fill="none" strokeLinejoin="round" />
    <ellipse cx="32" cy="26" rx="24" ry="8" fill={CREAM} stroke={NAVY} strokeWidth="2" />
    <path d="M8 49 C8 56 56 56 56 49" stroke={NAVY} strokeWidth="3" fill="none" />
  </>
);

export const fireflyJar = (
  <>
    <rect x="18" y="3" width="28" height="8" rx="2" fill={BRONZE} stroke={BRONZE_DEEP} strokeWidth="1" />
    <path d="M26 3 V11 M32 3 V11 M38 3 V11" stroke={BRONZE_DEEP} strokeWidth="1" />
    <path
      d="M16 15 C14 12 18 11 20 11 H44 C46 11 50 12 48 15 C52 19 53 24 53 30 V52 C53 58 49 61 44 61 H20 C15 61 11 58 11 52 V30 C11 24 12 19 16 15 Z"
      fill={SKY}
      fillOpacity="0.35"
      stroke={RIM}
      strokeWidth="1.6"
    />
    {[
      [24, 26, 0],
      [42, 34, 1.1],
      [28, 48, 2.2],
    ].map(([x, y, late]) => (
      <g key={x} transform={`translate(${x - 32} ${y - 32})`}>
        <g className="july-glint" style={{ animationDelay: `-${late}s` }}>
          <circle cx="32" cy="32" r="6" fill={GOLD} opacity="0.45" />
          <circle cx="32" cy="32" r="2.6" fill={CREAM} />
        </g>
      </g>
    ))}
    <path d="M17 24 Q15 38 17 52" stroke={CREAM} strokeOpacity="0.7" strokeWidth="2.4" fill="none" strokeLinecap="round" />
  </>
);

// The one in the corner, whose fuse is lit.
export const firecracker = (
  <>
    {motion}
    <path d="M32 18 C33 12 37 10 41 11" stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    <g className="july-fuse">
      <path d="M41 1 L43 9 L51 11 L43 13 L41 21 L39 13 L31 11 L39 9 Z" fill={GOLD} stroke={AMBER} strokeWidth="1" strokeLinejoin="round" />
      <circle cx="41" cy="11" r="2.2" fill={CREAM} />
    </g>
    <rect x="17" y="17" width="30" height="44" rx="6" fill={RED} stroke={CREAM} strokeWidth="1.8" />
    <path d="M17.9 23 H46.1 M17.9 55 H46.1" stroke={CREAM} strokeWidth="2.6" />
    <path d="M24 17.6 V22 M32 17.6 V22 M40 17.6 V22 M24 56 V60.4 M32 56 V60.4 M40 56 V60.4" stroke={BLUE} strokeWidth="2.2" />
    <circle cx="26" cy="34" r="3.4" fill={CREAM} />
    <circle cx="38" cy="34" r="3.4" fill={CREAM} />
    <circle cx="26.8" cy="33.4" r="1.9" fill={INK} />
    <circle cx="38.8" cy="33.4" r="1.9" fill={INK} />
    <ellipse cx="22" cy="41" rx="2.8" ry="1.8" fill={BLUSH} />
    <ellipse cx="42" cy="41" rx="2.8" ry="1.8" fill={BLUSH} />
    <path d="M27 41 Q32 49 37 41 Z" fill={INK} />
    <path d="M29.6 44 Q32 47 34.4 44 Q32 45 29.6 44 Z" fill={BLUSH} />
  </>
);

const topHat = (
  <>
    <path
      d="M-12 1 H12 C12 -2 10.5 -3 8.5 -3 L9 -21 C9 -23 7 -24 0 -24 C-7 -24 -9 -23 -9 -21 L-8.5 -3 C-10.5 -3 -12 -2 -12 1 Z"
      fill={NAVY}
      stroke={RIM}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M-8.6 -5.4 H8.6 L8.8 -11 H-8.8 Z" fill={RED} />
    <path d="M-8.6 -8.2 H8.8" stroke={CREAM} strokeWidth="1" />
    <g transform="translate(-4.4 -22.6) scale(0.14)">
      <polygon points={STAR_POINTS} fill={GOLD} />
    </g>
  </>
);

// White feathers over a dark neck, a stern brow, a kind eye, and a beak too large for the face. Faces right.
const eagleHead = (
  <>
    <path
      d="M-16 5 C-18 -8 -8 -15 2 -15 C12 -15 17 -9 18 -3 C18 4 14 9 8 11 L6 16 L1 11 L-3 18 L-7 12 L-12 16 Z"
      fill={CREAM}
      stroke={MIST}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path
      d="M13 -6 C21 -8 30 -5 31 3 C31 8 28 11 26 11 C27 7 25 5 21 5 C17 5 14 4 12 2 Z"
      fill={GOLD}
      stroke={AMBER}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M13 1 Q20 3 28 2" stroke={AMBER} strokeWidth="1.2" fill="none" strokeLinecap="round" />
    <circle cx="5" cy="-5" r="4" fill={GOLD} stroke={INK} strokeWidth="1" />
    <circle cx="6" cy="-4.6" r="2" fill={INK} />
    <circle cx="6.8" cy="-5.6" r="0.7" fill={CREAM} />
    <path d="M-1 -8 Q6 -11 13 -5.6" stroke={INK} strokeWidth="2.2" fill="none" strokeLinecap="round" />
  </>
);

export const eagle = (
  <>
    <g transform="translate(29 39)">{eagleHead}</g>
    <g transform="translate(26 26) rotate(-6)">{topHat}</g>
  </>
);

const wing = (fill: string, edge: string) => (
  <>
    <path
      d="M196 36 C184 20 172 8 152 2 C150 6 151 9 153 12 C146 10 140 11 135 14 C138 17 141 19 145 20 C139 21 134 24 131 28 C136 30 141 30 146 30 C142 33 139 37 138 41 C150 44 174 50 190 48 C196 46 198 40 196 36 Z"
      fill={fill}
      stroke={edge}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path
      d="M186 40 C176 30 166 22 158 14 M184 42 C172 36 162 30 152 26 M182 44 C170 42 160 38 150 37"
      stroke={edge}
      strokeWidth="1.1"
      fill="none"
      strokeLinecap="round"
    />
  </>
);

const PENNANTS = [RED, CREAM, BLUE, RED, CREAM, BLUE, RED];
// The eagle carries the string in its talons. It sags, and each small flag hangs from where the string passes.
const bunting = (
  <>
    <path d="M6 8 Q90 62 188 66" stroke={MIST} strokeWidth="1.6" fill="none" />
    {PENNANTS.map((colour, nth) => {
      const along = (nth + 0.5) / PENNANTS.length;
      const x = (1 - along) ** 2 * 6 + 2 * (1 - along) * along * 90 + along ** 2 * 188;
      const y = (1 - along) ** 2 * 8 + 2 * (1 - along) * along * 62 + along ** 2 * 66;
      return (
        <path
          key={along}
          d={`M${x - 8} ${y - 1} L${x + 8} ${y + 1} L${x} ${y + 15} Z`}
          fill={colour}
          stroke={colour === CREAM ? MIST : CREAM}
          strokeWidth="0.8"
          strokeLinejoin="round"
        />
      );
    })}
  </>
);

export const EAGLE_BOX = "0 -18 262 100";
export const eagleWithBunting = (
  <>
    {bunting}
    <g className="july-wing july-far-wing">{wing(BROWN, FEATHER)}</g>
    <path d="M162 44 L128 36 C125 42 124 50 126 58 L162 56 Z" fill={CREAM} stroke={MIST} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M160 48 L130 44 M160 51 L128 51" stroke={MIST} strokeWidth="1" strokeLinecap="round" />
    <path d="M186 58 L186 66 M198 58 L198 66" stroke={GOLD} strokeWidth="3.4" strokeLinecap="round" />
    <path d="M182 68 Q186 62 190 68 M194 68 Q198 62 202 68" stroke={AMBER} strokeWidth="2" fill="none" strokeLinecap="round" />
    <path
      d="M154 48 C164 32 190 26 214 28 C222 40 212 58 188 61 C172 62 160 58 154 48 Z"
      fill={BROWN}
      stroke={FEATHER}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path
      d="M172 54 q5 3 9 0 M186 54 q5 3 9 0 M178 47 q5 3 9 0 M194 45 q5 3 9 0"
      stroke={BROWN_LIGHT}
      strokeWidth="1.4"
      fill="none"
      strokeLinecap="round"
    />
    <g className="july-wing">{wing(BROWN_LIGHT, FEATHER)}</g>
    <g transform="translate(222 24)">{eagleHead}</g>
    <g transform="translate(219 10) rotate(-6)">{topHat}</g>
  </>
);
