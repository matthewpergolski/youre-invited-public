import type { ReactNode } from "react";

// The herald angel of the angel's theme: a small one, very keen on her trumpet. She blows it so hard as she flies
// past that her halo hops off her head, and lands again. On a 64 by 64 grid, facing right, the way she flies. What she
// heralds (the stable, the shepherd she flies over, what falls from the sky) is in `first-christmas.tsx`.

export const SKIN = "#f4cca6";
const CHEEK = "#f6b7a0";
export const BLUSH = "#ec8f86";
const HAIR = "#f2c14e";
const HAIR_DEEP = "#d99a2b";
export const INK = "#2b1d33";
export const GOWN = "#ffffff";
export const FOLD = "#dfe5f6";
// The gown's and the wings' edge: 3 to 1 or more on the light look's cream, so that the white keeps its shape there.
export const EDGE = "#66769f";
const WING = "#f3f6ff";
const WING_FAR = "#d5ddf2";
export const GOLD = "#e8b84a";
export const GOLD_DEEP = "#a8741e";
export const BANNER = "#b81f29";
export const BANNER_WORDS = "#fff6dc";

// Where her lips meet the trumpet's mouthpiece.
const LIPS = { x: 38, y: 23.8 };
// A point `along` the tube of a trumpet tilted by `tilt` degrees, `below` it.
const onTube = (tilt: number, along: number, below = 0) => {
  const turn = (tilt * Math.PI) / 180;
  return { x: LIPS.x + along * Math.cos(turn) - below * Math.sin(turn), y: LIPS.y + along * Math.sin(turn) + below * Math.cos(turn) };
};

// The moves of the one that crosses. The Scene's class `go` is on her for each 9 s pass. The halo's hop, the big
// breath, and the brows that go up with it come near the middle of the pass, where she is on the screen.
const moves = (
  <style>{`@media (prefers-reduced-motion: no-preference) {
.go .angel-near-wing { transform-origin: 24px 31px; animation: angel-flap 0.9s ease-in-out infinite }
.go .angel-far-wing { transform-origin: 26px 30px; animation: angel-flap 0.9s ease-in-out infinite; animation-delay: -0.12s }
.go .angel-halo { transform-origin: 28px 6px; animation: angel-hop 9s linear both }
.go .angel-puff { transform-origin: 34px 23px; animation: angel-puff 9s linear both }
.go .angel-brows { animation: angel-brows 9s linear both }
.go .angel-note { opacity: 0; animation: angel-note 2.4s ease-out infinite }
.go .angel-note-2 { animation-delay: -0.8s }
.go .angel-note-3 { animation-delay: -1.6s }
}
@keyframes angel-flap { 0%, 100% { transform: rotate(0deg) } 50% { transform: rotate(-9deg) } }
@keyframes angel-hop {
  0%, 44%, 60%, 100% { transform: none }
  48% { transform: translateY(-3.8px) rotate(-5deg) }
  53% { transform: translateY(-4px) rotate(7deg) }
  57% { transform: translateY(0.6px) }
}
@keyframes angel-puff { 0%, 36%, 58%, 100% { transform: none } 42%, 50% { transform: scale(1.4) } }
@keyframes angel-brows { 0%, 44%, 62%, 100% { transform: none } 47%, 59% { transform: translateY(-1.3px) } }
@keyframes angel-note { 0% { opacity: 0; transform: translate(0, 2px) } 20% { opacity: 1 } 100% { opacity: 0; transform: translate(-2px, -3px) } }`}</style>
);

// One wing: feathers in three scallops, swept up behind her shoulder.
const wingShape =
  "M24.5 30 C19 20 11 14 3 12.5 C3.6 18 6 22.4 9.2 25.2 C5.6 26.4 4.4 29.6 5.4 33 C8.6 33.4 11.2 33.2 13.4 34.2 C11.8 36.6 12 39.6 13.8 41.6 C18.4 40.8 22.4 37.6 24.8 34 Z";
const wings = (
  <>
    <g className="angel-far-wing">
      <path
        d={wingShape}
        transform="translate(5 -3) rotate(16 24 31) scale(0.9)"
        fill={WING_FAR}
        stroke={EDGE}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </g>
    <g className="angel-near-wing">
      <path d={wingShape} fill={WING} stroke={EDGE} strokeWidth="1.6" strokeLinejoin="round" />
      <path
        d="M21 28 C16 22 11 19 7 17.5 M19.5 31.5 C15 29.6 11 29.4 8.2 30.2 M20.5 34 C18 35.4 16.6 37 16.2 38.6"
        stroke={FOLD}
        strokeWidth="1.3"
        strokeLinecap="round"
        fill="none"
      />
    </g>
  </>
);

