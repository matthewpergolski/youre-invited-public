import { type ReactNode, useEffect, useRef } from "react";
import { EachFrame, eye, type Gait, glint, legStep } from "../../drawing";

// Friends' get-together: a capybara walks along with a bird, a turtle, and a frog on its flat back. A mouse runs along
// behind them, and halfway across it runs up and hops on, as the bird scoots over to make room. In the opening flight
// the capybara swims across the clouds with its riders. Dice, pawns, playing cards, marshmallows, s'mores, paper
// lanterns, friendship bracelets, instant photos, and a frisbee fall. In the corner, a board game on a picnic blanket:
// its dice tumble and land on new numbers as the capybara reaches it. Beside "Thank you", everyone squeezes into one
// instant photo. No named game, no couch, no café, no drink, no cake: the host writes the words.

const FUCHSIA = "#c2287f";
const FUCHSIA_DEEP = "#7a1450";
const FUCHSIA_TEXT = "#8a1559";
const JADE = "#41d094";
const JADE_DEEP = "#13704a";
const COBALT = "#2a62c9";
const COBALT_DEEP = "#173a80";
const COBALT_TEXT = "#1f4a9e";
const SUN = "#ffc83d";
const SUN_DEEP = "#a8780a";
const CAPY = "#b07a4a";
const CAPY_FAR = "#8f5e34";
const CAPY_DEEP = "#4d2f16";
const CAPY_LIGHT = "#c99868";
const NOSE = "#2b1b10";
const BIRD = "#3d7ee0";
const BIRD_DEEP = "#1b3f80";
const BIRD_BELLY = "#ffe9a8";
const BEAK = "#ff9d1f";
const SHELL = "#2f9e8f";
const SHELL_DEEP = "#155a50";
const SHELL_LIGHT = "#8fdcc8";
const SKIN = "#c9d66a";
const SKIN_DEEP = "#5f6a1c";
const FROG = "#5fc93f";
const FROG_DEEP = "#2a6e17";
const FROG_BELLY = "#d9f5a0";
const MOUSE = "#b3b3c2";
const MOUSE_DEEP = "#4a4a5c";
const MOUSE_PINK = "#ff9ec4";
const SKY = "#a9dcff";
const GRASS = "#7fcf5a";
const GRASS_DEEP = "#3f8a2a";
const PHOTO_EDGE = "#9aa6b2";
const BOARD = "#fff3d6";
const BOARD_DEEP = "#8a6a2a";
const DIE = "#ffffff";
const DIE_SIDE = "#d9e2ea";
const DIE_TOP = "#eef3f7";
const DIE_DEEP = "#3a4250";
const MALLOW = "#fffaf2";
const MALLOW_DEEP = "#b8a890";
const TOAST = "#e0a060";
const CRACKER = "#d9a05b";
const CRACKER_DEEP = "#7a4e1e";
const CHOCOLATE = "#5a3420";
const CLOUD = "#e6f2ff";
const INK = "#2c2a33";
const WHITE = "#ffffff";

const r = (n: number) => +n.toFixed(2);

// The moves that belong to a drawing, not to the page. The names start with the look's, because a style inside an SVG
// reaches the whole page. Each drawing's still picture is its first moment, and each loop ends as it starts. A part
// that turns does so about a point on its own box (`fill-box`), so a group above it that is placed does not move it.
// - The crosser: the legs step as far as the capybara has walked, and the mouse's as far as it has run, set by
//   `stride` below, not by a style. The pass (9 s, the page's `go`) carries the two moves that happen once in it: the
//   mouse trails the group, runs up, and hops on (`gt-mouse`), and the bird scoots over first to make room
//   (`gt-scoot`). Its legs step as far as it scoots. Both moves are back where they began only once the pass has left
//   the screen. With no pass (less motion, or the opening flight), all five friends ride together.
// - In the opening flight (`.flight-mascot`) it crosses about three times as fast. Legs that stepped there would
//   flutter, so the capybara swims across the clouds: its legs paddle slowly, and the clouds splash at its feet.
// - The corner, in each 4 s: a pawn on the board hops on its square. The dice tumble once a pass, when the capybara
//   reaches the corner (`Tumbles` below): they hop and turn, and the faces change at the top of the hop.
// - Beside "Thank you": the bird hops on the capybara's head, and the frog waves.
// - Falling: the lantern sways on its string, and the photo's glint twinkles.
const moves = (
  <style>{`.gt-splash { opacity: 0 }
.flight-mascot .gt-splash { opacity: 1 }
.gt-face { opacity: 0 }
.gt-face.gt-now { opacity: 1 }
@media (prefers-reduced-motion: no-preference) {
.go .gt-mouse { animation: gt-mouse 9s linear both }
.go .gt-scoot { animation: gt-scoot 9s linear both }
.flight-mascot .gt-step { transform-box: fill-box; transform-origin: 40% 0%; animation: gt-paddle 0.6s ease-in-out infinite alternate }
.flight-mascot .gt-step-b { animation-delay: -0.6s }
.flight-mascot .gt-splash { animation: gt-splash 0.3s ease-in-out infinite alternate }
.gt-hop { animation: gt-hop 4s ease-in-out infinite }
.gt-tumble .gt-die-1 { transform-box: fill-box; transform-origin: 50% 50%; animation: gt-tumble-1 0.9s ease-in-out }
.gt-tumble .gt-die-2 { transform-box: fill-box; transform-origin: 50% 50%; animation: gt-tumble-2 0.9s ease-in-out }
.gt-tumble .gt-was { animation: gt-was 0.9s linear }
.gt-tumble .gt-now { animation: gt-now 0.9s linear }
.gt-bob { animation: gt-bob 2.4s ease-in-out infinite }
.gt-wave { transform-box: fill-box; transform-origin: 0% 100%; animation: gt-wave 1.2s ease-in-out infinite }
.gt-sway { transform-box: fill-box; transform-origin: 50% 0%; animation: gt-sway 3s ease-in-out infinite }
.gt-twinkle { transform-box: fill-box; transform-origin: 50% 50%; animation: gt-twinkle 1.8s ease-in-out infinite }
}
@keyframes gt-mouse { 0%, 40% { transform: translate(-22px, 42px) } 47% { transform: translate(-13px, 42px) } 48.2% { transform: translate(-11px, 24px) } 49.3% { transform: translate(-8px, 8px) } 50.4% { transform: translate(-5px, -3px) } 51.3% { transform: translate(-2px, -3px) } 52%, 98% { transform: translate(0px, 0px) } 98.5%, 100% { transform: translate(-22px, 42px) } }
@keyframes gt-scoot { 0%, 44% { transform: translate(-7.2px, 0px) } 48.6%, 98% { transform: translate(0px, 0px) } 98.5%, 100% { transform: translate(-7.2px, 0px) } }
@keyframes gt-paddle { from { transform: rotate(-16deg) } to { transform: rotate(16deg) } }
@keyframes gt-splash { from { transform: none } to { transform: translateX(-2px) } }
@keyframes gt-hop { 0%, 60%, 100% { transform: none } 70% { transform: translateY(-3px) } 80% { transform: none } }
@keyframes gt-tumble-1 { 20% { transform: translate(-1px, -7px) rotate(-40deg) } 40% { transform: translate(-1.5px, -9px) rotate(25deg) } 62% { transform: translate(-1px, -3px) rotate(-14deg) } 78% { transform: translate(0px, 0px) rotate(6deg) } }
@keyframes gt-tumble-2 { 20% { transform: translate(-1px, -8px) rotate(25deg) } 40% { transform: translate(-1.5px, -10px) rotate(-22deg) } 62% { transform: translate(-1px, -3px) rotate(10deg) } 78% { transform: translate(0px, 0px) rotate(-4deg) } }
@keyframes gt-was { 0.1%, 40% { opacity: 1 } 40.1% { opacity: 0 } }
@keyframes gt-now { 0.1%, 40% { opacity: 0 } 40.1% { opacity: 1 } }
@keyframes gt-bob { 0%, 50%, 100% { transform: none } 60% { transform: translateY(-2.4px) } 70% { transform: none } 78% { transform: translateY(-1.6px) } 86% { transform: none } }
@keyframes gt-wave { 0%, 100% { transform: none } 25% { transform: rotate(-22deg) } 75% { transform: rotate(10deg) } }
@keyframes gt-sway { 0%, 100% { transform: none } 30% { transform: rotate(-7deg) } 70% { transform: rotate(6deg) } }
@keyframes gt-twinkle { 0%, 100% { transform: scale(0.7); opacity: 0.6 } 50% { transform: scale(1.15); opacity: 1 } }`}</style>
);

