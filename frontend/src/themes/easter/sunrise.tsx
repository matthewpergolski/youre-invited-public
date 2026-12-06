import type { ReactNode } from "react";

// The sunrise look. It keeps to the signs an Easter service keeps: the empty tomb, the morning, the lily, the dove,
// and the lamb. It draws no person.
//
// The cross stands in the corner and on the link's picture, and nowhere else: the page makes a mascot dance and a
// falling thing tumble, and neither is right for it. In the email's moving picture only the morning light moves. A
// pale shape has a soft rim, because the card and the picture behind it can both be light.

const WHITE = "#fffdf7";
const RIM = "#98a1c4";
// At a mascot's small size, on the cream card, a soft rim is lost.
const MASCOT_LINE = "#5d6690";
const CREAM_SHADE = "#e7dcc6";
const GOLD = "#f2b632";
const GOLD_DEEP = "#c98a16";
const STEM = "#5c8a4b";
const LEAF = "#76a85f";
const OLIVE = "#6c8a3c";
const WOOD = "#6a4326";
const STONE = "#a79a8c";
const STONE_SHADE = "#8c7f72";
const STONE_LIGHT = "#c4b8aa";
const DAWN_OUTER = "#fde3a6";
const DAWN_MIDDLE = "#fbc65e";
const DAWN_INNER = "#fff0bd";
const GLOW = "#ffe9a3";
const HILL = "#7f9f6a";
const HILL_NEAR = "#5f8452";
const INK = "#3a3145";
const BLUSH = "#f3b6c3";
const HOOF = "#8a7a70";

// The page sways its corner and makes a mascot dance. These three stay at rest, and each brings the rule that says so.
const atRest = (art: ReactNode) => (
  <g className="sunrise-at-rest">
    <style>{`.pumpkin:has(.sunrise-at-rest), .mini-turkey:has(.sunrise-at-rest) svg { animation: none; }`}</style>
    {art}
  </g>
);

const SIX = [0, 60, 120, 180, 240, 300];

const LILY_PETAL = "M32 32 C25 24 25 11 32 3 C39 11 39 24 32 32 Z";
export const lilyBloom = (
  <>
    {SIX.map((turn) => (
      <g key={turn} transform={`rotate(${turn} 32 32)`}>
        <path d={LILY_PETAL} fill={WHITE} stroke={RIM} strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M32 26 V10" stroke={DAWN_MIDDLE} strokeWidth="1.2" strokeLinecap="round" />
      </g>
    ))}
    <circle cx="32" cy="32" r="4.4" fill={LEAF} />
    {SIX.map((turn) => (
      <g key={turn} transform={`rotate(${turn + 30} 32 32)`}>
        <path d="M32 32 V22" stroke={LEAF} strokeWidth="1" />
        <ellipse cx="32" cy="21" rx="1.5" ry="2.4" fill={GOLD_DEEP} />
      </g>
    ))}
  </>
);

// The Easter lily from the side, on its stem: an open trumpet and a bud still closed.
export const lily = (
  <>
    <path d="M32 40 C33 48 32 56 31 63" stroke={STEM} strokeWidth="3" fill="none" strokeLinecap="round" />
    <path d="M32 48 C42 50 52 46 57 39 C47 38 38 41 32 48 Z" fill={LEAF} />
    <path d="M31 56 C22 58 12 55 7 48 C16 46 26 49 31 56 Z" fill={LEAF} />
    <path d="M32 44 C38 36 44 33 49 30" stroke={STEM} strokeWidth="2" fill="none" strokeLinecap="round" />
    <path d="M47 31 C50 24 53 18 58 13 C60 20 58 28 52 33 Z" fill={WHITE} stroke={RIM} strokeWidth="1.2" strokeLinejoin="round" />
    <path
      d="M32 43 C28 34 20 28 9 19 C15 20 19 17 21 10 C25 15 28 14 32 4 C36 14 39 15 43 10 C45 17 49 20 55 19 C44 28 36 34 32 43 Z"
      fill={WHITE}
      stroke={RIM}
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    <path d="M32 40 C30 30 26 24 21 14 M32 40 V10 M32 40 C34 30 38 24 43 14" stroke={CREAM_SHADE} strokeWidth="1.3" fill="none" />
    <path d="M32 26 C30 20 28 16 26 12 M32 26 V11 M32 26 C34 20 36 16 38 12" stroke={LEAF} strokeWidth="1" fill="none" />
    <ellipse cx="26" cy="11" rx="1.6" ry="2.6" fill={GOLD_DEEP} />
    <ellipse cx="32" cy="9.5" rx="1.6" ry="2.6" fill={GOLD_DEEP} />
    <ellipse cx="38" cy="11" rx="1.6" ry="2.6" fill={GOLD_DEEP} />
  </>
);

