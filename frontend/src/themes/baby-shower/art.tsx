import type { ReactNode } from "react";
import { eyes, glint, heartPath } from "../../drawing";

// A stork in a delivery cap flies across with a bundle in its beak, and in the bundle a duckling in a bonnet peeks out
// and waves once in each pass. Rattles, bottles, booties, blocks, moons, and stars fall, and a sleepy lamb floats down
// on a cloud. In the corner, a crib mobile of a cloud, a moon, and a star swings, and now and then it plays a tune.
// Beside "Thank you", the duckling in its bonnet sits on a cloud and shakes its rattle.

const BUTTER = "#f8d34f";
const BUTTER_DEEP = "#a8800e";
const BUTTER_LIGHT = "#fff2bd";
const MINT = "#a3dfc3";
const MINT_DEEP = "#2b7f5e";
const MINT_LIGHT = "#ddf3e8";
const GREY = "#c9c2b8";
const GREY_DEEP = "#6b635a";
const GREY_LIGHT = "#efebe5";
const BISCUIT = "#e6cfae";
const BISCUIT_DEEP = "#8c6a44";
const BISCUIT_LIGHT = "#f6e8d3";
const BEAK = "#f39a3d";
const BEAK_DEEP = "#b05a17";
const CORAL = "#f28b82";
const CORAL_DEEP = "#b9524a";
const CHEEK = "#f6a59a";
const MILK = "#fff4d1";
const STORK = "#ffffff";
const STORK_EDGE = "#857e76";
const STORK_TIP = "#34302d";
const INK = "#2e2a27";
const WHITE = "#ffffff";

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, and each loop ends as it starts. A part
// turns about a point on itself, given in the drawing's own units. Every drawing here is drawn in those units, with no
// `transform` on a group that holds a part that turns, so a part in a turned group still turns about its own point.
// - The stork's wings beat about their shoulders, its legs trail and sway about its hips, and the bundle swings about
//   the knot in its beak. Once in each pass, while the bundle is on the screen of a phone or a computer, the duckling
//   pops up out of the bundle, waves its wing about its root, a heart rises, and it ducks down again. That move runs
//   with the pass (`.go`, the page's 9 s `strut` in styles.css), so its 9 s must stay the pass's.
// - The mobile swings about its hook, and each thing on it swings about the place where its string meets the bar, a
//   little behind the bar, as a thing on a string does. Its star twinkles about its top point, where its string holds
//   it. Once in each 8 s, two notes rise from it.
// - The duckling beside "Thank you" shakes its rattle about its shoulder and blinks. The link picture and the email
//   picture draw it with none of these moves (`duckling`), so the email's first frames hold still.
// - A falling star twinkles.
const moves = (
  <style>{`@media (prefers-reduced-motion: no-preference) {
.bb-flap { transform-box: view-box; transform-origin: 87px 28px; animation: bb-flap 0.9s ease-in-out infinite }
.bb-flap-far { animation-delay: -0.12s }
.bb-legs { transform-box: view-box; transform-origin: 64px 40px; animation: bb-legs 1.8s ease-in-out infinite }
.bb-swing { transform-box: view-box; transform-origin: 140px 22px; animation: bb-swing 1.8s ease-in-out infinite }
.bb-peek { transform-box: view-box }
.go .bb-peek { animation: bb-peek 9s ease-in-out both }
.bb-hi { transform-box: view-box; transform-origin: 143.8px 37.9px }
.go .bb-hi { animation: bb-hi 9s ease-in-out both }
.bb-love { transform-box: fill-box; transform-origin: 50% 50% }
.go .bb-love { animation: bb-love 9s ease-out both }
.bb-mobile { transform-box: view-box; transform-origin: 33px 9px; animation: bb-mobile 4s ease-in-out infinite }
.bb-hang { transform-box: view-box; animation: bb-hang 4s ease-in-out -0.5s infinite }
.bb-hang-left { transform-origin: 17px 16px }
.bb-hang-middle { transform-origin: 33px 14.4px; animation-delay: -0.7s }
.bb-hang-right { transform-origin: 49px 16px; animation-delay: -0.3s }
.bb-note { transform-box: fill-box; transform-origin: 50% 50%; animation: bb-note 8s ease-out infinite }
.bb-note-late { animation-delay: -0.5s }
.bb-shake { transform-box: view-box; transform-origin: 42.4px 35.6px; animation: bb-shake 3.2s ease-in-out infinite }
.bb-blink { transform-box: view-box; transform-origin: 30px 23.2px; animation: bb-blink 4.8s ease-in-out infinite }
.bb-twinkle { transform-box: fill-box; transform-origin: 50% 50%; animation: bb-twinkle 2.4s ease-in-out infinite }
.bb-twinkle-late { animation-delay: -1.2s }
.bb-twinkle-hung { transform-origin: 50% 0% }
}
@keyframes bb-flap { 0%, 100% { transform: none } 50% { transform: rotate(-36deg) } }
@keyframes bb-legs { 0%, 100% { transform: none } 50% { transform: rotate(4deg) } }
@keyframes bb-swing { 0%, 100% { transform: rotate(-6deg) } 50% { transform: rotate(6deg) } }
@keyframes bb-peek { 0%, 31%, 56%, 100% { transform: none } 35%, 52% { transform: translateY(-4.4px) } }
@keyframes bb-hi { 0%, 32%, 55%, 100% { transform: none } 36%, 44% { transform: rotate(-104deg) } 40%, 48% { transform: rotate(-72deg) } 52% { transform: rotate(-96deg) } }
@keyframes bb-love { 0%, 38%, 100% { transform: scale(0.4); opacity: 0 } 42% { transform: scale(1.1); opacity: 1 } 50% { transform: translateY(-6px); opacity: 1 } 54% { transform: translateY(-8px); opacity: 0 } }
@keyframes bb-mobile { 0%, 100% { transform: none } 25% { transform: rotate(4deg) } 75% { transform: rotate(-4deg) } }
@keyframes bb-hang { 0%, 100% { transform: none } 25% { transform: rotate(-5deg) } 75% { transform: rotate(5deg) } }
@keyframes bb-note { 0%, 58%, 100% { transform: none; opacity: 0 } 64% { transform: translateY(-1px) rotate(-6deg); opacity: 1 } 90% { transform: translateY(-4.6px) rotate(6deg); opacity: 0.9 } 96% { transform: translateY(-5px); opacity: 0 } }
@keyframes bb-shake { 0%, 40%, 100% { transform: none } 10% { transform: rotate(-14deg) } 20% { transform: rotate(4deg) } 30% { transform: rotate(-12deg) } }
@keyframes bb-blink { 0%, 90%, 96%, 100% { transform: none } 93% { transform: scaleY(0.1) } }
@keyframes bb-twinkle { 0%, 100% { transform: scale(0.8); opacity: 0.75 } 50% { transform: scale(1.12); opacity: 1 } }`}</style>
);