// ---- Shapes the look draws more than once ----

// A limb or a stem: a round-ended stroke with an outline, from `d`.
const limb = (d: string, width: number, fill: string, edge: string) => (
  <>
    <path d={d} stroke={edge} strokeWidth={width + 1.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} stroke={fill} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </>
);

// A line of words, `length` wide about x.
const words = (text: string, x: number, y: number, size: number, length: number, fill: string) => (
  <text
    x={x}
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

// The pips of a die's face `n`, on a square `s` wide from (x, y).
const PIPS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [
    [0.27, 0.27],
    [0.73, 0.73],
  ],
  3: [
    [0.25, 0.25],
    [0.5, 0.5],
    [0.75, 0.75],
  ],
  4: [
    [0.27, 0.27],
    [0.73, 0.27],
    [0.27, 0.73],
    [0.73, 0.73],
  ],
  5: [
    [0.25, 0.25],
    [0.75, 0.25],
    [0.5, 0.5],
    [0.25, 0.75],
    [0.75, 0.75],
  ],
  6: [
    [0.27, 0.22],
    [0.73, 0.22],
    [0.27, 0.5],
    [0.73, 0.5],
    [0.27, 0.78],
    [0.73, 0.78],
  ],
};
const pips = (n: number, x: number, y: number, s: number, fill = DIE_DEEP) =>
  PIPS[n].map(([px, py]) => <circle key={`${px} ${py}`} cx={r(x + px * s)} cy={r(y + py * s)} r={r(s * 0.115)} fill={fill} />);

// A die seen a little from above and from its right: its front face, `s` wide from (x, y), its top, and its side.
const cube = (x: number, y: number, s: number) => {
  const d = s * 0.3;
  return (
    <>
      <path
        d={`M${x} ${y} L${r(x + d)} ${r(y - d)} H${r(x + s + d)} L${x + s} ${y} Z`}
        fill={DIE_TOP}
        stroke={DIE_DEEP}
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
      <path
        d={`M${x + s} ${y} L${r(x + s + d)} ${r(y - d)} V${r(y + s - d)} L${x + s} ${y + s} Z`}
        fill={DIE_SIDE}
        stroke={DIE_DEEP}
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
      <rect className="gt-die-face" x={x} y={y} width={s} height={s} rx={s * 0.12} fill={DIE} stroke={DIE_DEEP} strokeWidth="0.8" />
    </>
  );
};

// ---- The capybara and its friends: the crosser ----

// The crosser's box; the capybara's feet are on the ground at y 98. It is drawn in its own units, in which the ground
// is at y 98 too, and placed a little smaller in the box, so that the mouse has room to run behind it.
export const CAPYBARA_BOX = "0 0 100 100";
const PLACE = "translate(11.8 9.8) scale(0.9)";

// Its back is flat at y 56, from the rump (x 20) to the neck (x 64): the riders sit on it. A flat back, never a round
// one: a round brown back with friends on it would read as a turkey's tail on this Thanksgiving site.
const BACK = 56;
const GROUND = 98;

// The gaits (`legStep` in src/drawing.tsx): the capybara walks 26 in one step of its legs, the mouse 7, the bird 3.6.
// On the page's 9 s pass that is about 3 steps a second on a narrow phone and 6 on a computer's screen for the
// capybara: an easy walk. The mouse's legs are short, so they scurry.
const GAIT: Gait = { step: 26, lift: 3.4, top: 79, foot: GROUND };
const MOUSE_GAIT: Gait = { step: 7, lift: 1.4, top: 54.6, foot: BACK };
const BIRD_GAIT: Gait = { step: 3.6, lift: 1.2, top: 54.4, foot: BACK };

