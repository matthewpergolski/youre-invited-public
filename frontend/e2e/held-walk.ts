// The walk across the bottom, held at one time of its pass, for a test that measures it. Put it in the page before it
// loads: `context.addInitScript(heldWalk)`. Then, in the page: `await (window as unknown as HeldWalk).holdTheWalk(time,
// count)`. `apart` gives a move its own time, by its animation's name: `{ strut: 4500 }` holds the walk across the
// screen at 4500 ms and every other move at `time`.
//
// The page starts the walk again 26 s after the last walk began, whoever began it (Scene.tsx): it takes `go` off the
// walker and puts it back, and each move under the walker starts again at 0 ms, as a new move. A test that held only
// the moves it read first would see the walker at the start of its pass (off the left edge) at the next moment. So:
// - the hold stays on until the next hold. When the walker's class changes, the new moves are held at once, before
//   the page draws or a test reads it again. A test can hold in one call and measure in later calls.
// - at each hold this reads the walker's moves again, holds each, waits `count` frames, and does it again while a move
//   still runs.
export function heldWalk() {
  const ROUNDS = 5;
  let walker: Element | null = null;
  let held = { time: 0, apart: {} as Record<string, number> };
  const holdEach = () => {
    for (const move of walker?.getAnimations({ subtree: true }) ?? []) {
      move.pause();
      move.currentTime = held.apart[(move as CSSAnimation).animationName] ?? held.time;
    }
  };
  const again = new MutationObserver(holdEach);
  (window as unknown as HeldWalk).holdTheWalk = async (time, count, apart = {}) => {
    const now = document.querySelector(".strutter");
    if (!now) throw new Error(`No walk to hold at ${time} ms: the page has no walker (.strutter).`);
    if (now !== walker) {
      walker = now;
      again.disconnect();
      again.observe(walker, { attributeFilter: ["class"] });
    }
    held = { time, apart };
    for (let round = 1; ; round++) {
      holdEach();
      for (let left = count; left > 0; left--) await new Promise(requestAnimationFrame);
      const running = walker.getAnimations({ subtree: true }).filter((move) => move.playState !== "paused");
      if (!running.length) return;
      if (round === ROUNDS)
        throw new Error(`The walk did not hold at ${time} ms: after ${ROUNDS} rounds, ${running.length} moves under the walker still run.`);
    }
  };
}

export type HeldWalk = { holdTheWalk: (time: number, count: number, apart?: Record<string, number>) => Promise<void> };