export const whitePetal = (
  <path d="M32 60 C14 48 12 22 32 5 C52 22 50 48 32 60 Z" fill={WHITE} stroke={RIM} strokeWidth="1.8" strokeLinejoin="round" />
);

// A point of the morning's light.
export const glint = (
  <>
    <path
      d="M32 4 C34 22 42 30 60 32 C42 34 34 42 32 60 C30 42 22 34 4 32 C22 30 30 22 32 4 Z"
      fill={GOLD}
      stroke={GOLD_DEEP}
      strokeWidth="0.8"
    />
    <circle cx="32" cy="32" r="6" fill={DAWN_INNER} />
  </>
);

const olivePairs = [
  [18, 44],
  [28, 34],
  [38, 24],
];
export const oliveSprig = (
  <>
    <path d="M8 56 C20 46 34 30 54 10" stroke={WOOD} strokeWidth="2.2" fill="none" strokeLinecap="round" />
    {olivePairs.map(([x, y]) => (
      <g key={x}>
        <ellipse cx={x + 3} cy={y - 8} rx="4" ry="9.5" fill={OLIVE} transform={`rotate(10 ${x + 3} ${y - 8})`} />
        <ellipse cx={x + 9} cy={y + 2} rx="4" ry="9.5" fill={LEAF} transform={`rotate(80 ${x + 9} ${y + 2})`} />
      </g>
    ))}
    <ellipse cx="54" cy="10" rx="3.6" ry="8" fill={OLIVE} transform="rotate(45 54 10)" />
  </>
);

// A palm branch, for the Sunday before.
export const palm = (
  <>
    <path d="M12 60 C22 46 34 26 52 6" stroke={STEM} strokeWidth="2.6" fill="none" strokeLinecap="round" />
    {[0.2, 0.34, 0.48, 0.62, 0.76, 0.9].map((along) => {
      const [x, y] = [12 + along * 40, 60 - along * 54];
      const reach = 22 - along * 12;
      return (
        <g key={along}>
          <path
            d={`M${x} ${y} Q${x - reach * 0.7} ${y - reach * 0.6} ${x - reach} ${y + 2} Q${x - reach * 0.5} ${y + 2} ${x} ${y} Z`}
            fill={LEAF}
          />
          <path
            d={`M${x} ${y} Q${x + reach * 0.5} ${y - reach * 0.1} ${x + reach} ${y + 7} Q${x + reach * 0.4} ${y + 6} ${x} ${y} Z`}
            fill={STEM}
          />
        </g>
      );
    })}
  </>
);

// A dogwood flower: four notched petals, each with its small mark.
export const dogwood = (
  <>
    {[0, 90, 180, 270].map((turn) => (
      <g key={turn} transform={`rotate(${turn} 32 32)`}>
        <path
          d="M32 32 C20 26 18 12 26 5 C29 8 30 8 32 6 C34 8 35 8 38 5 C46 12 44 26 32 32 Z"
          fill={WHITE}
          stroke={RIM}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path d="M29 8 Q32 11 35 8" stroke={BLUSH} strokeWidth="2" fill="none" strokeLinecap="round" />
      </g>
    ))}
    <circle cx="32" cy="32" r="5.4" fill={OLIVE} />
    <circle cx="32" cy="32" r="2.4" fill={GOLD} />
  </>
);

const wingShape = (near: string, far: string) => (
  <>
    <path d="M32 31 C22 8 7 7 5 16 C3 26 18 34 32 34 Z" fill={near} stroke={far} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M32 31 C42 8 57 7 59 16 C61 26 46 34 32 34 Z" fill={near} stroke={far} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M32 34 C22 36 13 41 16 49 C19 55 28 49 32 38 Z" fill={near} stroke={far} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M32 34 C42 36 51 41 48 49 C45 55 36 49 32 38 Z" fill={near} stroke={far} strokeWidth="1.2" strokeLinejoin="round" />
  </>
);
export const paleButterfly = (
  <>
    {wingShape(DAWN_INNER, GOLD)}
    <ellipse cx="32" cy="34" rx="2.4" ry="12" fill={WOOD} />
    <path d="M31 23 C29 16 26 13 23 13 M33 23 C35 16 38 13 41 13" stroke={WOOD} strokeWidth="1.3" fill="none" strokeLinecap="round" />
  </>
);