// The legs step as far as each one has gone. The capybara's and the mouse's feet are on the page's ground, so how far
// they have gone is where they are on the screen. The bird stands on the capybara, so how far it has gone is how far it
// has scooted along its back. Each frame of a crossing they are set by where the parts are on the screen
// (`EachFrame` in src/drawing.tsx). In the opening flight the legs paddle by their style, and step not at all. The
// mouse's legs step only while it runs on the ground: in its hop and on the capybara's back they rest.
const stride = (group: SVGGElement) => {
  const legs = (name: string) =>
    [...group.querySelectorAll<SVGGElement>(`.${name}`)].map((leg) => ({ leg, late: leg.classList.contains(`${name}-b`) ? 0.5 : 0 }));
  const capybara = legs("gt-step");
  const mouse = { at: group.querySelector(".gt-mouse") as SVGGElement, legs: legs("gt-mouse-step") };
  const bird = { at: group.querySelector(".gt-scoot") as SVGGElement, legs: legs("gt-bird-step") };
  const flying = group.closest(".flight-mascot") !== null;
  const set = (all: { leg: SVGGElement; late: number }[], walked: number, gait: Gait) => {
    for (const { leg, late } of all) leg.setAttribute("transform", legStep((((walked + late) % 1) + 1) % 1, gait));
  };
  return () => {
    const here = group.getScreenCTM();
    if (!here?.a || !group.ownerSVGElement?.getBoundingClientRect().height) return;
    if (!flying) set(capybara, here.e / here.a / GAIT.step, GAIT);
    const [ran, scooted] = [mouse.at.getScreenCTM(), bird.at.getScreenCTM()];
    if (ran && (ran.f - here.f) / here.a > (GROUND - BACK) / 2) set(mouse.legs, ran.e / here.a / MOUSE_GAIT.step, MOUSE_GAIT);
    else for (const { leg } of mouse.legs) leg.removeAttribute("transform");
    if (scooted) set(bird.legs, (scooted.e - here.e) / here.a / BIRD_GAIT.step, BIRD_GAIT);
  };
};

// A short, stout leg, its foot on the ground and its top hidden in the body; `pair`: which of the two it steps with
// (none in a still picture).
const capyLeg = (x: number, fur: string, pair?: "a" | "b") => (
  <g className={pair ? `gt-step gt-step-${pair}` : undefined}>
    <rect x={x - 3.4} y="79" width="6.8" height="17.4" rx="3" fill={fur} stroke={CAPY_DEEP} strokeWidth="1" />
    <ellipse className="gt-foot" cx={x + 1.2} cy="96.6" rx="4" ry="1.4" fill={CAPY_DEEP} />
  </g>
);

// The body: a long, deep barrel with a flat back, a round rump, a deep chest, and no tail; the legs show short below it.
const CAPY_BODY =
  "M20 56 H64 C70 56 74 59 75 64 C76.4 71 75.4 80 70.6 84.6 C66.6 88 60 88.8 54 88.8 H32 C24 88.8 16.8 86 15.4 78.4 C14 71 14.4 63 16 60 C17 57.6 18.4 56 20 56 Z";

// The head seen from the side, facing right, as a capybara's reads even small: a long box, flat on top and blunt at
// the front, nearly twice as long as it is deep; small round ears high at its back; a small eye high and set back; the
// nostrils on the top corner of the snout; and a straight mouth, with no smile. A round head with a round nose at its
// tip and a smile reads as a bear's. The top is flat at y 46, where the bird stands in the photo.
const capyHead = (
  <>
    <circle cx="70.4" cy="45.4" r="1.7" fill={CAPY_FAR} stroke={CAPY_DEEP} strokeWidth="0.9" />
    <circle cx="67.8" cy="46.2" r="1.9" fill={CAPY} stroke={CAPY_DEEP} strokeWidth="0.9" />
    <path
      className="gt-head"
      d="M62.4 60 C62.2 52 63.8 46.2 69.6 45.8 L89.6 46.4 C93.4 46.6 96 48.2 96.2 51.6 L96.4 61.6 C96.4 64.8 94.4 66.8 91 67 L73.6 67.6 C67 67.8 62.6 65 62.4 60 Z"
      fill={CAPY}
      stroke={CAPY_DEEP}
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path d="M96 62.4 H89.6" stroke={CAPY_DEEP} strokeWidth="0.8" strokeLinecap="round" />
    <path
      d="M90.6 48 C92.6 47.2 95.2 47.6 95.8 49.4 C96.2 51 95.2 52.4 93.4 52.4 C91.6 52.4 90.4 51.6 90.2 50.2 C90.1 49.2 90.1 48.4 90.6 48 Z"
      fill={NOSE}
    />
    {eye(75.4, 50.6, 1.4)}
  </>
);

// A songbird, standing on the line y 56 at x `cx`, facing right: a round body, a belly, a wing, a small tail that
// points back, and its beak; `steps`: whether its legs step (on the walker).
const bird = (cx: number, steps: boolean) => (
  <>
    {[cx - 1.1, cx + 1.1].map((x, nth) => (
      <g key={x} className={steps ? `gt-bird-step${nth ? " gt-bird-step-b" : ""}` : undefined}>
        <path d={`M${r(x)} 54.4 V55.6 M${r(x - 0.5)} 55.6 H${r(x + 1.3)}`} stroke={BEAK} strokeWidth="0.8" strokeLinecap="round" />
      </g>
    ))}
    <path
      d={`M${r(cx - 3.4)} 50.6 L${r(cx - 7.6)} 48.2 L${r(cx - 7.2)} 51 Z`}
      fill={BIRD}
      stroke={BIRD_DEEP}
      strokeWidth="0.7"
      strokeLinejoin="round"
    />
    <circle className="gt-bird" cx={cx} cy="51" r="4.2" fill={BIRD} stroke={BIRD_DEEP} strokeWidth="0.8" />
    <path
      d={`M${r(cx + 0.4)} 54.9 C${r(cx + 3.6)} 54.6 ${r(cx + 4.4)} 52 ${r(cx + 3.8)} 50.4 C${r(cx + 2)} 51.8 ${r(cx + 0.6)} 53 ${r(cx + 0.4)} 54.9 Z`}
      fill={BIRD_BELLY}
    />
    <path
      d={`M${r(cx - 2.8)} 50.8 C${r(cx - 1.4)} 49.2 ${r(cx + 0.6)} 50 ${r(cx + 0.4)} 52.4 C${r(cx - 1)} 53 ${r(cx - 2.4)} 52.4 ${r(cx - 2.8)} 50.8 Z`}
      fill={BIRD_DEEP}
    />
    <path
      d={`M${r(cx + 3.6)} 49.4 L${r(cx + 6.4)} 50.2 L${r(cx + 3.7)} 51.2 Z`}
      fill={BEAK}
      stroke={SUN_DEEP}
      strokeWidth="0.4"
      strokeLinejoin="round"
    />
    {eye(cx + 1.8, 49.2, 0.9)}
  </>
);