// ---- Shapes the look draws more than once ----

const n = (value: number) => +value.toFixed(2);

// A path drawn about (0, 0), moved to (x, y) and grown `s` times. Its commands are M, L, C, Q, and Z, with points only.
const place = (d: string, x: number, y: number, s = 1) => {
  let nth = 0;
  return d.replace(/-?\d*\.?\d+/g, (number) => String(n(Number(number) * s + (nth++ % 2 === 0 ? x : y))));
};

// A limb: a round-ended stroke with an outline, from `d`.
const limb = (d: string, width: number, fill: string, edge: string) => (
  <>
    <path d={d} stroke={edge} strokeWidth={width + 1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} stroke={fill} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </>
);

// A star of `points` points about (x, y), `r` to each point.
const starPath = (x: number, y: number, r: number, inner = 0.48, points = 5) =>
  `M${Array.from({ length: points * 2 }, (_, nth) => {
    const reach = nth % 2 ? r * inner : r;
    const turn = -Math.PI / 2 + (nth * Math.PI) / points;
    return `${n(x + reach * Math.cos(turn))} ${n(y + reach * Math.sin(turn))}`;
  }).join(" L")} Z`;

// A soft star, its points rounded.
const star = (x: number, y: number, r: number, fill = BUTTER, edge = BUTTER_DEEP) => (
  <path d={starPath(x, y, r)} fill={fill} stroke={edge} strokeWidth={Math.max(0.8, r * 0.09)} strokeLinejoin="round" />
);

// A crescent moon: the round about (x, y), `r` across, less a round a little to its right, so its horns point right.
const moonPath = (x: number, y: number, r: number) => {
  const [dx, dy, inner] = [0.45 * r, -0.1 * r, 0.85 * r];
  const apart = Math.hypot(dx, dy);
  const along = (r * r - inner * inner + apart * apart) / (2 * apart);
  const across = Math.sqrt(r * r - along * along);
  const [ux, uy] = [dx / apart, dy / apart];
  const top = [x + along * ux + across * uy, y + along * uy - across * ux];
  const foot = [x + along * ux - across * uy, y + along * uy + across * ux];
  return `M${n(top[0])} ${n(top[1])} A${n(r)} ${n(r)} 0 1 0 ${n(foot[0])} ${n(foot[1])} A${n(inner)} ${n(inner)} 0 0 1 ${n(top[0])} ${n(top[1])} Z`;
};

// A puffy cloud about (x, y), about 14 `s` wide and 8 `s` high, flat along its foot.
const CLOUD = "M-7 3 C-9.6 3 -9.6 -1.6 -6.4 -1.4 C-6.2 -4.8 -1.6 -5.6 0 -2.8 C1.4 -5.8 6.6 -5 6.2 -1.2 C9.6 -1.2 9.4 3 7 3 Z";
const cloud = (x: number, y: number, s: number, edge = GREY_DEEP) => (
  <path d={place(CLOUD, x, y, s)} fill={WHITE} stroke={edge} strokeWidth={Math.max(0.6, s * 0.14)} strokeLinejoin="round" />
);

// A music note, its head's middle at (x, y).
const note = (x: number, y: number, className: string) => (
  <g className={className} opacity="0">
    <ellipse cx={x} cy={y} rx="1.9" ry="1.4" fill={MINT_DEEP} transform={`rotate(-20 ${x} ${y})`} />
    <path
      d={`M${x + 1.6} ${y - 0.4} V${y - 7} Q${x + 3.6} ${y - 5.6} ${x + 4.2} ${y - 3.6}`}
      stroke={MINT_DEEP}
      strokeWidth="0.9"
      fill="none"
    />
  </g>
);