// Two bare toes under the hem: she is flying, so they trail a little.
const toes = (
  <>
    <ellipse cx="23.4" cy="57.4" rx="2.6" ry="1.5" fill={SKIN} stroke={EDGE} strokeWidth="0.9" transform="rotate(-12 23.4 57.4)" />
    <ellipse cx="29.6" cy="58" rx="2.6" ry="1.5" fill={SKIN} stroke={EDGE} strokeWidth="0.9" transform="rotate(-8 29.6 58)" />
  </>
);

const gown = (
  <>
    <path
      className="angel-gown"
      d="M24.4 27.6 C27 25.8 31 25.8 33.8 27.6 L41.6 47.4 C43.4 51.4 42.2 54.6 38.8 55.6 C32.6 57.4 24.8 57.2 19 55.6 C15.4 54.6 14.2 51.6 15.8 48 Z"
      fill={GOWN}
      stroke={EDGE}
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M27 32 C25.4 39 23 46 21.4 53 M31.6 32.4 C33 40 34.6 46 36.4 53.4"
      stroke={FOLD}
      strokeWidth="1.6"
      strokeLinecap="round"
      fill="none"
    />
    <path d="M17 51.4 C24 54.4 33 54.6 40.8 51.2" stroke={GOLD} strokeWidth="2" strokeLinecap="round" fill="none" />
    <path d="M25.6 28 C28 29.6 30.6 29.6 32.8 28" stroke={GOLD} strokeWidth="1.6" strokeLinecap="round" fill="none" />
  </>
);

// Her head, seen a little from the side: two eyes, rosy puffed cheeks round the mouthpiece, golden curls, and the halo.
const head = (
  <>
    <circle cx="25.4" cy="16" r="9.6" fill={HAIR} />
    <circle cx="18.4" cy="21.4" r="3" fill={HAIR} />
    <circle cx="20.2" cy="25.4" r="2.5" fill={HAIR_DEEP} />
    <path
      d="M17.8 15.4 C18.8 17.4 18.8 19.8 17.6 21.8 M21.4 9.4 C19.8 11 19 13 19.2 15"
      stroke={HAIR_DEEP}
      strokeWidth="1.1"
      strokeLinecap="round"
      fill="none"
    />
    <circle data-face="the angel" cx="29.2" cy="18.8" r="8.2" fill={SKIN} />
    <path
      d="M21.4 15.6 Q22.4 10.6 26 11.8 Q28.2 8.8 31.4 10.8 Q35 9.6 36.8 14.4 Q33.4 12.8 30.8 14.2 Q27.8 12.8 25.2 15 Q23 14.2 21.4 15.6 Z"
      fill={HAIR}
    />
    <g className="angel-puff">
      <circle cx="35" cy="23.6" r="3" fill={CHEEK} />
      <circle cx="34.4" cy="23.2" r="1.5" fill={BLUSH} opacity="0.7" />
    </g>
    <circle cx="28" cy="23" r="1.6" fill={BLUSH} opacity="0.45" />
    <ellipse cx="37.6" cy="24.6" rx="1.1" ry="0.9" fill="#d9686a" />
    <circle data-eye="the angel" cx="30.8" cy="19.4" r="1.55" fill={INK} />
    <circle data-eye="the angel" cx="35.2" cy="18.9" r="1.4" fill={INK} />
    <circle cx="31.4" cy="18.8" r="0.45" fill={GOWN} />
    <circle cx="35.8" cy="18.3" r="0.4" fill={GOWN} />
    <g className="angel-brows">
      <path
        d="M29.2 16.6 Q30.8 15.6 32.2 16.4 M34.2 16.1 Q35.4 15.4 36.4 16.1"
        stroke={HAIR_DEEP}
        strokeWidth="0.9"
        strokeLinecap="round"
        fill="none"
      />
    </g>
    <g className="angel-halo">
      <ellipse cx="27.6" cy="5.8" rx="8" ry="2.4" fill="none" stroke={GOLD} strokeWidth="2.2" transform="rotate(-8 27.6 5.8)" />
      <ellipse
        cx="27.6"
        cy="5.8"
        rx="8"
        ry="2.4"
        fill="none"
        stroke="#fff3c4"
        strokeWidth="0.7"
        strokeDasharray="5 20"
        transform="rotate(-8 27.6 5.8)"
      />
    </g>
  </>
);