// A small turtle sitting on the line y 56, from x 33 to 53, facing right: a low teal shell with its plates, its head
// up out of it, and its feet. Teal, not brown, and low: it is a shell, not a fan.
const turtle = (
  <>
    <ellipse cx="34.8" cy="56" rx="1.7" ry="0.9" fill={SKIN} stroke={SKIN_DEEP} strokeWidth="0.5" />
    <ellipse cx="47.2" cy="56" rx="1.7" ry="0.9" fill={SKIN} stroke={SKIN_DEEP} strokeWidth="0.5" />
    {limb("M47.6 54 L50.4 52.4", 2.2, SKIN, SKIN_DEEP)}
    <ellipse cx="51.4" cy="52" rx="2.4" ry="2" fill={SKIN} stroke={SKIN_DEEP} strokeWidth="0.7" />
    <circle cx="52.4" cy="51.4" r="0.6" fill={INK} />
    <path
      className="gt-shell"
      d="M33 55.6 C33.4 51 36.8 48.2 41 48.2 C45.2 48.2 48.6 51 49 55.6 Z"
      fill={SHELL}
      stroke={SHELL_DEEP}
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
    <path d="M38.6 53.2 L39.6 51 H42.4 L43.4 53.2 L42.4 54.8 H39.6 Z" fill={SHELL_LIGHT} stroke={SHELL_DEEP} strokeWidth="0.5" />
    <path
      d="M39.6 51 L38.4 49.4 M42.4 51 L43.6 49.4 M38.6 53.2 H35.4 M43.4 53.2 H46.6"
      stroke={SHELL_DEEP}
      strokeWidth="0.5"
      strokeLinecap="round"
    />
    <rect x="32.4" y="54.8" width="17.2" height="1.6" rx="0.8" fill={SHELL_DEEP} />
  </>
);

// A frog sitting on the line y 56 at x `cx`: its haunch, its round body and pale belly, its two eyes up on top, a
// smile, and a front leg.
const frog = (cx: number) => (
  <>
    <ellipse cx={cx - 3.4} cy="54.4" rx="3" ry="1.8" fill={FROG} stroke={FROG_DEEP} strokeWidth="0.7" />
    <ellipse className="gt-frog" cx={cx} cy="51.8" rx="5" ry="4.2" fill={FROG} stroke={FROG_DEEP} strokeWidth="0.8" />
    <ellipse cx={cx + 1.4} cy="53" rx="2.8" ry="2.4" fill={FROG_BELLY} />
    {[
      [cx - 2, 47.8],
      [cx + 2.2, 47.4],
    ].map(([x, y]) => (
      <g key={x}>
        <circle cx={x} cy={y} r="2.2" fill={FROG} stroke={FROG_DEEP} strokeWidth="0.7" />
        <circle cx={x + 0.2} cy={y - 0.1} r="1.4" fill={WHITE} />
        <circle cx={x + 0.5} cy={y - 0.1} r="0.75" fill={INK} />
      </g>
    ))}
    <path d={`M${cx - 0.4} 51.2 Q${cx + 2} 52.8 ${cx + 4.2} 50.8`} stroke={FROG_DEEP} strokeWidth="0.6" fill="none" strokeLinecap="round" />
    {limb(`M${cx + 2.6} 53.4 L${cx + 3.6} 55.6`, 1.2, FROG, FROG_DEEP)}
  </>
);

// A mouse standing on the line y 56 at x `cx`, facing right: a round grey body, a head with big pink ears, a pink nose,
// a long tail, and two legs; `steps`: whether its legs step (on the walker).
const mouse = (cx: number, steps: boolean) => (
  <>
    <path
      d={`M${r(cx - 3.8)} 53.6 C${r(cx - 7)} 53.4 ${r(cx - 8.8)} 51.2 ${r(cx - 7.8)} 48.6`}
      stroke={MOUSE_PINK}
      strokeWidth="0.8"
      fill="none"
      strokeLinecap="round"
    />
    {[cx - 2, cx + 2.4].map((x, nth) => (
      <g key={x} className={steps ? `gt-mouse-step${nth ? " gt-mouse-step-b" : ""}` : undefined}>
        <rect x={r(x - 0.6)} y="54.6" width="1.2" height="1" fill={MOUSE_DEEP} />
        <ellipse className="gt-mouse-foot" cx={r(x + 0.4)} cy="55.5" rx="1.1" ry="0.5" fill={MOUSE_PINK} />
      </g>
    ))}
    <ellipse className="gt-mouse-body" cx={cx} cy="52.6" rx="4.2" ry="2.9" fill={MOUSE} stroke={MOUSE_DEEP} strokeWidth="0.7" />
    <circle cx={cx + 3.2} cy="48.8" r="1.9" fill={MOUSE} stroke={MOUSE_DEEP} strokeWidth="0.6" />
    <circle cx={cx + 3.2} cy="48.8" r="1.1" fill={MOUSE_PINK} />
    <path
      d={`M${r(cx + 2.2)} 51.2 C${r(cx + 3.4)} 49.4 ${r(cx + 5.6)} 49.6 ${r(cx + 7.4)} 51.6 C${r(cx + 5.6)} 53 ${r(cx + 3.6)} 53.4 ${r(cx + 2.2)} 51.2 Z`}
      fill={MOUSE}
      stroke={MOUSE_DEEP}
      strokeWidth="0.6"
      strokeLinejoin="round"
    />
    <circle cx={cx + 7.4} cy="51.6" r="0.6" fill={MOUSE_PINK} />
    <circle cx={cx + 4.6} cy="50.8" r="0.55" fill={INK} />
  </>
);

