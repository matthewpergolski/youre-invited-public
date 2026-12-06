import { type ReactNode, useEffect, useRef } from "react";

// Small shapes that a look draws, and the frame loop of a crosser's moving parts. It lives outside themes/, where a
// theme folder may read it. Once two looks import it, it is one small shared chunk that only those looks fetch, and the
// main bundle takes none of it. It holds no look's words or key (e2e/theme-art.spec.ts checks). A change here changes
// each look that imports it: make their pictures again with `node tests/browser/preview.mjs <key>`.

const INK = "#2c2a33";
const WHITE = "#ffffff";

// A four-pointed glint, `r` from its middle to each point.
export const glint = (x: number, y: number, r: number, colour = WHITE) => (
  <path
    d={`M${x} ${y - r} Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y} Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r} Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y} Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r} Z`}
    fill={colour}
  />
);

// A heart about (x, y): about 1.8 r wide, from y - 0.7 r at its lobes to y + 0.9 r at its point. `squash` below 1
// lays it down, as a heart seen from above at a slant.
export const heartPath = (x: number, y: number, r: number, squash = 1) => {
  const at = (dx: number, dy: number) => `${+(x + dx * r).toFixed(2)} ${+(y + dy * r * squash).toFixed(2)}`;
  return `M${at(0, 0.9)} C${at(-1.5, -0.1)} ${at(-0.9, -1.2)} ${at(0, -0.45)} C${at(0.9, -1.2)} ${at(1.5, -0.1)} ${at(0, 0.9)} Z`;
};

// One round eye with a light in it, for a face seen from the side.
export const eye = (x: number, y: number, r = 2.1, ink = INK) => (
  <>
    <circle cx={x} cy={y} r={r} fill={ink} />
    <circle cx={x + r / 3} cy={y - r / 3} r={r / 2.6} fill={WHITE} />
  </>
);

// Two round eyes, each with a light in it.
export const eyes = (left: number, right: number, y: number, r = 2.1, ink = INK) => (
  <>
    <circle cx={left} cy={y} r={r} fill={ink} />
    <circle cx={right} cy={y} r={r} fill={ink} />
    <circle cx={left + r / 3} cy={y - r / 3} r={r / 2.6} fill={WHITE} />
    <circle cx={right + r / 3} cy={y - r / 3} r={r / 2.6} fill={WHITE} />
  </>
);

// A group in a crosser's drawing that is set again on each frame of a crossing: at the bottom of the page (`.strutter`)
// and in the opening flight (`.flight-mascot`). The page's pass takes 9 s on every screen, so a crosser goes faster on a
// wider one, and a style's one rate would skid or skate on all but one width: a frame reads where the drawing is on the
// screen instead. `frame` finds, once, what it sets in the group, and gives back what to do on each frame. The loop stops
// when the crossing ends, and the next crossing starts it again. With less motion there is no crossing, and it runs once.
export function EachFrame({ frame, children }: { frame: (group: SVGGElement) => () => void; children: ReactNode }) {
  const here = useRef<SVGGElement>(null);
  useEffect(() => {
    const group = here.current;
    const mover = group?.closest<HTMLElement>(".strutter, .flight-mascot");
    if (!group || !mover) return;
    const each = frame(group);
    let next = 0;
    const loop = () => {
      each();
      next = mover.getAnimations().some((move) => move.playState !== "finished") ? requestAnimationFrame(loop) : 0;
    };
    const start = (event: Event) => {
      if (event.target === mover && !next) next = requestAnimationFrame(loop);
    };
    mover.addEventListener("animationstart", start);
    if (mover.getAnimations().length) next = requestAnimationFrame(loop);
    else each();
    return () => {
      mover.removeEventListener("animationstart", start);
      cancelAnimationFrame(next);
    };
  }, [frame]);
  return <g ref={here}>{children}</g>;
}

// A leg's step, in its drawing's units: `step`, how far its crosser runs in one step; `lift`, how high its foot lifts as
// it swings forward; `top`, the leg's top, in the body; `foot`, the ground. A leg is down for half of its step and pushes
// back by that half, from a quarter of it ahead of where it is drawn to a quarter behind, so its foot keeps its place on
// the ground. It leans about its top, which stays in the body, so its foot moves along the ground; it leaves the ground
// and meets it again at the ground's own speed, so it does not slide as it lands.
export type Gait = { step: number; lift: number; top: number; foot: number };

// The leg's transform at `at` of its step, from 0 to 1: down and pushing back for the first half, then up and forward.
export const legStep = (at: number, { step, lift, top, foot }: Gait) => {
  const reach = step / 4;
  const swing = 2 * at - 1;
  const [back, up] =
    at < 0.5 ? [reach * (1 - 4 * at), 0] : [reach * (-8 * swing ** 3 + 12 * swing ** 2 - 2 * swing - 1), lift * Math.sin(Math.PI * swing)];
  const lean = back / (foot - top);
  return `matrix(1 0 ${lean.toFixed(4)} 1 ${(-lean * top).toFixed(4)} ${(-up).toFixed(4)})`;
};
