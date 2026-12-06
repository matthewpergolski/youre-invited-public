import type { ReactNode } from "react";

// The spring look: painted eggs, a bunny, its wagon, and the chicks. Only the crosser moves by itself, because the
// page hides the crosser from a person who asked for less motion and leaves the corner and the mascots on the page.

const FUR = "#d8b994";
const FUR_DARK = "#b98f68";
const FUR_LIGHT = "#fff4e6";
const PINK = "#f49ab4";
const INK = "#3b2a22";
const YOLK = "#ffd23f";
const YOLK_DARK = "#f0a818";
const BEAK = "#ef7d2c";
const SHELL = "#fff9ec";
const SHELL_RIM = "#cdbb9e";
const STEM = "#5f9e4f";
const LEAF = "#7cb95f";
const STRAW = "#d99a3f";
const STRAW_DARK = "#a86d24";
const CORAL = "#e8604f";
const CORAL_DARK = "#b94234";
const SKY = "#6aa9e6";
const LILAC = "#a98be0";
const ROSE = "#ec6f9e";
const BUTTER = "#ffd86b";
const MINT = "#7fd1ae";
const WHITE = "#ffffff";

type Trim = { y: number; colour: string; kind: "band" | "zigzag" | "wave" | "dots" };

// An egg is a width at each height: its outline and its trims read the one curve, so that a trim ends on the shell's
// edge at every height. `t` runs from -1 at the top to 1 at the foot.
const RADIUS = { x: 21, y: 27 };
const widthAt = (y: number) => {
  const t = Math.max(-1, Math.min(1, (y - 32) / RADIUS.y));
  return RADIUS.x * Math.sqrt(1 - t * t) * (1 + 0.16 * t);
};
const SIDE = Array.from({ length: 25 }, (_, nth) => 5 + (nth * 54) / 24);
const OUTLINE = `M${[
  ...SIDE.map((y) => `${(32 + widthAt(y)).toFixed(1)} ${y.toFixed(1)}`),
  ...SIDE.toReversed().map((y) => `${(32 - widthAt(y)).toFixed(1)} ${y.toFixed(1)}`),
].join("L")}Z`;

const fixed = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
// A line across the shell. It stays inside at the narrower edge of the height its line takes up.
const across = (y: number, count: number, lift: (nth: number) => number, reach: number) => {
  const half = Math.min(widthAt(y - reach), widthAt(y + reach)) - 1;
  return `M${Array.from({ length: count + 1 }, (_, nth) => fixed(32 - half + (2 * half * nth) / count, y + lift(nth))).join("L")}`;
};
const TRIMS: Record<Trim["kind"], (trim: Trim) => ReactNode> = {
  band: ({ y, colour }) => {
    const [top, foot] = [widthAt(y - 2.5), widthAt(y + 2.5)];
    return (
      <path
        d={`M${fixed(32 - top, y - 2.5)}L${fixed(32 + top, y - 2.5)}L${fixed(32 + foot, y + 2.5)}L${fixed(32 - foot, y + 2.5)}Z`}
        fill={colour}
      />
    );
  },
  zigzag: ({ y, colour }) => (
    <path d={across(y, 8, (nth) => (nth % 2 ? -3.5 : 3.5), 5)} stroke={colour} strokeWidth="2.8" fill="none" strokeLinejoin="round" />
  ),
  wave: ({ y, colour }) => (
    <path
      d={across(y, 16, (nth) => 3 * Math.sin((nth * Math.PI) / 2), 4.5)}
      stroke={colour}
      strokeWidth="2.6"
      fill="none"
      strokeLinejoin="round"
    />
  ),
  dots: ({ y, colour }) =>
    [-0.66, -0.22, 0.22, 0.66].map((at) => <circle key={at} cx={32 + at * widthAt(y)} cy={y} r="2.5" fill={colour} />),
};

const egg = (shell: string, trims: Trim[]) => (
  <>
    <path d={OUTLINE} fill={shell} stroke={INK} strokeOpacity="0.28" strokeWidth="1.2" />
    {trims.map((trim) => (
      <g key={`${trim.kind}-${trim.y}`}>{TRIMS[trim.kind](trim)}</g>
    ))}
    <ellipse cx="24" cy="20" rx="3.6" ry="6.4" fill={WHITE} opacity="0.5" transform="rotate(18 24 20)" />
  </>
);