// The bird stands at x 31 when it has made room, and the mouse at x 19. Before the mouse comes, the bird is two of its
// steps further back (`gt-scoot`), so it stands on both feet at each end of its scoot; and the mouse runs behind on the
// ground (`gt-mouse`).
const BIRD_AT = 31;
const MOUSE_AT = 19;

// The capybara and its riders, in its own units: the far legs behind the body, the near legs in front of it, the head,
// then the riders on its back from the rump to the neck. `moving`: on the walker, where the legs step and the bird and
// the mouse move with the pass.
const friends = (moving: boolean) => (
  <>
    {capyLeg(25, CAPY_FAR, moving ? "a" : undefined)}
    {capyLeg(58, CAPY_FAR, moving ? "b" : undefined)}
    <path className="gt-body" d={CAPY_BODY} fill={CAPY} stroke={CAPY_DEEP} strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M28 82 C38 86 54 86.4 66 82" stroke={CAPY_LIGHT} strokeWidth="2.2" fill="none" strokeLinecap="round" />
    <path d="M30 64 l2 -2.6 M40 66 l2 -2.6 M50 64 l2 -2.6" stroke={CAPY_FAR} strokeWidth="0.9" strokeLinecap="round" />
    {capyLeg(32, CAPY, moving ? "b" : undefined)}
    {capyLeg(65, CAPY, moving ? "a" : undefined)}
    {capyHead}
    <g className={moving ? "gt-scoot" : undefined}>{bird(BIRD_AT, moving)}</g>
    <g className="gt-turtle" transform="translate(1.6 0)">
      {turtle}
    </g>
    <g className="gt-frog-sits">{frog(62)}</g>
    <g className={moving ? "gt-mouse" : undefined}>{mouse(MOUSE_AT, moving)}</g>
  </>
);

// In the opening flight the clouds splash at its feet as it swims.
const splash = (
  <g className="gt-splash">
    <path
      d="M14 95.6 q2.4 -2.2 4.8 0 t4.8 0 M48 95.8 q2.4 -2.2 4.8 0 t4.8 0 M70 95.8 q2.4 -2.2 4.8 0"
      stroke={CLOUD}
      strokeWidth="1.6"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M4 92 H10 M2 96 H8" stroke={CLOUD} strokeWidth="1.3" strokeLinecap="round" />
  </g>
);

export const capybara = (
  <>
    {moves}
    <g className="gt-placed" transform={PLACE}>
      <EachFrame frame={stride}>{friends(true)}</EachFrame>
      {splash}
    </g>
  </>
);

// ---- A board game on a picnic blanket: the corner ----

// The blanket, seen from above at a slant, from its far edge (y 30) to its near edge (y 63): checked in jade and white.
// Each band is cut from the blanket's own four corners, so every check stays inside it.
const FAR = { left: 7, right: 57, y: 30 };
const NEAR = { left: 0.5, right: 63.5, y: 63 };
const along = (share: number, depth: number) => {
  const left = FAR.left + (NEAR.left - FAR.left) * depth;
  const right = FAR.right + (NEAR.right - FAR.right) * depth;
  return `${r(left + (right - left) * share)} ${r(FAR.y + (NEAR.y - FAR.y) * depth)}`;
};
const band = (from: [number, number], to: [number, number], across: boolean) => {
  const [a, b] = from;
  const [c, d] = to;
  return across
    ? `M${along(0, a)} L${along(1, a)} L${along(1, b)} L${along(0, b)} Z`
    : `M${along(c, 0)} L${along(d, 0)} L${along(d, 1)} L${along(c, 1)} Z`;
};
const COLUMNS = 7;
const ROWS = 4;
const blanket = (
  <>
    <path className="gt-blanket" d={`M${along(0, 0)} L${along(1, 0)} L${along(1, 1)} L${along(0, 1)} Z`} fill={WHITE} />
    {[
      ...Array.from({ length: COLUMNS }, (_, nth) => (nth % 2 ? "" : band([0, 0], [nth / COLUMNS, (nth + 1) / COLUMNS], false))),
      ...Array.from({ length: ROWS }, (_, nth) => (nth % 2 ? "" : band([nth / ROWS, (nth + 1) / ROWS], [0, 0], true))),
    ]
      .filter(Boolean)
      .map((d) => (
        <path key={d} d={d} fill={JADE} opacity="0.55" />
      ))}
    <path
      d={`M${along(0, 0)} L${along(1, 0)} L${along(1, 1)} L${along(0, 1)} Z`}
      fill="none"
      stroke={JADE_DEEP}
      strokeWidth="1"
      strokeLinejoin="round"
    />
  </>
);

// The board, on the blanket at a slant: a cream square with a path of coloured squares round its edge, and two pawns on
// it. One pawn hops on its square.
const SQUARES = [FUCHSIA, SUN, COBALT, JADE];
const boardAt = (x: number, y: number, w: number, h: number) => {
  const slant = 3;
  const corner = (sx: number, sy: number) => `${r(x + slant * (1 - sy) + sx * (w - 2 * slant * (1 - sy)))} ${r(y + sy * h)}`;
  const cell = (sx: number, sy: number, size: number) =>
    `M${corner(sx, sy)} L${corner(sx + size, sy)} L${corner(sx + size, sy + size)} L${corner(sx, sy + size)} Z`;
  const cells: ReactNode[] = [];
  const size = 1 / 5;
  let nth = 0;
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 5; j++) {
      if (i > 0 && i < 4 && j > 0 && j < 4) continue;
      cells.push(<path key={`${i} ${j}`} d={cell(i * size + 0.02, j * size + 0.02, size - 0.04)} fill={SQUARES[nth++ % SQUARES.length]} />);
    }
  return (
    <>
      <path d={`M${corner(0, 1)} L${corner(1, 1)} L${r(x + w)} ${r(y + h + 2.2)} L${x} ${r(y + h + 2.2)} Z`} fill={BOARD_DEEP} />
      <path
        className="gt-board"
        d={`M${corner(0, 0)} L${corner(1, 0)} L${corner(1, 1)} L${corner(0, 1)} Z`}
        fill={BOARD}
        stroke={BOARD_DEEP}
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
      {cells}
    </>
  );
};