// The duckling's head in its bonnet, the middle of its head at (x, y): `r` 1 is about 28 wide with its bonnet. `blink`:
// the class of its eyes.
const ruffle = (x: number, y: number, r: number) => {
  // Along the bonnet's edge round the face, both halves, from the middle of the brow down to each cheek.
  const curve = (t: number, side: number) => {
    const u = 1 - t;
    const px = u ** 3 * 0 + 3 * u * u * t * 6.6 + 3 * u * t * t * 11 + t ** 3 * 13.6;
    const py = u ** 3 * -4.2 + 3 * u * u * t * -3.8 + 3 * u * t * t * 2 + t ** 3 * 6;
    return [x + side * px * r, y + py * r];
  };
  return [0.04, 0.24, 0.44, 0.64, 0.84].flatMap((t) =>
    [-1, 1].map((side) => {
      const [cx, cy] = curve(t, side);
      return <circle key={`${t}${side}`} cx={n(cx)} cy={n(cy)} r={n(1.6 * r)} fill={WHITE} stroke={GREY} strokeWidth={n(0.4 * r)} />;
    }),
  );
};
const ducklingHead = (x: number, y: number, r: number, blink = "") => (
  <>
    <path
      d={place(
        "M-1.4 -14 C-4.4 -18 -3 -21.6 -0.4 -21 C0.4 -18.6 0.6 -16 0.6 -14 C1.6 -17.6 3.6 -20.4 5.4 -19 C4.6 -16.4 2.6 -14.6 1.6 -13 Z",
        x,
        y,
        r,
      )}
      fill={BUTTER}
      stroke={BUTTER_DEEP}
      strokeWidth={n(0.7 * r)}
      strokeLinejoin="round"
    />
    <circle
      className="bb-duck-head"
      cx={x}
      cy={y}
      r={n(12 * r)}
      fill={BUTTER}
      stroke={BUTTER_DEEP}
      strokeWidth={n(Math.max(0.6, 0.9 * r))}
    />
    <path
      className="bb-bonnet"
      d={place("M-13.6 6 C-15.6 -9 -7 -16 0 -16 C7 -16 15.6 -9 13.6 6 C11 2 6.6 -3.8 0 -4.2 C-6.6 -3.8 -11 2 -13.6 6 Z", x, y, r)}
      fill={MINT}
      stroke={MINT_DEEP}
      strokeWidth={n(Math.max(0.6, 0.9 * r))}
      strokeLinejoin="round"
    />
    <path
      d={place("M-9.6 -9.4 C-6 -13.2 6 -13.2 9.6 -9.4", x, y, r)}
      stroke={MINT_LIGHT}
      strokeWidth={n(1.2 * r)}
      fill="none"
      strokeLinecap="round"
    />
    <circle cx={x} cy={n(y - 16 * r)} r={n(1.8 * r)} fill={BUTTER} stroke={BUTTER_DEEP} strokeWidth={n(0.5 * r)} />
    {ruffle(x, y, r)}
    <g className={blink}>{eyes(n(x - 4.6 * r), n(x + 4.6 * r), n(y + 0.6 * r), n(2.1 * r), INK)}</g>
    <ellipse cx={n(x - 8.4 * r)} cy={n(y + 5.2 * r)} rx={n(2 * r)} ry={n(1.2 * r)} fill={CHEEK} opacity="0.9" />
    <ellipse cx={n(x + 8.4 * r)} cy={n(y + 5.2 * r)} rx={n(2 * r)} ry={n(1.2 * r)} fill={CHEEK} opacity="0.9" />
    <path
      d={place("M-5 4 Q0 2.6 5 4 Q5.6 7.4 0 8 Q-5.6 7.4 -5 4 Z", x, y, r)}
      fill={BEAK}
      stroke={BEAK_DEEP}
      strokeWidth={n(Math.max(0.5, 0.7 * r))}
      strokeLinejoin="round"
    />
    <path d={place("M-4 5.6 Q0 6.6 4 5.6", x, y, r)} stroke={BEAK_DEEP} strokeWidth={n(0.6 * r)} fill="none" strokeLinecap="round" />
    <path
      d={place("M-12.8 5.4 Q-8 10.4 -1.4 10.6 M12.8 5.4 Q8 10.4 1.4 10.6", x, y, r)}
      stroke={MINT_DEEP}
      strokeWidth={n(1.3 * r)}
      fill="none"
      strokeLinecap="round"
    />
    <path
      d={place("M0 10.6 L-4.6 8 L-4.2 13.2 Z M0 10.6 L4.6 8 L4.2 13.2 Z", x, y, r)}
      fill={MINT}
      stroke={MINT_DEEP}
      strokeWidth={n(0.6 * r)}
      strokeLinejoin="round"
    />
    <circle cx={x} cy={n(y + 10.6 * r)} r={n(1.4 * r)} fill={MINT_DEEP} />
  </>
);

// The duckling sitting, the middle of its head at (x, y). Its right wing holds a rattle up (`shake`: the class of the
// wing and the rattle, which turn together about its shoulder at (x + 12.4 r, y + 13 r)).
const ducklingBody = (x: number, y: number, r: number) => (
  <>
    <ellipse
      className="bb-duck-body"
      cx={x}
      cy={n(y + 19 * r)}
      rx={n(15.5 * r)}
      ry={n(13.5 * r)}
      fill={BUTTER}
      stroke={BUTTER_DEEP}
      strokeWidth="1"
    />
    <ellipse cx={x} cy={n(y + 23 * r)} rx={n(9.6 * r)} ry={n(8.4 * r)} fill={BUTTER_LIGHT} />
    <path
      d={place("M-12.6 13 C-19.6 15 -20.6 25 -14.6 29 C-12.6 25 -11.6 19 -12.6 13 Z", x, y, r)}
      fill={BUTTER}
      stroke={BUTTER_DEEP}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path
      d={place("M-8 10 Q0 15.6 8 10 Q8.6 19 0 21 Q-8.6 19 -8 10 Z", x, y, r)}
      fill={WHITE}
      stroke={MINT_DEEP}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    {star(x, n(y + 16 * r), n(2.8 * r))}
  </>
);
const ducklingFeet = (x: number, y: number, r: number) => (
  <>
    {[-1, 1].map((side) => (
      <g key={side}>
        <path
          d={place("M-4.6 0 C-5.4 -2.6 4.6 -2.6 4.6 0 C4.6 2.2 -4.6 2.4 -4.6 0 Z", x + side * 6.6 * r, y + 31 * r, r)}
          fill={BEAK}
          stroke={BEAK_DEEP}
          strokeWidth="0.8"
          strokeLinejoin="round"
        />
        <path
          d={place("M-1.6 -0.6 L-1.6 1.6 M1.6 -0.6 L1.6 1.6", x + side * 6.6 * r, y + 31 * r, r)}
          stroke={BEAK_DEEP}
          strokeWidth="0.6"
          strokeLinecap="round"
        />
      </g>
    ))}
  </>
);
const rattleWing = (x: number, y: number, r: number, className: string) => (
  <g className={className}>
    {limb(place("M18.4 12.4 L23.2 -4.4", x, y, r), n(1.6 * r), BISCUIT, BISCUIT_DEEP)}
    <circle cx={n(x + 18 * r)} cy={n(y + 14.4 * r)} r={n(2.2 * r)} fill="none" stroke={BUTTER_DEEP} strokeWidth={n(1.4 * r)} />
    <circle
      className="bb-rattle-head"
      cx={n(x + 24.2 * r)}
      cy={n(y - 9.6 * r)}
      r={n(5.4 * r)}
      fill={MINT}
      stroke={MINT_DEEP}
      strokeWidth="0.9"
    />
    <path d={place("M19.6 -6.8 Q24.2 -4.4 28.8 -6.8", x, y, r)} stroke={BUTTER} strokeWidth={n(1.6 * r)} fill="none" />
    <path d={place("M21.4 -12 Q22.4 -14 24.4 -14.4", x, y, r)} stroke={WHITE} strokeWidth={n(1.1 * r)} fill="none" strokeLinecap="round" />
    <path
      className="bb-rattle-wing"
      d={place("M12.4 13 C17.4 14.4 21.8 11.4 21.8 5.6 C18.4 5.8 14.6 8.6 12.4 13 Z", x, y, r)}
      fill={BUTTER}
      stroke={BUTTER_DEEP}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
  </g>
);