export const eggs = {
  sky: egg(SKY, [
    { kind: "zigzag", y: 24, colour: WHITE },
    { kind: "band", y: 35, colour: BUTTER },
    { kind: "zigzag", y: 46, colour: WHITE },
  ]),
  rose: egg(ROSE, [
    { kind: "dots", y: 21, colour: WHITE },
    { kind: "wave", y: 32, colour: BUTTER },
    { kind: "dots", y: 43, colour: WHITE },
  ]),
  butter: egg(BUTTER, [
    { kind: "band", y: 20, colour: CORAL },
    { kind: "wave", y: 31, colour: SKY },
    { kind: "band", y: 42, colour: CORAL },
  ]),
  mint: egg(MINT, [
    { kind: "wave", y: 20, colour: WHITE },
    { kind: "dots", y: 32, colour: ROSE },
    { kind: "wave", y: 44, colour: WHITE },
  ]),
  lilac: egg(LILAC, [
    { kind: "band", y: 26, colour: WHITE },
    { kind: "zigzag", y: 37, colour: BUTTER },
    { kind: "dots", y: 48, colour: WHITE },
  ]),
};
const ALL_EGGS = Object.values(eggs);

const placed = (art: ReactNode, x: number, y: number, size: number, turn = 0) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${size / 64}) translate(-32 -32)`}>{art}</g>
);

const BLOSSOM_COLOURS = ["#f9b4cc", "#fff1f5", "#f28fb2", "#ffd9e4"];
const blossomPetal = (colour: string) => (
  <>
    <path
      d="M32 58 C14 50 8 28 20 10 C24 14 28 16 32 22 C36 16 40 14 44 10 C56 28 50 50 32 58 Z"
      fill={colour}
      stroke="#c9638a"
      strokeOpacity="0.45"
      strokeWidth="1.4"
    />
    <path d="M32 54 V32" stroke="#c9638a" strokeOpacity="0.5" strokeWidth="1.6" strokeLinecap="round" />
  </>
);

// What falls in great number: petals, each second one a small egg.
export const small = (nth: number) =>
  nth % 2 ? ALL_EGGS[Math.floor(nth / 2) % ALL_EGGS.length] : blossomPetal(BLOSSOM_COLOURS[(nth / 2) % BLOSSOM_COLOURS.length]);

export const tulip = (
  <>
    <path d="M32 34 V62" stroke={STEM} strokeWidth="3.4" strokeLinecap="round" />
    <path d="M32 60 C20 56 12 46 12 34 C22 38 30 46 32 60 Z" fill={LEAF} />
    <path d="M32 60 C44 56 52 46 52 36 C42 40 34 48 32 60 Z" fill={STEM} />
    <path d="M16 8 L24 18 L32 4 L40 18 L48 8 C52 22 46 38 32 38 C18 38 12 22 16 8 Z" fill={CORAL} />
    <path d="M32 4 L24 18 C24 28 26 34 32 38 C38 34 40 28 40 18 Z" fill="#f27f6b" />
  </>
);

const daffodilPetal = "M32 32 C24 26 24 12 32 4 C40 12 40 26 32 32 Z";
export const daffodil = (
  <>
    {[0, 60, 120, 180, 240, 300].map((turn) => (
      <path key={turn} d={daffodilPetal} fill={BUTTER} stroke={YOLK_DARK} strokeWidth="1" transform={`rotate(${turn} 32 32)`} />
    ))}
    <circle cx="32" cy="32" r="12" fill={BEAK} />
    <path d="M22 30 L25 34 L28 29 L32 34 L36 29 L39 34 L42 30" stroke={YOLK} strokeWidth="2" fill="none" strokeLinejoin="round" />
    <circle cx="32" cy="32" r="6" fill={YOLK_DARK} />
  </>
);

const wingPair = (top: string, bottom: string) => (
  <>
    <path d="M32 30 C22 8 8 6 5 16 C3 26 18 34 32 34 Z" fill={top} />
    <path d="M32 30 C42 8 56 6 59 16 C61 26 46 34 32 34 Z" fill={top} />
    <path d="M32 34 C20 34 10 40 13 49 C16 56 28 50 32 38 Z" fill={bottom} />
    <path d="M32 34 C44 34 54 40 51 49 C48 56 36 50 32 38 Z" fill={bottom} />
  </>
);
export const butterfly = (
  <>
    {wingPair(LILAC, ROSE)}
    <circle cx="15" cy="18" r="3.4" fill={WHITE} />
    <circle cx="49" cy="18" r="3.4" fill={WHITE} />
    <circle cx="20" cy="45" r="2.4" fill={BUTTER} />
    <circle cx="44" cy="45" r="2.4" fill={BUTTER} />
    <ellipse cx="32" cy="34" rx="2.8" ry="13" fill={INK} />
    <path d="M31 22 C29 15 25 12 22 12 M33 22 C35 15 39 12 42 12" stroke={INK} strokeWidth="1.5" fill="none" strokeLinecap="round" />
  </>
);

export const bee = (
  <>
    <ellipse cx="26" cy="18" rx="10" ry="14" fill="#dff3fb" stroke="#8cbdd2" strokeWidth="1.2" transform="rotate(-22 26 18)" />
    <ellipse cx="40" cy="18" rx="9" ry="13" fill="#dff3fb" stroke="#8cbdd2" strokeWidth="1.2" transform="rotate(20 40 18)" />
    <ellipse cx="32" cy="40" rx="22" ry="15" fill={YOLK} />
    <path d="M22 26.8 V53.2 H29 V25.4 Z M36 25.4 V54.6 H43 V27.8 Z" fill={INK} />
    <circle cx="48" cy="37" r="2.2" fill={INK} />
    <path d="M45 44 Q49 47 51 42" stroke={INK} strokeWidth="1.6" fill="none" strokeLinecap="round" />
  </>
);

export const carrot = (
  <>
    <path
      d="M32 18 C28 8 20 6 14 8 C18 14 24 18 32 20 C34 12 34 6 32 2 C38 6 40 12 36 20 C42 14 48 12 54 14 C50 20 42 22 34 22 Z"
      fill={STEM}
    />
    <path d="M20 22 C28 16 40 18 44 24 C46 32 38 50 32 62 C26 52 16 32 20 22 Z" fill="#f28a2e" />
    <path d="M23 30 H31 M36 36 H42 M26 41 H33 M32 50 H36" stroke="#c9641a" strokeWidth="2" strokeLinecap="round" />
  </>
);

const eye = (x: number, y: number, r = 2.5) => (
  <>
    <circle cx={x} cy={y} r={r} fill={INK} />
    <circle cx={x + r / 3} cy={y - r / 3} r={r / 3} fill={WHITE} />
  </>
);

const ears = (
  <>
    <path d="M24 26 C16 18 14 6 19 2 C25 0 29 12 29 24 Z" fill={FUR} stroke={FUR_DARK} strokeWidth="1.2" />
    <path d="M24 22 C20 16 19 9 21 6 C24 6 26 14 26 22 Z" fill={PINK} />
    <path d="M36 25 C38 15 44 5 50 7 C56 10 50 20 42 26 Z" fill={FUR} stroke={FUR_DARK} strokeWidth="1.2" />
    <path d="M40 22 C42 16 46 10 49 10 C50 14 46 19 42 23 Z" fill={PINK} />
  </>
);
const bunnyHead = (
  <>
    {ears}
    <ellipse cx="32" cy="33" rx="16" ry="13.5" fill={FUR} stroke={FUR_DARK} strokeWidth="1.2" />
    <ellipse cx="32" cy="38.5" rx="8" ry="6" fill={FUR_LIGHT} />
    {eye(25, 31)}
    {eye(39, 31)}
    <ellipse cx="20" cy="37" rx="3" ry="2" fill={PINK} opacity="0.7" />
    <ellipse cx="44" cy="37" rx="3" ry="2" fill={PINK} opacity="0.7" />
    <path d="M30 35.6 H34 L32 38 Z" fill={ROSE} />
    <path d="M32 38 V39.6 M32 39.6 Q29.6 42 28 40 M32 39.6 Q34.4 42 36 40" stroke={INK} strokeWidth="1" fill="none" strokeLinecap="round" />
  </>
);

// A bunny who stands and holds up an egg that it has just painted.
export const bunny = (
  <>
    <path d="M18 62 C14 48 20 42 32 42 C44 42 50 48 46 62 Z" fill={FUR} stroke={FUR_DARK} strokeWidth="1.2" />
    <ellipse cx="32" cy="54" rx="9" ry="8" fill={FUR_LIGHT} />
    <ellipse cx="21" cy="61" rx="7" ry="3" fill={FUR_LIGHT} stroke={FUR_DARK} strokeWidth="1" />
    <ellipse cx="43" cy="61" rx="7" ry="3" fill={FUR_LIGHT} stroke={FUR_DARK} strokeWidth="1" />
    {bunnyHead}
    {placed(eggs.sky, 32, 52, 15, -8)}
    <ellipse cx="24" cy="52" rx="3.6" ry="3" fill={FUR} stroke={FUR_DARK} strokeWidth="1" />
    <ellipse cx="40" cy="52" rx="3.6" ry="3" fill={FUR} stroke={FUR_DARK} strokeWidth="1" />
  </>
);

const JAGGED = "M12 40 L18 33 L24 40 L32 32 L40 40 L46 33 L52 40";
const lowerShell = (
  <>
    <path
      d={`${JAGGED} C54 52 44 60 32 60 C20 60 10 52 12 40 Z`}
      fill={SHELL}
      stroke={SHELL_RIM}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M18 47 Q22 45 25 48 M36 52 Q40 50 44 48" stroke={SHELL_RIM} strokeWidth="1.4" fill="none" strokeLinecap="round" />
  </>
);
const chickFace = (
  <>
    {eye(26, 24)}
    {eye(38, 24)}
    <path d="M28 28 H36 L32 34 Z" fill={BEAK} />
    <ellipse cx="20" cy="29" rx="3" ry="2" fill={PINK} opacity="0.8" />
    <ellipse cx="44" cy="29" rx="3" ry="2" fill={PINK} opacity="0.8" />
  </>
);
const fuzz = "M28 10 C28 6 30 4 32 2 C32 5 34 5 37 3 C36 6 36 8 36 10 Z";

// Just out, and still sitting in its shell.
export const chick = (
  <>
    <path d={fuzz} fill={YOLK_DARK} />
    <circle cx="32" cy="26" r="18" fill={YOLK} stroke={YOLK_DARK} strokeWidth="1.2" />
    <path d="M14 30 C8 30 6 36 9 40 C14 40 17 36 17 32 Z M50 30 C56 30 58 36 55 40 C50 40 47 36 47 32 Z" fill={YOLK_DARK} />
    {chickFace}
    {lowerShell}
  </>
);

export const basket = (
  <>
    <path d="M12 34 C12 6 52 6 52 34" stroke={STRAW_DARK} strokeWidth="4" fill="none" strokeLinecap="round" />
    {placed(eggs.rose, 19, 28, 24, -22)}
    {placed(eggs.mint, 45, 28, 24, 20)}
    {placed(eggs.butter, 38, 26, 24, 8)}
    {placed(chick, 26, 22, 25, -6)}
    <path
      d="M6 32 H58 L51 58 C50 61 48 62 46 62 H18 C16 62 14 61 13 58 Z"
      fill={STRAW}
      stroke={STRAW_DARK}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M8.6 40 H55.4 M10.8 48 H53.2 M13 56 H51 M18 33 L21 61 M28 33 L29 61 M36 33 L35 61 M46 33 L43 61"
      stroke={STRAW_DARK}
      strokeWidth="1.6"
      fill="none"
    />
    <rect x="4" y="29" width="56" height="6.5" rx="3.2" fill={STRAW} stroke={STRAW_DARK} strokeWidth="1.4" />
    <path d="M32 34 L22 42 L22 34 Z M32 34 L42 42 L42 34 Z" fill={ROSE} />
    <circle cx="32" cy="34" r="3.2" fill={CORAL} />
  </>
);

const turning = (x: number, y: number, seconds: number) => (
  <animateTransform
    attributeName="transform"
    type="rotate"
    from={`0 ${x} ${y}`}
    to={`360 ${x} ${y}`}
    dur={`${seconds}s`}
    repeatCount="indefinite"
  />
);
const swinging = (degrees: number, x: number, y: number, seconds: number, start = 0) => (
  <animateTransform
    attributeName="transform"
    type="rotate"
    values={`${-degrees} ${x} ${y};${degrees} ${x} ${y};${-degrees} ${x} ${y}`}
    dur={`${seconds}s`}
    begin={`${start}s`}
    repeatCount="indefinite"
  />
);

const wheel = (x: number) => (
  <g>
    <circle cx={x} cy="62" r="8" fill={INK} />
    <circle cx={x} cy="62" r="5.4" fill={BUTTER} />
    <g>
      <path d={`M${x - 5} 62 H${x + 5} M${x} 57 V67`} stroke={CORAL_DARK} strokeWidth="1.6" />
      {turning(x, 62, 0.7)}
    </g>
    <circle cx={x} cy="62" r="1.6" fill={CORAL_DARK} />
  </g>
);

// A chick on foot, the top of its shell still on its head like a hat. 34 by 40, for the end of the line.
const walkingChick = (
  <g>
    <animateTransform attributeName="transform" type="translate" values="0 0;0 -3;0 0" dur="0.42s" repeatCount="indefinite" />
    <path d="M12 38 V43 M20 38 V43" stroke={BEAK} strokeWidth="2" strokeLinecap="round" />
    <circle cx="16" cy="30" r="10.5" fill={YOLK} stroke={YOLK_DARK} strokeWidth="1" />
    {eye(20, 28, 1.7)}
    <path d="M25 28 L31 30.5 L25 32.5 Z" fill={BEAK} />
    <path d="M9 29 C5 30 5 35 9 36 C12 36 13 33 13 30 Z" fill={YOLK_DARK} />
    <g>
      {swinging(5, 16, 24, 0.84)}
      <path
        d="M5 24 C5 12 11 6 16 6 C21 6 27 12 27 24 L23 20 L19.5 25 L16 20 L12.5 25 L9 20 Z"
        fill={SHELL}
        stroke={SHELL_RIM}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </g>
  </g>
);

export const WAGON_BOX = "0 0 256 72";

// The bunny pulls a wagon of eggs. One chick rides on top, and one runs behind to catch up.
export const bunnyAndWagon = (
  <>
    <g transform="translate(0 28)">{walkingChick}</g>
    <path d="M144 48 C158 56 166 56 182 46" stroke={STRAW_DARK} strokeWidth="2.2" fill="none" strokeLinecap="round" />
    {placed(eggs.sky, 62, 32, 25, -20)}
    {placed(eggs.butter, 124, 34, 25, 18)}
    {placed(eggs.lilac, 78, 28, 26, 10)}
    {placed(eggs.mint, 108, 27, 26, -12)}
    {placed(eggs.rose, 93, 34, 26, 4)}
    <g>
      {swinging(4, 92, 22, 0.84)}
      {placed(chick, 92, 13, 25)}
    </g>
    <path d="M48 38 H142 L136 58 H54 Z" fill={CORAL} stroke={CORAL_DARK} strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M51 45 H139 M60 39 V57 M78 39 V57 M96 39 V57 M114 39 V57 M130 39 V57" stroke={CORAL_DARK} strokeWidth="1.2" />
    {wheel(70)}
    {wheel(120)}

    <g transform="translate(174 0)">
      <circle cx="9" cy="44" r="7" fill={FUR_LIGHT} stroke={FUR_DARK} strokeWidth="1" />
      <path d="M12 66 C8 62 8 56 14 52 L26 58 L24 66 Z" fill={FUR_DARK} />
      <g>
        {swinging(14, 44, 50, 0.5)}
        <path d="M42 50 L50 66" stroke={FUR_DARK} strokeWidth="6" strokeLinecap="round" />
        <ellipse cx="53" cy="67.5" rx="6.5" ry="2.6" fill={FUR_LIGHT} stroke={FUR_DARK} strokeWidth="1" />
      </g>
      <ellipse cx="29" cy="44" rx="22" ry="16" fill={FUR} stroke={FUR_DARK} strokeWidth="1.2" transform="rotate(-14 29 44)" />
      <ellipse cx="17" cy="51" rx="11.5" ry="11" fill={FUR} stroke={FUR_DARK} strokeWidth="1.2" />
      <ellipse cx="15" cy="66.5" rx="10" ry="3.2" fill={FUR_LIGHT} stroke={FUR_DARK} strokeWidth="1" />
      <ellipse cx="38" cy="50" rx="8" ry="7" fill={FUR_LIGHT} />
      <g>
        {swinging(9, 46, 18, 0.5)}
        <path d="M45 19 C38 12 34 3 37 0 C42 -2 48 8 50 18 Z" fill={FUR_DARK} />
        <path d="M49 18 C45 10 45 1 49 0 C54 0 56 10 55 18 Z" fill={FUR} stroke={FUR_DARK} strokeWidth="1.2" />
        <path d="M51 15 C49 10 49 5 50.5 3.5 C52.5 5 53 11 53 15 Z" fill={PINK} />
      </g>
      <ellipse cx="54" cy="28" rx="15" ry="12.5" fill={FUR} stroke={FUR_DARK} strokeWidth="1.2" />
      <ellipse cx="60" cy="33" rx="7.5" ry="5.5" fill={FUR_LIGHT} />
      {eye(57, 25, 2.5)}
      <ellipse cx="51" cy="32" rx="3" ry="2" fill={PINK} opacity="0.7" />
      <path d="M66 28.8 C68.5 28.8 69.5 30.4 68.5 31.6 C67 32.6 65 31 66 28.8 Z" fill={ROSE} />
      <path d="M68 32.5 Q65.5 36.5 61.5 35.2" stroke={INK} strokeWidth="1" fill="none" strokeLinecap="round" />
      <path d="M36 39 C42 43 48 43 53 40" stroke={CORAL} strokeWidth="3.4" fill="none" strokeLinecap="round" />
      <path d="M38 42 L33 50 L39 48 L42 51 Z" fill={CORAL} />
    </g>
  </>
);