// A pawn standing with its foot at (x, y): a cone, a collar, and a round head.
const pawn = (x: number, y: number, fill: string, edge: string, s = 1) => (
  <>
    <path
      d={`M${r(x - 3 * s)} ${y} C${r(x - 2.6 * s)} ${r(y - 3 * s)} ${r(x - 1.2 * s)} ${r(y - 5 * s)} ${r(x - 1.2 * s)} ${r(y - 6.4 * s)} H${r(x + 1.2 * s)} C${r(x + 1.2 * s)} ${r(y - 5 * s)} ${r(x + 2.6 * s)} ${r(y - 3 * s)} ${r(x + 3 * s)} ${y} Z`}
      fill={fill}
      stroke={edge}
      strokeWidth={0.7 * s}
      strokeLinejoin="round"
    />
    <rect
      x={r(x - 1.9 * s)}
      y={r(y - 7.2 * s)}
      width={r(3.8 * s)}
      height={r(1.2 * s)}
      rx={r(0.6 * s)}
      fill={fill}
      stroke={edge}
      strokeWidth={0.6 * s}
    />
    <circle cx={x} cy={r(y - 9.2 * s)} r={r(2.3 * s)} fill={fill} stroke={edge} strokeWidth={0.7 * s} />
    <circle cx={r(x - 0.7 * s)} cy={r(y - 9.9 * s)} r={r(0.6 * s)} fill={WHITE} opacity="0.8" />
  </>
);

// What the two dice show, a throw at a time: each pass of the capybara is the next throw, round the list again.
export const THROWS: [number, number][] = [
  [5, 3],
  [2, 6],
  [6, 4],
  [3, 1],
  [4, 4],
  [1, 5],
];

// A die that can show any face: each face is drawn, and the one it shows has `gt-now`.
const DICE_AT: [number, number][] = [
  [35.4, 39.6],
  [47.6, 45],
];
const DIE_SIZE = 11;
const die = (nth: 0 | 1) => {
  const [x, y] = DICE_AT[nth];
  return (
    <g className={`gt-die gt-die-${nth + 1}`}>
      {cube(x, y, DIE_SIZE)}
      {[1, 2, 3, 4, 5, 6].map((face) => (
        <g key={face} className={`gt-face gt-face-${face}${face === THROWS[0][nth] ? " gt-now" : ""}`} data-face={face}>
          {pips(face, x, y, DIE_SIZE)}
        </g>
      ))}
    </g>
  );
};