// The email's picture widens the middle (`sunrise-dawn`) and the core (`sunrise-dawn-core`) of the morning sun.
const sunAt = (x: number, y: number) => (
  <>
    <circle cx={x} cy={y} r="21" fill={DAWN_OUTER} />
    <circle className="sunrise-dawn" cx={x} cy={y} r="15" fill={DAWN_MIDDLE} />
    <circle className="sunrise-dawn-core" cx={x} cy={y} r="9" fill={DAWN_INNER} />
  </>
);

// A lamb lying at rest, with its legs folded under it.
export const lamb = atRest(
  <>
    <path
      d="M12 44 C6 44 5 36 11 34 C9 27 17 23 21 27 C24 20 34 20 37 26 C43 23 50 28 47 34 C53 37 51 46 45 46 C43 52 34 53 31 49 C26 53 15 51 12 44 Z"
      fill={WHITE}
      stroke={MASCOT_LINE}
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    <path d="M14 49 H26 C28 49 28 53 26 53 H14 C12 53 12 49 14 49 Z M34 49 H46 C48 49 48 53 46 53 H34 C32 53 32 49 34 49 Z" fill={HOOF} />
    <ellipse cx="50" cy="27" rx="8.5" ry="10" fill={CREAM_SHADE} stroke={MASCOT_LINE} strokeWidth="2" />
    <path d="M42 22 C38 20 35 22 35 25 C38 27 41 26 43 25 Z" fill={HOOF} />
    <path d="M58 22 C61 20 63 22 63 24 C61 27 58 26 57 25 Z" fill={HOOF} />
    <path d="M43 20 C44 13 56 13 57 20 C54 18 46 18 43 20 Z" fill={WHITE} stroke={MASCOT_LINE} strokeWidth="1.8" />
    <path d="M46 26 Q47.6 24.6 49 26 M52 26 Q53.4 24.6 55 26" stroke={INK} strokeWidth="1.3" fill="none" strokeLinecap="round" />
    <path d="M49 31 H52 L50.5 32.6 Z" fill={INK} />
    <path
      d="M50.5 32.6 Q49 34.6 47.6 33.6 M50.5 32.6 Q52 34.6 53.4 33.6"
      stroke={INK}
      strokeWidth="0.9"
      fill="none"
      strokeLinecap="round"
    />
  </>,
);

const dovePath = {
  body: "M10 34 C16 30 26 24 40 24 C42 18 50 15 56 19 C59 21 60 24 60 26 L67 29 L59.5 31 C57 41 46 47 34 46 C26 45.5 18 42 10 34 Z",
  tail: "M22 35 C14 31 7 29 1 30 C3 33 3 35 2 38 C5 38 7 40 6 44 C12 45 19 44 26 42 Z",
  wing: "M42 30 C34 16 22 5 8 3 C9 11 11 13 15 14 C12 17 13 21 18 22 C16 26 18 30 24 31 C28 36 37 37 42 30 Z",
};

const flapping = (seconds: number, start: number) => (
  <animateTransform
    attributeName="transform"
    type="rotate"
    values="-14 40 30;34 40 30;-14 40 30"
    keyTimes="0;0.45;1"
    calcMode="spline"
    keySplines="0.4 0 0.6 1;0.4 0 0.6 1"
    dur={`${seconds}s`}
    begin={`${start}s`}
    repeatCount="indefinite"
  />
);

const doveBody = (wing: ReactNode, sprig: ReactNode = null, line = RIM, lineWidth = 1.4) => (
  <>
    <path d={dovePath.tail} fill={WHITE} stroke={line} strokeWidth={lineWidth} strokeLinejoin="round" />
    <path d={dovePath.body} fill={WHITE} stroke={line} strokeWidth={lineWidth} strokeLinejoin="round" />
    <circle cx="52" cy="23.5" r="1.8" fill={INK} />
    <path d="M59.5 25.4 L67 29 L59.5 31 Z" fill={GOLD} stroke={GOLD_DEEP} strokeWidth="0.6" strokeLinejoin="round" />
    {sprig}
    {wing}
  </>
);
const stillWing = <path d={dovePath.wing} fill={CREAM_SHADE} stroke={RIM} strokeWidth="1.4" strokeLinejoin="round" />;