// The cloud the duckling sits on, beside "Thank you".
const seat = (
  <path
    d="M6.4 62.4 C1.6 62.4 1.6 55 7.4 55.4 C7.6 50.6 14.8 49.4 18 53 C20.8 48.2 29.6 48 32 52.4 C34.8 48.2 43.4 48.6 45.6 53 C48.6 49.6 56.4 50.6 56.4 55.4 C62.4 55 62.4 62.4 57.6 62.4 Z"
    fill={WHITE}
    stroke={GREY_DEEP}
    strokeWidth="1"
    strokeLinejoin="round"
  />
);

const sitting = (shake: string, blink: string) => (
  <>
    {ducklingBody(30, 22.6, 1)}
    {seat}
    {ducklingFeet(30, 22.6, 1)}
    {ducklingHead(30, 22.6, 1, blink)}
    {rattleWing(30, 22.6, 1, shake)}
  </>
);

// Beside "Thank you" and in the welcome: the duckling in its bonnet and bib sits on a cloud and shakes its rattle.
export const ducklingThanks = (
  <>
    {moves}
    {sitting("bb-shake", "bb-blink")}
  </>
);

// The link picture's and the email picture's drawing: the same duckling, with none of the page's moves. The email
// turns `bb-shake` and `bb-blink` itself.
export const duckling = sitting("bb-shake", "bb-blink");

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

// After a reply: the duckling holds up a sign in both wings, each wing's tip at its bottom edge.
const sign = (lines: ReactNode) => (
  <>
    {moves}
    {limb("M25.4 47.6 C21 43 17.6 35 16.2 28.4", 3, BUTTER, BUTTER_DEEP)}
    {limb("M38.6 47.6 C43 43 46.4 35 47.8 28.4", 3, BUTTER, BUTTER_DEEP)}
    <rect className="bb-sign" x="5" y="3" width="54" height="24" rx="3" fill={WHITE} stroke={MINT_DEEP} strokeWidth="1.2" />
    <path d="M9 6.6 H55" stroke={BUTTER} strokeWidth="1.2" strokeLinecap="round" />
    {glint(9.4, 22.6, 2, BUTTER)}
    {glint(54.6, 22.6, 2, BUTTER)}
    {lines}
    <circle className="bb-sign-wing" cx="16" cy="27.4" r="2.3" fill={BUTTER} stroke={BUTTER_DEEP} strokeWidth="0.8" />
    <circle className="bb-sign-wing" cx="48" cy="27.4" r="2.3" fill={BUTTER} stroke={BUTTER_DEEP} strokeWidth="0.8" />
    {ducklingBody(32, 41.2, 0.6)}
    {ducklingFeet(32, 41.2, 0.6)}
    {ducklingHead(32, 41.2, 0.6)}
  </>
);
export const seeYouThere = sign(
  <>
    {words("SEE YOU", 14.6, 7.6, 30, INK)}
    {words("THERE!", 23, 7.8, 28, MINT_DEEP)}
  </>,
);
export const missYou = sign(
  <>
    {words("WE'LL", 14.6, 7.6, 22, INK)}
    {words("MISS YOU", 23, 7.8, 38, MINT_DEEP)}
  </>,
);

// ---- The stork: the crosser ----

// The drawing's own units run 180 across and 72 down: the stork flies to the right, the bundle hanging from its beak.
export const STORK_BOX = "0 0 180 72";

// A wing at rest, raised over the back, from its shoulder at (87, 28) out to its black tips at the left.
const WING = "M87 28 C82 17 70 9 52 7 L40 9 L45 12.4 L41.6 14 L48 16.2 L45.4 18.4 L54 20 C62 23 72 29 80 34 Z";
const TIPS = "M52 7 L40 9 L45 12.4 L41.6 14 L48 16.2 L45.4 18.4 L54 20 C57 15 56.6 10 52 7 Z";
const wing = (className: string, fill: string, edge: string) => (
  <g className={className}>
    <path className="bb-wing" d={WING} fill={fill} stroke={edge} strokeWidth="1" strokeLinejoin="round" />
    <path d={TIPS} fill={STORK_TIP} />
    <path
      d="M78 22 C72 17 66 14 60 13 M74 27 C68 23 63 20 58 19"
      stroke={edge}
      strokeWidth="0.7"
      fill="none"
      strokeLinecap="round"
      opacity="0.7"
    />
  </g>
);

// The bundle: a sling of mint cloth, knotted in the beak at (140, 22), and in it the duckling in its bonnet. Its front
// flap hides the duckling's wing until it waves.
const bundle = (
  <g className="bb-swing">
    <path
      d="M140 22 L135.2 15.4 Q137.6 14.6 139.6 16.8 Z M140 22 L144.8 15.4 Q142.4 14.6 140.4 16.8 Z"
      fill={MINT}
      stroke={MINT_DEEP}
      strokeWidth="0.7"
      strokeLinejoin="round"
    />
    <path
      className="bb-sling"
      d="M140 22 C135 27 128 32 127 40 C126 50 132 57 140 57 C148 57 154 50 153 40 C152 32 145 27 140 22 Z"
      fill={MINT_LIGHT}
      stroke={MINT_DEEP}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <g className="bb-peek">
      {ducklingHead(140, 34.6, 0.42)}
      <g className="bb-hi">
        <path
          className="bb-hi-wing"
          d="M143.8 37.9 C146.6 37.9 148.8 40.1 148.2 42.7 C146 42.3 144.2 40.5 143.8 37.9 Z"
          fill={BUTTER}
          stroke={BUTTER_DEEP}
          strokeWidth="0.6"
          strokeLinejoin="round"
        />
      </g>
    </g>
    <path
      className="bb-flap-cloth"
      d="M127.2 39 Q140 46 152.8 39 C153.4 50 148 57 140 57 C132 57 126.6 50 127.2 39 Z"
      fill={MINT}
      stroke={MINT_DEEP}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M129 41.4 Q140 47.4 151 41.4" stroke={MINT_LIGHT} strokeWidth="1" fill="none" strokeLinecap="round" />
    {[
      [133, 47],
      [140, 51.4],
      [147, 47],
      [136.4, 54],
      [143.6, 54],
      [131, 51.6],
      [149, 51.6],
    ].map(([cx, cy]) => (
      <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.3" fill={BUTTER} />
    ))}
    <circle className="bb-knot" cx="140" cy="22" r="1.9" fill={MINT} stroke={MINT_DEEP} strokeWidth="0.7" />
  </g>
);