// The dice tumble when the capybara reaches the corner: when the right edge of its drawing has come a third of the way
// into the corner, as a pass that bumps the corner meets it (scene.ts). Not by the clock of the pass: the pass takes
// 9 s on every screen, so it reaches the corner at another moment on a phone and on a computer. The corner looks for
// it in each frame of a pass, from the moment the pass starts until it reaches the corner, or the pass ends or is stopped
// (less motion asked for in the middle of it). Each time, the dice show the next throw: the face each shows now leaves
// at the top of the hop (`gt-was`), and the new one comes (`gt-now`). With less motion there is no pass, and the dice
// keep their faces.
function Tumbles({ children }: { children: ReactNode }) {
  const here = useRef<SVGGElement>(null);
  useEffect(() => {
    const dice = here.current;
    const corner = dice?.ownerSVGElement;
    const walker = corner?.parentElement?.querySelector<HTMLElement>(".strutter");
    if (!dice || !corner || !walker) return;
    let frame = 0;
    let thrown = 0;
    const tumble = () => {
      thrown += 1;
      const faces = THROWS[thrown % THROWS.length];
      for (const [nth, one] of [...dice.querySelectorAll(".gt-die")].entries()) {
        for (const face of one.querySelectorAll(".gt-was")) face.classList.remove("gt-was");
        one.querySelector(".gt-now")?.classList.replace("gt-now", "gt-was");
        const next = one.querySelector(`.gt-face-${faces[nth]}`);
        next?.classList.remove("gt-was");
        next?.classList.add("gt-now");
      }
      dice.classList.remove("gt-tumble");
      void dice.getBoundingClientRect();
      dice.classList.add("gt-tumble");
    };
    const look = () => {
      const [at, by] = [corner.getBoundingClientRect(), (walker.querySelector("svg") ?? walker).getBoundingClientRect()];
      if (by.right >= at.left + at.width / 3 && by.left <= at.right) {
        frame = 0;
        tumble();
      } else frame = requestAnimationFrame(look);
    };
    const start = (event: AnimationEvent) => {
      if (event.target !== walker || event.animationName !== "strut") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(look);
    };
    const end = (event: AnimationEvent) => {
      if (event.target === walker) cancelAnimationFrame(frame);
    };
    walker.addEventListener("animationstart", start);
    walker.addEventListener("animationend", end);
    walker.addEventListener("animationcancel", end);
    if (walker.getAnimations().some((move) => move.playState === "running")) frame = requestAnimationFrame(look);
    return () => {
      walker.removeEventListener("animationstart", start);
      walker.removeEventListener("animationend", end);
      walker.removeEventListener("animationcancel", end);
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <g ref={here} className="gt-dice">
      {children}
    </g>
  );
}

export const picnicGame = (
  <>
    {moves}
    {blanket}
    {boardAt(3, 34, 31, 17)}
    <g className="gt-pawn">{pawn(11.6, 41.4, COBALT, COBALT_DEEP, 0.85)}</g>
    <g className="gt-pawn gt-hop">{pawn(26.8, 49.4, FUCHSIA, FUCHSIA_DEEP, 0.85)}</g>
    <Tumbles>
      {die(0)}
      {die(1)}
    </Tumbles>
  </>
);

// ---- Everyone in one instant photo: beside "Thank you" ----

// An instant photo, nearly as wide as the drawing: a white frame with a wide strip at its foot, and the picture in its
// window, from (4, 4), 56 wide and `tall` high. The friends squeeze in: the capybara fills it, the bird on its head,
// the mouse on its back, the turtle and the frog in front. The picture is drawn on a grid of its own, 38 high from
// y 6 to 44 and centred on x 32, and fitted to the window by its foot. The frame is painted last, round the window, so
// whoever is too wide for the window is cut by it; nothing is drawn past the frame's outer edge. `bob`, `wave`, `pop`:
// the classes of the bird, the frog's waving arm, and the mouse: the page's moves, or the email picture's. The arm is
// drawn where it is in the whole drawing, with no group above it placed, so that it turns on its own shoulder.
const WINDOW = { x: 4, y: 4, width: 56 };
const FRAME = "M2.6 1 H61.4 A1.6 1.6 0 0 1 63 2.6 V61.4 A1.6 1.6 0 0 1 61.4 63 H2.6 A1.6 1.6 0 0 1 1 61.4 V2.6 A1.6 1.6 0 0 1 2.6 1 Z";
const photo = (tall: number, bob?: string, wave?: string, pop?: string, caption?: ReactNode) => {
  const bottom = WINDOW.y + tall;
  const s = tall / 38;
  const fitted = (x: number, y: number) => `${r(32 + s * (x - 32))} ${r(bottom + s * (y - 44))}`;
  return (
    <>
      <rect className="gt-sky" x={WINDOW.x} y={WINDOW.y} width={WINDOW.width} height={tall} fill={SKY} />
      <g transform={`translate(32 ${bottom}) scale(${r(s)}) translate(-32 -44)`}>
        <path d="M8.6 38 C20 35.6 40 35.6 55.4 38 V48 H8.6 Z" fill={GRASS} stroke={GRASS_DEEP} strokeWidth="0.6" />
        <path
          className="gt-photo-body"
          d="M8.6 48 V36 C9 29 11 25.2 15 25.2 H36 C40 25.2 43 29 45 34 C46.4 37.6 47 42 47 48 Z"
          fill={CAPY}
          stroke={CAPY_DEEP}
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <g transform="translate(-30.2 -22.7) scale(0.86)">{capyHead}</g>
        <g className={pop}>
          <g transform="translate(-1.55 -28.2) scale(0.95)">{mouse(MOUSE_AT, false)}</g>
        </g>
        <g className={bob}>
          <g transform="translate(7.45 -36.4) scale(0.95)">{bird(BIRD_AT, false)}</g>
        </g>
        <g transform="translate(-13.3 1.65) scale(0.75)">{turtle}</g>
        <g transform="translate(-9.95 -8.9) scale(0.95)">{frog(61)}</g>
      </g>
      <g className={wave}>{limb(`M${fitted(51.8, 39.6)} L${fitted(53.4, 36.4)}`, r(1.3 * s), FROG, FROG_DEEP)}</g>
      <path
        className="gt-photo"
        d={`${FRAME} M${WINDOW.x} ${WINDOW.y} V${bottom} H${WINDOW.x + WINDOW.width} V${WINDOW.y} Z`}
        fill={WHITE}
        fillRule="evenodd"
        stroke={PHOTO_EDGE}
        strokeWidth="0.8"
      />
      {caption}
    </>
  );
};

// Beside "Thank you": the window fills the frame but for its strip.
export const photoThanks = (
  <>
    {moves}
    {photo(46, "gt-bob", "gt-wave")}
  </>
);

// After a reply: the same photo, with a shorter window, and what the reply means written on its strip.
const captioned = (top: string, topLength: number, bottom: string, bottomLength: number, ink: string) => (
  <>
    {moves}
    {photo(
      37,
      "gt-bob",
      "gt-wave",
      undefined,
      <g className="gt-caption">
        {words(top, 32, 50.4, 8.4, topLength, ink)}
        {words(bottom, 32, 59.4, 8.4, bottomLength, ink)}
      </g>,
    )}
  </>
);
export const seeYouThere = captioned("SEE YOU", 36, "THERE!", 32, FUCHSIA_TEXT);
export const missYou = captioned("MISS", 22, "YOU!", 22, COBALT_TEXT);

// ---- The link's picture and the email's: the same photo ----

// Drawn with no style, and its moving parts named for the email (index.tsx): the bird hops on the capybara's head, the
// mouse pops up on its back, and the frog waves. Each part that turns is drawn where no group above it is placed.
export const photoPicture = photo(46, "gt-pic-bird", "gt-pic-arm", "gt-pic-mouse");

// ---- What falls ----

// One die, turned.
export const oneDie = (
  <g transform="rotate(-14 32 32)">
    {cube(14, 22, 30)}
    {pips(5, 14, 22, 30)}
  </g>
);

// A pawn, tipped over a little as it falls.
export const fallingPawn = <g transform="rotate(16 32 32)">{pawn(32, 56, FUCHSIA, FUCHSIA_DEEP, 4.4)}</g>;

// A playing card with a plain suit: a diamond, or a club, in each corner small and in its middle large.
const diamond = (x: number, y: number, s: number) =>
  `M${x} ${r(y - s)} L${r(x + s * 0.7)} ${y} L${x} ${r(y + s)} L${r(x - s * 0.7)} ${y} Z`;
const club = (x: number, y: number, s: number, fill: string) => (
  <>
    <circle cx={x} cy={r(y - s * 0.55)} r={r(s * 0.42)} fill={fill} />
    <circle cx={r(x - s * 0.5)} cy={r(y + s * 0.1)} r={r(s * 0.42)} fill={fill} />
    <circle cx={r(x + s * 0.5)} cy={r(y + s * 0.1)} r={r(s * 0.42)} fill={fill} />
    <path d={`M${x} ${y} L${r(x - s * 0.35)} ${r(y + s * 0.9)} H${r(x + s * 0.35)} Z`} fill={fill} />
  </>
);
const card = (deg: number, suit: (x: number, y: number, s: number) => ReactNode) => (
  <g transform={`rotate(${deg} 32 32)`}>
    <rect x="15" y="6" width="34" height="50" rx="4" fill={WHITE} stroke={DIE_DEEP} strokeWidth="1.3" />
    {suit(32, 31, 11)}
    {suit(21.4, 15, 3.6)}
    {suit(42.6, 47, 3.6)}
  </g>
);
export const cardDiamond = card(-12, (x, y, s) => <path d={diamond(x, y, s)} fill={FUCHSIA} />);
export const cardClub = card(10, (x, y, s) => club(x, y, s, COBALT_DEEP));

// A marshmallow, and one toasted on a stick.
export const marshmallow = (
  <g transform="rotate(-18 32 32)">
    <path d="M16 24 V42 C16 47 48 47 48 42 V24 Z" fill={MALLOW} stroke={MALLOW_DEEP} strokeWidth="1.3" />
    <ellipse cx="32" cy="24" rx="16" ry="5" fill={WHITE} stroke={MALLOW_DEEP} strokeWidth="1.3" />
  </g>
);

// A s'more: two crackers, the chocolate, and a marshmallow squeezed out between them.
const smore = (deg: number, s = 1) => (
  <g transform={`rotate(${deg} 32 32) translate(32 32) scale(${s}) translate(-32 -32)`}>
    <rect x="10" y="38" width="44" height="10" rx="2" fill={CRACKER} stroke={CRACKER_DEEP} strokeWidth="1.2" />
    <path d="M12 38 C12 31 52 31 52 38 Z" fill={MALLOW} stroke={MALLOW_DEEP} strokeWidth="1.1" />
    <path d="M14 33.6 H50" stroke={TOAST} strokeWidth="1.6" strokeLinecap="round" />
    <rect x="12" y="27" width="40" height="5" rx="1" fill={CHOCOLATE} />
    <rect x="10" y="17" width="44" height="10" rx="2" fill={CRACKER} stroke={CRACKER_DEEP} strokeWidth="1.2" />
    {[18, 26, 34, 42, 50].map((x) => (
      <circle key={x} cx={x - 2} cy="22" r="1" fill={CRACKER_DEEP} />
    ))}
  </g>
);
export const smoreFalling = smore(8);

// A paper lantern on its string, that sways.
export const lantern = (
  <g className="gt-sway">
    <path d="M32 2 V12" stroke={DIE_DEEP} strokeWidth="1.2" />
    <rect x="26" y="11" width="12" height="4" rx="1" fill={COBALT_DEEP} />
    <ellipse cx="32" cy="34" rx="18" ry="20" fill={SUN} stroke={SUN_DEEP} strokeWidth="1.3" />
    <path d="M32 14 C22 20 22 48 32 54 M32 14 C42 20 42 48 32 54 M14.6 34 H49.4" stroke={SUN_DEEP} strokeWidth="1" fill="none" />
    <rect x="26" y="53" width="12" height="4" rx="1" fill={COBALT_DEEP} />
    <path d="M32 57 V62" stroke={FUCHSIA} strokeWidth="1.6" strokeLinecap="round" />
  </g>
);

// A friendship bracelet: a ring of beads in the look's colours.
export const bracelet = (
  <>
    <ellipse cx="32" cy="32" rx="20" ry="17" fill="none" stroke={MOUSE_DEEP} strokeWidth="1.2" />
    {Array.from({ length: 12 }, (_, nth) => {
      const turn = (nth / 12) * 2 * Math.PI;
      const [cx, cy] = [r(32 + 20 * Math.cos(turn)), r(32 + 17 * Math.sin(turn))];
      return (
        <circle
          key={`${cx} ${cy}`}
          cx={cx}
          cy={cy}
          r="4.2"
          fill={[FUCHSIA, SUN, JADE, COBALT][nth % 4]}
          stroke={DIE_DEEP}
          strokeWidth="0.8"
        />
      );
    })}
  </>
);

// A small instant photo of the frog, with a glint on it.
export const littlePhoto = (
  <g transform="rotate(10 32 32)">
    <rect x="12" y="8" width="40" height="48" rx="1.4" fill={WHITE} stroke={PHOTO_EDGE} strokeWidth="1.3" />
    <rect x="16" y="12" width="32" height="30" fill={SKY} />
    <path d="M16 36 C26 34 38 34 48 36 V42 H16 Z" fill={GRASS} />
    <g transform="translate(-60 -43.3) scale(1.5)">{frog(61)}</g>
    <g className="gt-twinkle">{glint(44, 17, 4)}</g>
  </g>
);

// A frisbee, seen at a slant.
export const frisbee = (
  <g transform="rotate(-10 32 32)">
    <ellipse cx="32" cy="36" rx="25" ry="10" fill={FUCHSIA_DEEP} />
    <ellipse cx="32" cy="32" rx="25" ry="10" fill={FUCHSIA} stroke={FUCHSIA_DEEP} strokeWidth="1.3" />
    <ellipse cx="32" cy="31" rx="15" ry="5.6" fill="none" stroke={WHITE} strokeWidth="1.6" opacity="0.8" />
  </g>
);

// ---- The two by the maker's line ----

// A die, face on: at the maker's size the three faces of a die seen at a slant are too small to tell.
export const littleDie = (
  <>
    <rect x="10" y="10" width="44" height="44" rx="7" fill={DIE} stroke={DIE_DEEP} strokeWidth="2" />
    {pips(5, 10, 10, 44, FUCHSIA_DEEP)}
  </>
);

export const littleSmore = smore(0, 1.2);

// ---- The small things that fall ----

export const small: ReactNode[] = [
  <g key="a">
    <rect x="14" y="14" width="36" height="36" rx="6" transform="rotate(-18 32 32)" fill={WHITE} stroke={DIE_DEEP} strokeWidth="2.4" />
  </g>,
  <g key="b">
    <circle cx="32" cy="32" r="20" fill={FUCHSIA} stroke={FUCHSIA_DEEP} strokeWidth="2.4" />
  </g>,
  <g key="c">
    <circle cx="32" cy="32" r="20" fill={JADE} stroke={JADE_DEEP} strokeWidth="2.4" />
  </g>,
  <g key="d">
    <path d="M32 8 L54 52 H10 Z" fill={SUN} stroke={SUN_DEEP} strokeWidth="2.4" strokeLinejoin="round" />
  </g>,
  <g key="e">
    <rect x="12" y="20" width="40" height="24" rx="10" fill={MALLOW} stroke={MALLOW_DEEP} strokeWidth="2.4" />
  </g>,
  <g key="f">
    <path d={diamond(32, 32, 24)} fill={COBALT} stroke={COBALT_DEEP} strokeWidth="2.2" strokeLinejoin="round" />
  </g>,
  <g key="g">{glint(32, 32, 28, SUN_DEEP)}</g>,
  <g key="h">
    <circle cx="32" cy="32" r="18" fill="none" stroke={FUCHSIA} strokeWidth="7" />
  </g>,
];