// The beak reaches past the grid's edge when it flies, so the one that stands alone is a little smaller.
export const dove = atRest(
  <g transform="translate(1 8) scale(0.92)">
    {doveBody(
      <path d={dovePath.wing} fill={CREAM_SHADE} stroke={MASCOT_LINE} strokeWidth="2.4" strokeLinejoin="round" />,
      null,
      MASCOT_LINE,
      2.4,
    )}
  </g>,
);

const sprigInBeak = (
  <g>
    <path d="M64 29 C70 34 76 36 84 35" stroke={WOOD} strokeWidth="1.5" fill="none" strokeLinecap="round" />
    <ellipse cx="72" cy="29" rx="2.5" ry="6" fill={OLIVE} transform="rotate(35 72 29)" />
    <ellipse cx="73" cy="40" rx="2.5" ry="6" fill={LEAF} transform="rotate(-40 73 40)" />
    <ellipse cx="80" cy="31" rx="2.5" ry="5.5" fill={LEAF} transform="rotate(50 80 31)" />
    <ellipse cx="87" cy="35" rx="2.5" ry="5.5" fill={OLIVE} transform="rotate(85 87 35)" />
  </g>
);

const flying = (x: number, y: number, size: number, seconds: number, start: number, sprig: ReactNode = null) => (
  <g transform={`translate(${x} ${y}) scale(${size / 64})`}>
    {doveBody(
      <g>
        {flapping(seconds, start)}
        {stillWing}
      </g>,
      sprig,
    )}
  </g>
);

export const DOVES_BOX = "0 0 256 72";

// Three doves that fly in a line, the first with a sprig of olive. Their wings beat slowly and not together.
export const threeDoves = (
  <>
    {flying(2, 26, 40, 1.5, -0.5)}
    {flying(64, 6, 48, 1.4, -0.9)}
    {flying(138, 4, 84, 1.3, 0, sprigInBeak)}
  </>
);

// The corner. The sun rises behind the cross on the far hill. The stone has been rolled away, and morning fills the
// tomb. Its folded linen is all that is left inside, and lilies grow at the foot.
export const emptyTomb = atRest(
  <>
    {sunAt(23, 32)}
    <path d="M3 60 C5 44 14 36 26 38 C34 40 38 42 44 46 V60 Z" fill={HILL} />
    <rect x="21.3" y="12" width="3.4" height="27" rx="0.6" fill={WOOD} />
    <rect x="15.2" y="18.4" width="15.6" height="3.2" rx="0.6" fill={WOOD} />
    <path d="M26 60 C26 46 34 28 46 26 C56 25 63 33 63 44 V60 Z" fill={STONE} stroke={STONE_SHADE} strokeWidth="1" />
    <path
      d="M34 39 C37 33 41 30 46 29 M56 31 C59 34 60.5 38 60.5 42"
      stroke={STONE_LIGHT}
      strokeWidth="1.4"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M36 60 V48 C36 41 41 37 46 37 C51 37 56 41 56 48 V60 Z" fill={INK} opacity="0.9" />
    <path d="M38 60 V48.6 C38 43 42 39.4 46 39.4 C50 39.4 54 43 54 48.6 V60 Z" fill={GLOW} />
    <path d="M40 60 V50 C40 45.5 43 42.6 46 42.6 C49 42.6 52 45.5 52 50 V60 Z" fill={DAWN_INNER} />
    <rect x="42" y="54" width="9" height="3" rx="1" fill={WHITE} stroke={RIM} strokeWidth="0.6" />
    <circle cx="27.5" cy="50" r="10.5" fill={STONE_SHADE} stroke="#6e6358" strokeWidth="1" />
    <circle cx="27.5" cy="50" r="6.6" fill="none" stroke={STONE} strokeWidth="1.6" />
    <path d="M1 63 C1 57 8 56 16 57 C30 59 46 58 54 57 C60 56 63 58 63 63 Z" fill={HILL_NEAR} />
    <path d="M8 59 V50 M58 59 V52" stroke={STEM} strokeWidth="1.8" strokeLinecap="round" />
    <g transform="translate(8 48) scale(0.24) translate(-32 -32)">{lilyBloom}</g>
    <g transform="translate(58 50) scale(0.2) translate(-32 -32)">{lilyBloom}</g>
  </>,
);