// A herald's trumpet, tilted up by `tilt` degrees, with its banner, and the two hands that hold it.
const trumpet = (tilt: number, banner: ReactNode, [nearHand, farHand]: [number, number]) => {
  const near = onTube(tilt, nearHand, 0.6);
  const far = onTube(tilt, farHand, 0.6);
  return (
    <>
      <path d={`M33.2 31.4 Q45 32.4 ${far.x} ${far.y}`} stroke={EDGE} strokeWidth="5.2" strokeLinecap="round" fill="none" />
      <path d={`M33.2 31.4 Q45 32.4 ${far.x} ${far.y}`} stroke={FOLD} strokeWidth="3.4" strokeLinecap="round" fill="none" />
      <circle cx={far.x} cy={far.y} r="1.9" fill={SKIN} stroke={EDGE} strokeWidth="0.7" />
      {banner}
      <g transform={`translate(${LIPS.x} ${LIPS.y}) rotate(${tilt})`} stroke={GOLD_DEEP} strokeWidth="0.7" strokeLinejoin="round">
        <rect x="-0.6" y="-1.6" width="2" height="3.2" rx="0.8" fill={GOLD} />
        <rect x="1" y="-1.1" width="17" height="2.2" fill={GOLD} />
        <path d="M17 -1.1 Q21 -1.6 23.8 -5.6 L23.8 5.6 Q21 1.6 17 1.1 Z" fill={GOLD} />
        <ellipse cx="23.8" cy="0" rx="1.1" ry="5.6" fill="#c8902a" />
      </g>
      <path d={`M29 32 Q40.6 34 ${near.x} ${near.y}`} stroke={EDGE} strokeWidth="5.4" strokeLinecap="round" fill="none" />
      <path d={`M29 32 Q40.6 34 ${near.x} ${near.y}`} stroke={GOWN} strokeWidth="3.6" strokeLinecap="round" fill="none" />
      <circle cx={near.x} cy={near.y} r="2" fill={SKIN} stroke={EDGE} strokeWidth="0.7" />
    </>
  );
};

// The banner hangs from the tube between `from` and `to` along it, `deep` long, with a swallowtail at its foot. What is on
// it is drawn from the middle of its top edge.
const banner = (tilt: number, from: number, to: number, deep: number, on: (x: number, y: number) => ReactNode) => {
  const [a, b] = [onTube(tilt, from, 1.1), onTube(tilt, to, 1.1)];
  const top = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const notch = { x: top.x, y: top.y + deep - 3 };
  return (
    <g>
      <path
        d={`M${a.x} ${a.y} L${b.x} ${b.y} L${b.x} ${b.y + deep} L${notch.x} ${notch.y} L${a.x} ${a.y + deep} Z`}
        fill={BANNER}
        stroke={GOLD_DEEP}
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
      <path d={`M${a.x + 0.9} ${a.y + 1.8} L${b.x - 0.9} ${b.y + 1.8}`} stroke={GOLD} strokeWidth="0.9" />
      {on(top.x, top.y)}
    </g>
  );
};

const PLAYING = -24;
const smallStar = (x: number, y: number) => (
  <path
    transform={`translate(${x} ${y}) scale(0.16) translate(-32 -32)`}
    d="M32 6 L39 24 L58 25 L43 37 L48 56 L32 45 L16 56 L21 37 L6 25 L25 24 Z"
    fill={GOLD}
  />
);
const playing = (notes: ReactNode) => (
  <>
    {wings}
    {toes}
    {gown}
    {head}
    {trumpet(
      PLAYING,
      banner(PLAYING, 7, 15, 9, (x, y) => smallStar(x, y + 4.4)),
      [8.6, 14.4],
    )}
    {notes}
  </>
);

// A quaver, at its head.
const note = (x: number, y: number, nth: number) => (
  <g className={`angel-note angel-note-${nth}`}>
    <g transform={`translate(${x} ${y})`} fill={GOLD} stroke={GOLD_DEEP} strokeWidth="0.5">
      <ellipse rx="1.9" ry="1.4" transform="rotate(-22)" />
      <path d="M1.5 -0.4 V-6.4 Q4 -5.4 4.4 -3.4 Q3.2 -4.4 1.9 -4.4" fill="none" strokeWidth="1" stroke={GOLD_DEEP} />
    </g>
  </g>
);

// By the maker's line, and on the link's picture: playing, with no notes, so that she reads small.
export const angel = playing(null);

// The one that crosses: notes rise from the bell as she plays. She flies a little lower in her box, to leave her halo
// room to hop.
export const heraldAngel = (
  <>
    {moves}
    <g transform="translate(0 2)">
      {playing(
        <>
          {note(45, 12.6, 1)}
          {note(50.4, 11.4, 2)}
          {note(55.2, 9.8, 3)}
        </>,
      )}
    </g>
  </>
);