export const stork = (
  <>
    {moves}
    {wing("bb-flap bb-flap-far", GREY_LIGHT, STORK_EDGE)}
    <g className="bb-legs">
      {limb("M64 40 L30 43", 1.8, BEAK, BEAK_DEEP)}
      {limb("M66 41.4 L32.6 47.4", 1.8, BEAK, BEAK_DEEP)}
      <path
        d="M30 43 L24.6 41 M30 43 L24 44.2 M30 43 L25.2 46.4 M32.6 47.4 L27 46 M32.6 47.4 L26.6 49 M32.6 47.4 L28 51"
        stroke={BEAK_DEEP}
        strokeWidth="1.1"
        strokeLinecap="round"
      />
    </g>
    <path
      d="M58 30 L42 29 L45 33 L41 36 L46 37 L43 40 L58 39 Z"
      fill={STORK}
      stroke={STORK_EDGE}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    {limb("M88 31 C97 31 104 25 111 21", 7, STORK, STORK_EDGE)}
    <ellipse className="bb-stork-body" cx="76" cy="34" rx="22" ry="10" fill={STORK} stroke={STORK_EDGE} strokeWidth="1" />
    <path d="M60 38 C68 42 82 43 92 38" stroke={STORK_EDGE} strokeWidth="0.7" fill="none" opacity="0.6" />
    {wing("bb-flap", STORK, STORK_EDGE)}
    <circle className="bb-stork-head" cx="115" cy="19.6" r="6.6" fill={STORK} stroke={STORK_EDGE} strokeWidth="1" />
    {bundle}
    <path
      className="bb-beak"
      d="M120.6 16.6 L151 22.4 L121 25.2 Z"
      fill={BEAK}
      stroke={BEAK_DEEP}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path d="M121.6 21.2 L147 22.4" stroke={BEAK_DEEP} strokeWidth="0.7" strokeLinecap="round" />
    {/* Its delivery cap. */}
    <path d="M108.8 15.4 C108.8 9.8 120.6 9 121.6 14.4 Z" fill={MINT} stroke={MINT_DEEP} strokeWidth="0.9" strokeLinejoin="round" />
    <path d="M119.4 14 L126 15 Q123.6 16.8 119.2 16 Z" fill={MINT_DEEP} />
    <path d="M109.4 14.6 L121 13.8" stroke={BUTTER} strokeWidth="1.2" />
    <circle cx="115" cy="10.4" r="1" fill={BUTTER} />
    {eyes(117.2, 117.2, 18.2, 1.6, INK)}
    <g className="bb-love" opacity="0">
      <path d={heartPath(158, 32, 3.6)} fill={CORAL} stroke={CORAL_DEEP} strokeWidth="0.8" strokeLinejoin="round" />
    </g>
  </>
);

// ---- The crib mobile in the corner ----

// A crib rail along the foot, a post at the left, and the mobile's arm over to its hook at (33, 9). The bar hangs from
// the hook, and a cloud, a moon, and a star hang from the bar, each on its string.
export const mobile = (
  <>
    {moves}
    {limb("M6 42 V12 Q6 4.6 13.4 4.6 H31", 2.2, WHITE, GREY_DEEP)}
    <path d="M31 4.6 Q33 4.6 33 6.6 V9" stroke={GREY_DEEP} strokeWidth="1.2" fill="none" strokeLinecap="round" />
    <g className="bb-mobile">
      <path className="bb-string bb-string-top" d="M33 9 V14.4" stroke={GREY_DEEP} strokeWidth="0.6" />
      {limb("M15 16.4 Q33 12.4 51 16.4", 1.2, BISCUIT, BISCUIT_DEEP)}
      <path className="bb-bar" d="M15 16.4 Q33 12.4 51 16.4" stroke="none" fill="none" strokeWidth="2.8" />
      <g className="bb-hang bb-hang-left">
        <path className="bb-string" d="M17 16 V27.2" stroke={GREY_DEEP} strokeWidth="0.6" />
        {cloud(17, 30.4, 1)}
        <ellipse cx="14.4" cy="30.6" rx="1" ry="0.6" fill={CHEEK} />
        <ellipse cx="19.6" cy="30.6" rx="1" ry="0.6" fill={CHEEK} />
        <path
          d="M15.2 29.2 Q15.8 29.8 16.4 29.2 M17.6 29.2 Q18.2 29.8 18.8 29.2"
          stroke={INK}
          strokeWidth="0.5"
          fill="none"
          strokeLinecap="round"
        />
      </g>
      <g className="bb-hang bb-hang-middle">
        <path className="bb-string" d="M33 14.4 V27.4" stroke={GREY_DEEP} strokeWidth="0.6" />
        <path d={moonPath(33.6, 34, 6.4)} fill={BUTTER} stroke={BUTTER_DEEP} strokeWidth="0.8" strokeLinejoin="round" />
        <path d="M28.4 32.6 Q29.2 33.4 30 32.6" stroke={INK} strokeWidth="0.55" fill="none" strokeLinecap="round" />
        <ellipse cx="29" cy="35.4" rx="0.9" ry="0.6" fill={CHEEK} />
      </g>
      <g className="bb-hang bb-hang-right">
        <path className="bb-string" d="M49 16 V24.6" stroke={GREY_DEEP} strokeWidth="0.6" />
        <g className="bb-twinkle bb-twinkle-hung">{star(49, 30.4, 6.2, MINT, MINT_DEEP)}</g>
      </g>
      <circle cx="15" cy="16.4" r="1.5" fill={MINT} stroke={MINT_DEEP} strokeWidth="0.5" />
      <circle cx="51" cy="16.4" r="1.5" fill={MINT} stroke={MINT_DEEP} strokeWidth="0.5" />
      <circle cx="33" cy="14.4" r="1.7" fill={BUTTER} stroke={BUTTER_DEEP} strokeWidth="0.5" />
    </g>
    {note(46.4, 13.4, "bb-note")}
    {note(55, 14, "bb-note bb-note-late")}
    <rect x="3.4" y="40" width="5.2" height="23" rx="2" fill={WHITE} stroke={GREY_DEEP} strokeWidth="1" />
    <circle cx="6" cy="40" r="3" fill={MINT} stroke={MINT_DEEP} strokeWidth="0.8" />
    {[16, 25, 34, 43, 52].map((x) => (
      <rect key={x} x={x} y="53" width="3.4" height="10" rx="1.4" fill={WHITE} stroke={GREY_DEEP} strokeWidth="0.9" />
    ))}
    <rect x="7" y="49.4" width="55" height="4.4" rx="2.2" fill={BISCUIT} stroke={BISCUIT_DEEP} strokeWidth="1" />
  </>
);

