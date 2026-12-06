import { expect, type Locator, type Page } from "@playwright/test";

// A turkey with more than one saying says the next one every 3 s (`Turkey`, src/components/MadeBy.tsx). A test that
// measures the page at each saying holds the turn: the next saying comes only when the test asks for it, so no saying
// changes in the middle of a measure, and no test waits on the clock. Call it before the page opens.
const TURN = 3000;
type Held = { heldTurns: () => number; nextSaying: () => void };
export function holdSayings(page: Page) {
  return page.addInitScript((turn) => {
    const held = new Map<number, () => void>();
    const { setInterval: every, clearInterval: stop } = window;
    let id = -1;
    window.setInterval = ((run: TimerHandler, ms?: number, ...rest: unknown[]) => {
      if (ms !== turn || typeof run !== "function") return every(run, ms, ...rest);
      held.set(id, () => run(...rest));
      return id--;
    }) as typeof window.setInterval;
    window.clearInterval = ((handle?: number) => {
      if (handle === undefined || !held.delete(handle)) stop(handle);
    }) as typeof window.clearInterval;
    const kit: Held = {
      heldTurns: () => held.size,
      nextSaying: () => {
        for (const run of held.values()) run();
      },
    };
    Object.assign(window, kit);
  }, TURN);
}

// Each held turkey says its next saying; the bubble then says something else.
export async function nextSaying(page: Page, bubble: Locator) {
  const was = (await bubble.textContent()) ?? "";
  await page.evaluate(() => (window as unknown as Held).nextSaying());
  await expect(bubble).not.toHaveText(was);
}

// Each saying of a bubble in turn, from the one it says now until it comes back to it: `check` runs at each. Gives the
// sayings in order. The page's turkeys must be held (`holdSayings`).
export async function atEachSaying(page: Page, bubble: Locator, check: (saying: string) => Promise<unknown>): Promise<string[]> {
  const first = (await bubble.textContent()) ?? "";
  const said = [first];
  await check(first);
  if (!(await page.evaluate(() => (window as unknown as Held).heldTurns()))) return said;
  for (;;) {
    await nextSaying(page, bubble);
    const now = (await bubble.textContent()) ?? "";
    if (now === first) return said;
    said.push(now);
    await check(now);
  }
}
