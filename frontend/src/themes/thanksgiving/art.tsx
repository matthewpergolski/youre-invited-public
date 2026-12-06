import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { dishArt } from "../../components/dishArt";
import { replyShown, type ShownReply } from "../../scene";

// A turkey who can read a calendar. He is in disguise this week: a new one on each walk, and a sign that says what he
// is. Each disguise is flawless until he opens his beak. A guest who replies is let in on it: beside "Thank you", and on
// his next walk, he comes as himself, with a pie and a suggestion. Behind the pumpkin in the corner, a smaller one is
// learning the trade.

const FEATHERS = ["#8c3a12", "#c45c12", "#f0c14a", "#e08a2e", "#a33b14", "#c45c12", "#8c3a12"];
const BROWN = "#6b3410";
const BROWN_DEEP = "#5a2c10";
const BEAK = "#f0c14a";
const WATTLE = "#c4232a";
const FOOT = "#e8a33a";
const CREAM = "#fffaf3";
const BOARD = "#fff5dd";
const BOARD_EDGE = "#6a3a12";
const INK = "#1a120c";
const WORDS = "#2a160c";
const PUMPKIN = "#e07a22";
const PUMPKIN_LIGHT = "#f0943a";
const PUMPKIN_DEEP = "#c45c12";
const PUMPKIN_MIDDLE = "#e8892f";
const STEM = "#6a8f3a";
const LEAF = "#7aa34a";
const COW = "#fbf6ea";
const PATCH = "#1f1a16";
const SNOUT = "#f4b9b0";
const HORN = "#e8d6ad";
const BELL = "#d4a017";
const HAT = "#3b3742";
const HAT_BRIM = "#2d2a33";

// The moves that belong to a drawing. The Scene's class `go` is on the one that walks. The corner moves for a person who
// did not ask for less motion. Its still picture is its first moment: a pumpkin, and some feathers behind it. When the
// pumpkin is knocked away, the small one is not on it.
const moves = (
  <style>{`.pumpkin.fly .thanksgiving-small, .pumpkin.fall .thanksgiving-small { display: none }
@media (prefers-reduced-motion: no-preference) {
.go .thanksgiving-leg { transform-origin: var(--hip); animation: thanksgiving-step 0.5s ease-in-out infinite }
.go .thanksgiving-far { animation-delay: -0.25s }
.go .thanksgiving-head { transform-origin: 46px 18px; animation: thanksgiving-look 9s linear both }
.go .thanksgiving-slip { transform-origin: 54px 26px; animation: thanksgiving-slip 9s linear both }
.go .thanksgiving-bell { transform-origin: 46px 30px; animation: thanksgiving-ring 0.5s ease-in-out infinite }
.thanksgiving-peek { animation: thanksgiving-peek 12s ease-in-out infinite }
}
@keyframes thanksgiving-step { 0%, 100% { transform: rotate(-16deg) } 50% { transform: rotate(16deg) } }
@keyframes thanksgiving-look { 0%, 48%, 58%, 100% { transform: none } 50%, 56% { transform: scaleX(-1) } }
@keyframes thanksgiving-slip { 0%, 26%, 40%, 100% { transform: none } 30%, 36% { transform: translateY(3px) rotate(-26deg) } }
@keyframes thanksgiving-ring { 0%, 100% { transform: rotate(-14deg) } 50% { transform: rotate(14deg) } }
@keyframes thanksgiving-peek { 0%, 70%, 94%, 100% { transform: none } 75%, 89% { transform: translateY(-21px) } }`}</style>
);

const tail = FEATHERS.map((colour, nth) => (
  // biome-ignore lint/suspicious/noArrayIndexKey: the fan is fixed
  <g key={nth} transform={`rotate(${-80 + nth * 17} 28 42)`}>
    <ellipse cx="28" cy="28" rx="6" ry="14" fill={colour} />
    <ellipse cx="28" cy="20" rx="3.4" ry="5" fill={CREAM} opacity="0.28" />
  </g>
));

const leg = (hip: string, far: boolean, line: string) => (
  <g className={far ? "thanksgiving-leg thanksgiving-far" : "thanksgiving-leg"} style={{ "--hip": hip } as CSSProperties}>
    <path d={line} stroke={FOOT} strokeWidth="2.4" strokeLinecap="round" fill="none" />
  </g>
);
const legs = (
  <>
    {leg("26px 52px", true, "M26 52 L25 60 M25 60 L21 62 M25 60 L29 62")}
    {leg("36px 52px", false, "M36 52 L38 60 M38 60 L34 62 M38 60 L43 62")}
  </>
);

const neck = (fill: string) => <path d="M36 38 C40 30 41 26 41 20 L50 20 C51 30 47 40 42 47 Z" fill={fill} />;
const beak = (
  <>
    <path d="M53 21 C56 22 56 28 53.5 29 C51 28 50.5 23 53 21 Z" fill={WATTLE} />
    <path d="M53 15 L63 19 L53 22 Z" fill={BEAK} />
  </>
);
const eye = (
  <>
    <circle cx="48.5" cy="15.5" r="3.4" fill={CREAM} />
    <circle cx="49.5" cy="15.5" r="1.8" fill={INK} />
  </>
);
const bareHead = (
  <>
    <circle cx="46" cy="18" r="8" fill={BROWN_DEEP} />
    {beak}
    {eye}
  </>
);
const bareTurkey = (
  <>
    {tail}
    {legs}
    <ellipse cx="31" cy="42" rx="15" ry="13" fill={BROWN} />
    {neck(BROWN_DEEP)}
  </>
);