// ---- What falls ----

// A rattle: a striped ball on a wooden handle, with a ring at its end.
export const rattle = (
  <g transform="rotate(-35 32 32)">
    <rect x="29" y="30" width="6" height="20" rx="3" fill={BISCUIT} stroke={BISCUIT_DEEP} strokeWidth="1.2" />
    <circle cx="32" cy="54.4" r="5.2" fill="none" stroke={BUTTER_DEEP} strokeWidth="3.4" />
    <circle cx="32" cy="54.4" r="5.2" fill="none" stroke={BUTTER} strokeWidth="1.8" />
    <circle cx="32" cy="19" r="13.6" fill={MINT} stroke={MINT_DEEP} strokeWidth="1.4" />
    <path d="M18.8 15.4 Q32 21.4 45.2 15.4 M19 24 Q32 30 45 24" stroke={BUTTER} strokeWidth="3" fill="none" />
    <path d="M23.4 11 Q26 7.4 30.4 6.8" stroke={WHITE} strokeWidth="2.2" fill="none" strokeLinecap="round" />
  </g>
);

// A rattle of two balls on a short handle.
export const dumbbell = (
  <>
    {limb("M20 40 L44 24", 4.4, BISCUIT, BISCUIT_DEEP)}
    <circle cx="15" cy="44" r="10.6" fill={BUTTER} stroke={BUTTER_DEEP} strokeWidth="1.3" />
    <path d={starPath(15, 44, 5)} fill={WHITE} />
    <circle cx="49" cy="20" r="10.6" fill={MINT} stroke={MINT_DEEP} strokeWidth="1.3" />
    <path d={starPath(49, 20, 5)} fill={WHITE} />
    <path d="M9 38.6 Q11 35.6 14.4 35.2 M43 14.6 Q45 11.6 48.4 11.2" stroke={WHITE} strokeWidth="1.8" fill="none" strokeLinecap="round" />
  </>
);

// A bottle of milk with a mint collar and a teat.
export const bottle = (
  <g transform="rotate(18 32 32)">
    <path
      d="M27 14 C27 7.6 29 4 32 4 C35 4 37 7.6 37 14 Z"
      fill={BISCUIT_LIGHT}
      stroke={BISCUIT_DEEP}
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
    <rect x="23" y="20" width="18" height="38" rx="6" fill={WHITE} stroke={GREY_DEEP} strokeWidth="1.2" />
    <path d="M23.6 33 H40.4 V51.6 Q40.4 57.4 35 57.4 H29 Q23.6 57.4 23.6 51.6 Z" fill={MILK} />
    <rect x="23" y="20" width="18" height="38" rx="6" fill="none" stroke={GREY_DEEP} strokeWidth="1.2" />
    <path d="M35 27 H39 M35 33 H39 M35 39 H39 M35 45 H39" stroke={GREY_DEEP} strokeWidth="0.9" strokeLinecap="round" />
    <path d="M27 25 V46" stroke={WHITE} strokeWidth="1.8" strokeLinecap="round" opacity="0.9" />
    <rect x="21.6" y="13" width="20.8" height="7.4" rx="2.4" fill={MINT} stroke={MINT_DEEP} strokeWidth="1.1" />
  </g>
);

// A pair of knitted booties, each with a white cuff and a pompom.
const bootie = (x: number, y: number, fill: string, edge: string) => (
  <>
    <path
      d={place("M-7 -8 L-7 6 C-7 11 -3 12 2 12 L10 12 C14.4 12 15.4 7.6 12 5 C9 3 5 3 4 0 L4 -8 Z", x, y)}
      fill={fill}
      stroke={edge}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path d={place("M-5 10 L11 10", x, y)} stroke={edge} strokeWidth="0.8" strokeDasharray="1.6 1.6" />
    <rect x={x - 8.4} y={y - 14} width="13.8" height="6.6" rx="2.2" fill={WHITE} stroke={edge} strokeWidth="1.1" />
    <path
      d={place("M-5.4 -13 L-5.4 -8.4 M-2.4 -13 L-2.4 -8.4 M0.6 -13 L0.6 -8.4 M3.4 -13 L3.4 -8.4", x, y)}
      stroke={edge}
      strokeWidth="0.6"
      opacity="0.6"
    />
    <circle cx={x + 6.4} cy={y + 2.4} r="2.6" fill={WHITE} stroke={edge} strokeWidth="0.9" />
  </>
);
export const booties = (
  <>
    {bootie(19, 28, BUTTER, BUTTER_DEEP)}
    {bootie(41, 38, MINT, MINT_DEEP)}
  </>
);

// A little suit with short sleeves, a star on its front, and snaps at its foot.
export const onesie = (
  <>
    <path
      d="M23 9 Q32 15 41 9 L53 15 L49.4 25.6 L44 23.6 L44 41 Q44 48 38.4 51.6 L36.6 56 H27.4 L25.6 51.6 Q20 48 20 41 L20 23.6 L14.6 25.6 L11 15 Z"
      fill={MINT}
      stroke={MINT_DEEP}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M24.6 10 Q32 16.4 39.4 10" stroke={WHITE} strokeWidth="2" fill="none" strokeLinecap="round" />
    <path d="M14.4 22.4 L19.6 20.6 M49.6 22.4 L44.4 20.6" stroke={WHITE} strokeWidth="1.6" strokeLinecap="round" />
    {star(32, 32, 7)}
    {[29, 32, 35].map((x) => (
      <circle key={x} cx={x} cy="53.4" r="0.9" fill={WHITE} />
    ))}
  </>
);

// The letters on a block, as lines, each 9 wide and 14 high from its top left.
const LETTERS = {
  A: "M0 14 L4.5 0 L9 14 M2 8.6 L7 8.6",
  B: "M0 0 L0 14 L5 14 Q9 14 9 10.4 Q9 7 5 7 L0 7 M0 0 L4.6 0 Q8.4 0 8.4 3.5 Q8.4 7 4.6 7",
  C: "M9 2.6 Q7.4 0 4.6 0 Q0 0 0 7 Q0 14 4.6 14 Q7.4 14 9 11.4",
};
const letter = (which: keyof typeof LETTERS, x: number, y: number, s: number, colour: string) => (
  <path
    d={place(LETTERS[which], x, y, s)}
    stroke={colour}
    strokeWidth={n(2.2 * s)}
    fill="none"
    strokeLinecap="round"
    strokeLinejoin="round"
  />
);

// A toy block: its front face `size` wide at (x, y), its top and its side drawn back to the right.
const block = (x: number, y: number, size: number, front: string, edge: string, which: keyof typeof LETTERS, ink: string) => {
  const back = size / 3;
  return (
    <>
      <path
        d={`M${x} ${y} L${x + back} ${y - back} L${x + size + back} ${y - back} L${x + size} ${y} Z`}
        fill={MINT_LIGHT}
        stroke={MINT_DEEP}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path
        d={`M${x + size} ${y} L${x + size + back} ${y - back} L${x + size + back} ${y + size - back} L${x + size} ${y + size} Z`}
        fill={BISCUIT}
        stroke={BISCUIT_DEEP}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <rect x={x} y={y} width={size} height={size} rx="1.6" fill={front} stroke={edge} strokeWidth="1.2" />
      {letter(which, x + size * 0.32, y + size * 0.24, size / 26, ink)}
    </>
  );
};
export const abcBlock = block(12, 22, 30, BUTTER, BUTTER_DEEP, "A", MINT_DEEP);

// A teddy bear sitting, with a mint bow.
export const teddy = (
  <>
    <circle cx="19" cy="13" r="6.4" fill={BISCUIT} stroke={BISCUIT_DEEP} strokeWidth="1.2" />
    <circle cx="45" cy="13" r="6.4" fill={BISCUIT} stroke={BISCUIT_DEEP} strokeWidth="1.2" />
    <circle cx="19" cy="13" r="3.2" fill={BISCUIT_LIGHT} />
    <circle cx="45" cy="13" r="3.2" fill={BISCUIT_LIGHT} />
    <ellipse cx="32" cy="46" rx="14" ry="13" fill={BISCUIT} stroke={BISCUIT_DEEP} strokeWidth="1.2" />
    <ellipse cx="32" cy="48" rx="8" ry="7.6" fill={BISCUIT_LIGHT} />
    <circle cx="20" cy="56.4" r="5" fill={BISCUIT} stroke={BISCUIT_DEEP} strokeWidth="1.1" />
    <circle cx="44" cy="56.4" r="5" fill={BISCUIT} stroke={BISCUIT_DEEP} strokeWidth="1.1" />
    <circle cx="20" cy="56.6" r="2.4" fill={BISCUIT_LIGHT} />
    <circle cx="44" cy="56.6" r="2.4" fill={BISCUIT_LIGHT} />
    {limb("M19.6 38 C15 41 14 45 15.4 48", 4, BISCUIT, BISCUIT_DEEP)}
    {limb("M44.4 38 C49 41 50 45 48.6 48", 4, BISCUIT, BISCUIT_DEEP)}
    <circle cx="32" cy="23" r="13" fill={BISCUIT} stroke={BISCUIT_DEEP} strokeWidth="1.2" />
    <ellipse cx="32" cy="28.4" rx="6.4" ry="4.8" fill={BISCUIT_LIGHT} />
    <ellipse cx="32" cy="26.4" rx="2.4" ry="1.7" fill={INK} />
    <path d="M29.4 30 Q32 32.4 34.6 30" stroke={INK} strokeWidth="0.9" fill="none" strokeLinecap="round" />
    {eyes(26.6, 37.4, 20.6, 1.8, INK)}
    <ellipse cx="23" cy="26.6" rx="2" ry="1.2" fill={CHEEK} />
    <ellipse cx="41" cy="26.6" rx="2" ry="1.2" fill={CHEEK} />
    <path
      d="M32 36.6 L25.6 33.4 L25.6 39.8 Z M32 36.6 L38.4 33.4 L38.4 39.8 Z"
      fill={MINT}
      stroke={MINT_DEEP}
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
    <circle cx="32" cy="36.6" r="1.6" fill={MINT_DEEP} />
  </>
);

// A sleepy crescent moon, and a small star by it.
export const moon = (
  <>
    <path d={moonPath(28, 32, 22)} fill={BUTTER} stroke={BUTTER_DEEP} strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M9.4 30 Q12 32.8 14.6 30" stroke={INK} strokeWidth="1.3" fill="none" strokeLinecap="round" />
    <ellipse cx="11.6" cy="36.6" rx="2.4" ry="1.5" fill={CHEEK} />
    <path d="M10.6 41.4 Q12.6 43.4 15.4 42.6" stroke={INK} strokeWidth="1.1" fill="none" strokeLinecap="round" />
    {star(50, 16, 6, WHITE, BUTTER_DEEP)}
  </>
);