const words = (text: string, y: number, size: number, length: number, fill = WORDS) => (
  <text
    x="31"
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
// What he says he is, on a board over his front. Its lines are set to a width, so that any phone's font fits.
const board = (lines: ReactNode, top = 31, height = 22) => (
  <g transform="rotate(-3 31 43)">
    <rect x="14.5" y={top} width="33" height={height} rx="1.6" fill={BOARD} stroke={BOARD_EDGE} strokeWidth="1.5" />
    {lines}
  </g>
);

const moustache = (
  <path
    d="M52.5 25 C49 24 46.5 26 44 29.5 C48.5 30 51.5 28.5 54 26.6 C56.5 28.5 59.5 30 64 29.5 C61.5 26 59 24 55.5 25 Z"
    fill={INK}
    stroke={CREAM}
    strokeWidth="0.5"
  />
);
const glasses = (
  <>
    <circle cx="48.5" cy="15.5" r="4.4" fill="none" stroke={INK} strokeWidth="1.5" />
    <path d="M43 15 L44.2 15" stroke={INK} strokeWidth="1.5" />
  </>
);
const fedora = (
  <g className="thanksgiving-hat">
    <g transform="rotate(-8 46 10)">
      <ellipse cx="46" cy="11" rx="11.5" ry="2.4" fill={HAT_BRIM} />
      <path d="M38.5 11 C38 3 40 1 46 2 C52 1 54 3 53.5 11 Z" fill={HAT} />
      <rect x="38.6" y="7.6" width="14.8" height="2.6" fill={WATTLE} />
    </g>
  </g>
);

// ---- The disguises ----

const inDisguiseHead = (
  <g className="thanksgiving-head">
    {bareHead}
    {glasses}
    {fedora}
    <g className="thanksgiving-slip">{moustache}</g>
  </g>
);
// Also the link's picture: he wears the disguise, and the "Goble! Goble!" beside him gives him away.
export const gentleman = (
  <>
    {bareTurkey}
    {inDisguiseHead}
  </>
);
export const notATurkey = (
  <>
    {bareTurkey}
    {inDisguiseHead}
    {board(
      <>
        {words("NOT A", 40.5, 7.6, 22)}
        {words("TURKEY", 49, 7.6, 28)}
      </>,
    )}
  </>
);

const pumpkinBody = (
  <>
    <ellipse cx="31" cy="41" rx="21" ry="16" fill={PUMPKIN} />
    <ellipse cx="20" cy="41" rx="9" ry="15" fill={PUMPKIN_LIGHT} />
    <ellipse cx="42" cy="41" rx="9" ry="15" fill={PUMPKIN_DEEP} />
    <ellipse cx="31" cy="41" rx="6" ry="15.8" fill={PUMPKIN_MIDDLE} />
    <path d="M29 25 C29 21 33 19 35 18" stroke={STEM} strokeWidth="2.6" fill="none" strokeLinecap="round" />
  </>
);
export const inAPumpkin = (
  <>
    {tail}
    {legs}
    {neck(BROWN_DEEP)}
    {pumpkinBody}
    <g className="thanksgiving-head">{bareHead}</g>
  </>
);
const justAPumpkin = (
  <>
    {inAPumpkin}
    {board(
      <>
        {words("JUST A", 40, 5.8, 20)}
        {words("PUMPKIN", 47, 6.4, 28)}
      </>,
      34,
      15,
    )}
  </>
);

const cowBody = (
  <>
    {tail}
    {legs}
    {neck(COW)}
    <ellipse cx="31" cy="42" rx="17" ry="14" fill={COW} stroke={WORDS} strokeWidth="0.8" />
    <path d="M18 36 C22 31 28 33 26 39 C24 44 17 42 18 36 Z M36 47 C40 44 45 47 42 51 C38 55 33 51 36 47 Z" fill={PATCH} />
    <g className="thanksgiving-bell">
      <rect x="43" y="30" width="6" height="6" rx="1" fill={BELL} stroke={BOARD_EDGE} strokeWidth="0.8" />
    </g>
  </>
);
const cowHead = (
  <g className="thanksgiving-head">
    <circle cx="46" cy="18" r="8" fill={COW} stroke={WORDS} strokeWidth="0.8" />
    <path
      d="M40 11 C37 7 38 4 40 3 C40 6 42 8 44 9.5 Z M50 10 C51 7 53 4 56 4 C55 7 54 9 53 11.5 Z"
      fill={HORN}
      stroke={BOARD_EDGE}
      strokeWidth="0.8"
    />
    <path d="M39 15 C35 13 33 15 33 17 C36 19 38 19 40 18 Z" fill={PATCH} />
    <path d="M53 15 L63 19 L53 22 Z" fill={BEAK} />
    <ellipse cx="55" cy="22" rx="6" ry="4.4" fill={SNOUT} stroke={WORDS} strokeWidth="0.7" />
    <circle cx="53" cy="22" r="0.9" fill={WORDS} />
    <circle cx="57" cy="22" r="0.9" fill={WORDS} />
    <circle cx="48.5" cy="15.5" r="3" fill={CREAM} stroke={WORDS} strokeWidth="0.5" />
    <circle cx="49.5" cy="15.5" r="1.7" fill={INK} />
  </g>
);
// At the card's foot and in what falls, too small for a sign to be read.
export const cow = (
  <>
    {cowBody}
    {cowHead}
  </>
);
const moo = (
  <>
    {cow}
    <g transform="rotate(-6 30 46)">{words("MOO.", 46.5, 10, 26, WATTLE)}</g>
  </>
);

// ---- As himself, with a pie ----

const pie = <g transform="translate(41 23) scale(0.38)">{dishArt("pumpkin pie")}</g>;
const withPie = (lines: ReactNode) => (
  <>
    {bareTurkey}
    <g className="thanksgiving-head">{bareHead}</g>
    <g transform="translate(25 43) scale(1.18) translate(-31 -43)">{board(lines)}</g>
    {pie}
  </>
);
export const tryThePie = withPie(
  <>
    {words("TRY THE", 40.5, 7, 28)}
    {words("PIE", 49.5, 9, 16, WATTLE)}
  </>,
);
export const savedYouASlice = withPie(
  <>
    {words("SAVED YOU", 40.5, 6, 29)}
    {words("A SLICE", 49, 7, 24, WATTLE)}
  </>,
);

// ---- The things he drops ----

export const lostMoustache = <g transform="translate(32 32) scale(2.7) translate(-54 -27)">{moustache}</g>;
const frames = (line: string, wide: number) => (
  <g fill="none" stroke={line} strokeWidth={wide}>
    <circle cx="20" cy="32" r="11" />
    <circle cx="44" cy="32" r="11" />
    <path d="M31 31 L33 31" />
  </g>
);
export const lostGlasses = (
  <>
    {frames(CREAM, 5.2)}
    {frames(INK, 3.4)}
  </>
);

// ---- The corner ----

const smallOne = (
  <g className="thanksgiving-small">
    {[-34, 0, 34].map((tilt, nth) => (
      <ellipse key={tilt} cx="20" cy="18" rx="3.8" ry="10" fill={FEATHERS[nth + 1]} transform={`rotate(${tilt} 20 32)`} />
    ))}
    <g transform="translate(47 38.5)">
      <g className="thanksgiving-peek">
        <circle r="5" fill={BROWN_DEEP} />
        <path d="M-5 -1 L-11 1.4 L-5 3 Z" fill={BEAK} />
        <circle cx="-2" cy="-1.6" r="2.3" fill={CREAM} />
        <circle cx="-2.7" cy="-1.6" r="1.2" fill={INK} />
        <path d="M-9 3 C-6.5 2.2 -4.2 3.2 -3 5 C-5 5.6 -7.5 5.2 -9 3 Z M-3 5 C-1.2 3.2 1 3 3 4 C1.6 5.8 -1 6 -3 5 Z" fill={INK} />
      </g>
    </g>
  </g>
);
export const cornerPumpkin = (
  <>
    {moves}
    {smallOne}
    <ellipse cx="32" cy="38" rx="20" ry="16" fill={PUMPKIN} />
    <ellipse cx="22" cy="38" rx="9" ry="15" fill={PUMPKIN_LIGHT} />
    <ellipse cx="42" cy="38" rx="9" ry="15" fill={PUMPKIN_DEEP} />
    <path d="M32 22 C33 14, 40 12, 42 8" stroke={STEM} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    <ellipse cx="36" cy="16" rx="7" ry="3.2" fill={LEAF} transform="rotate(-28 36 16)" />
  </>
);

// ---- Who crosses ----

const DISGUISES = [notATurkey, justAPumpkin, moo];
const REPLIED = { coming: tryThePie, "not coming": savedYouASlice };

// The Scene starts each walk again by its class, so the start of the walk's own animation is the one sign of a new
// walk. He changes then, off the screen at the left. A reply that he has not yet answered comes before the next disguise.
export function Crosser() {
  const here = useRef<SVGGElement>(null);
  const [look, setLook] = useState<ReactNode>(DISGUISES[0]);
  useEffect(() => {
    const walker = here.current?.closest(".strutter");
    if (!walker) return;
    let walks = 0;
    let answered: ShownReply = null;
    const walking = (event: Event) => {
      if (event.target !== walker) return;
      const reply = replyShown();
      if (reply && reply !== answered) setLook(REPLIED[reply]);
      else setLook(DISGUISES[walks++ % DISGUISES.length]);
      answered = reply;
    };
    walker.addEventListener("animationstart", walking);
    return () => walker.removeEventListener("animationstart", walking);
  }, []);
  return (
    <g ref={here}>
      {moves}
      {look}
    </g>
  );
}