// A star with a happy face; it twinkles as it falls.
export const happyStar = (
  <>
    {moves}
    <g className="bb-twinkle">
      {star(32, 34, 26)}
      <path d="M24.6 33 Q26.4 35 28.2 33 M35.8 33 Q37.6 35 39.4 33" stroke={INK} strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <path d="M29.4 38.4 Q32 41 34.6 38.4" stroke={INK} strokeWidth="1.2" fill="none" strokeLinecap="round" />
      <ellipse cx="23.4" cy="38.4" rx="2.2" ry="1.3" fill={CHEEK} />
      <ellipse cx="40.6" cy="38.4" rx="2.2" ry="1.3" fill={CHEEK} />
    </g>
  </>
);

// A plain mint star and two small glints; it twinkles as it falls.
export const mintStar = (
  <>
    {moves}
    <g className="bb-twinkle bb-twinkle-late">
      {star(30, 34, 22, MINT, MINT_DEEP)}
      {glint(52, 12, 5, BUTTER)}
      {glint(10, 12, 3.6, BUTTER)}
    </g>
  </>
);

// A soft cloud with a small star on it.
export const softCloud = (
  <>
    {cloud(32, 36, 3.4)}
    {star(44, 22, 5.4)}
  </>
);

// A lamb asleep on a cloud floats down.
export const lambOnCloud = (
  <>
    {cloud(32, 47, 3.4)}
    <path d="M18 41 L18 45.4 M24 42 L24 46 M38 42 L38 46" stroke={GREY_DEEP} strokeWidth="2.4" strokeLinecap="round" />
    {[
      [18, 36, 7],
      [24, 30, 7.4],
      [32, 29, 7.4],
      [39.6, 32, 7],
      [40, 38.6, 6.4],
      [31, 39.4, 7],
      [22, 40.2, 6.4],
    ].map(([cx, cy, r]) => (
      <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill={WHITE} stroke={GREY} strokeWidth="1.1" />
    ))}
    <circle cx="29" cy="35" r="9" fill={WHITE} />
    <ellipse cx="46.4" cy="31.4" rx="5.6" ry="3" fill={BISCUIT} stroke={BISCUIT_DEEP} strokeWidth="1" transform="rotate(30 46.4 31.4)" />
    <ellipse cx="48" cy="38" rx="7" ry="6.4" fill={BISCUIT_LIGHT} stroke={BISCUIT_DEEP} strokeWidth="1.1" />
    <circle cx="46" cy="31.6" r="3.2" fill={WHITE} stroke={GREY} strokeWidth="0.9" />
    <circle cx="50.4" cy="32" r="3" fill={WHITE} stroke={GREY} strokeWidth="0.9" />
    <path
      d="M45 37.4 Q46.4 38.8 47.8 37.4 M50.2 37.4 Q51.6 38.8 53 37.4"
      stroke={INK}
      strokeWidth="0.9"
      fill="none"
      strokeLinecap="round"
    />
    <ellipse cx="44.8" cy="40.8" rx="1.5" ry="0.9" fill={CHEEK} />
    <ellipse cx="53.6" cy="40.4" rx="1.4" ry="0.9" fill={CHEEK} />
    <path d="M48.6 41.6 Q49.4 42.4 50.2 41.6" stroke={INK} strokeWidth="0.8" fill="none" strokeLinecap="round" />
    <path
      d="M54 14 L58 14 L54 19 L58 19 M48 21 L50.6 21 L48 24 L50.6 24"
      stroke={GREY_DEEP}
      strokeWidth="1.1"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </>
);

// ---- By the maker's line ----

// The rattle, upright.
export const littleRattle = (
  <>
    <rect x="29" y="30" width="6" height="20" rx="3" fill={BISCUIT} stroke={BISCUIT_DEEP} strokeWidth="1.2" />
    <circle cx="32" cy="54.4" r="5.2" fill="none" stroke={BUTTER_DEEP} strokeWidth="3.4" />
    <circle cx="32" cy="54.4" r="5.2" fill="none" stroke={BUTTER} strokeWidth="1.8" />
    <circle cx="32" cy="19" r="13.6" fill={MINT} stroke={MINT_DEEP} strokeWidth="1.4" />
    <path d="M18.8 15.4 Q32 21.4 45.2 15.4 M19 24 Q32 30 45 24" stroke={BUTTER} strokeWidth="3" fill="none" />
    <path d="M23.4 11 Q26 7.4 30.4 6.8" stroke={WHITE} strokeWidth="2.2" fill="none" strokeLinecap="round" />
  </>
);

// Three blocks, A and B side by side and C on top.
export const littleBlocks = (
  <>
    {block(4, 38, 22, BUTTER, BUTTER_DEEP, "A", MINT_DEEP)}
    {block(30, 38, 22, MINT, MINT_DEEP, "B", INK)}
    {block(17, 13, 22, BISCUIT_LIGHT, BISCUIT_DEEP, "C", MINT_DEEP)}
  </>
);

// ---- The eight small ones: little stars, moons, and clouds. ----

export const small: ReactNode[] = [
  <path key="a" d={starPath(32, 34, 28)} fill={BUTTER} />,
  <path key="b" d={moonPath(30, 32, 26)} fill={BUTTER_LIGHT} />,
  <path key="c" d={starPath(32, 34, 28)} fill={MINT} />,
  <path key="d" d={place(CLOUD, 32, 36, 3.4)} fill={WHITE} />,
  <path key="e" d={starPath(32, 34, 28)} fill={WHITE} />,
  <path key="f" d={moonPath(30, 32, 26)} fill={MINT_LIGHT} />,
  <path key="g" d={starPath(32, 34, 28)} fill={BUTTER_LIGHT} />,
  <path key="h" d={place(CLOUD, 32, 36, 3.4)} fill={MINT_LIGHT} />,
];
