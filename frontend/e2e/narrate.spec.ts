import { expect, test } from "@playwright/test";
import { demo, type Opening, paceActions } from "./narrate";

// The opening and the pace of a story, without a voice. What each looks like in a video: the developer's watch.

const OPENING = { tldr: "A check of the story tool.", who: "It is for the tests.", how: ["Nobody watches this."] } satisfies Opening;
const story = async () => {};
const demoAny = demo as (...args: unknown[]) => void;

test("a story with no opening does not load", () => {
  expect(() => demoAny("x", story)).toThrow(/needs an opening/);
  expect(() => demoAny("x", undefined, story)).toThrow(/needs an opening/);
});

test("an opening says what changed, who it is for, and how it works", () => {
  expect(() => demoAny("x", { who: "w", how: ["h"] }, story)).toThrow(/needs a tldr/);
  expect(() => demoAny("x", { tldr: "t", how: ["h"] }, story)).toThrow(/needs a tldr/);
  expect(() => demoAny("x", { tldr: "  ", who: "w", how: ["h"] }, story)).toThrow(/needs a tldr/);
  expect(() => demoAny("x", { tldr: "t", who: "  ", how: ["h"] }, story)).toThrow(/needs a tldr/);
  expect(() => demoAny("x", { tldr: "t", who: "w", how: [] }, story)).toThrow(/needs a tldr/);
  expect(() => demoAny("x", { tldr: "t", who: "w", how: ["  "] }, story)).toThrow(/needs a tldr/);
});

test("an opening stays short enough for one phone screen", () => {
  expect(() => demo("x", { ...OPENING, tldr: "t".repeat(141) }, story)).toThrow(/at most 140/);
  expect(() => demo("x", { ...OPENING, who: "w".repeat(81) }, story)).toThrow(/at most 80/);
  expect(() => demo("x", { ...OPENING, how: ["h".repeat(91)] }, story)).toThrow(/at most 90/);
  expect(() => demo("x", { ...OPENING, how: ["a", "b", "c", "d"] }, story)).toThrow(/at most 3 lines/);
});

test("when paced, each plain action waits for its turn, and the result gets its own; after that, nothing waits", async ({ page }) => {
  await page.setContent(`
    <button onclick="document.title += 'clicked,'">Go</button>
    <input aria-label="Name" oninput="document.title = 'typed,'">
    <input type="checkbox" aria-label="On" onchange="document.title += 'ticked,'">
    <select aria-label="Pick" onchange="document.title += 'picked,'"><option>a</option><option>b</option></select>`);
  const log: string[] = [];
  const title = () => page.title();
  const end = paceActions(page, {
    before: async (thing, press) => {
      log.push(`before ${await thing.getAttribute("aria-label")} ${press} seen "${await title()}"`);
    },
    after: async () => {
      log.push(`after seen "${await title()}"`);
    },
  });
  try {
    await page.getByLabel("Name").pressSequentially("A");
    await page.getByLabel("On").check();
    await page.getByLabel("Pick").selectOption("b");
    await page.getByRole("button", { name: "Go" }).click();
  } finally {
    end();
  }
  expect(log).toEqual([
    'before Name false seen ""',
    'after seen "typed,"',
    'before On true seen "typed,"',
    'after seen "typed,ticked,"',
    'before Pick true seen "typed,ticked,"',
    'after seen "typed,ticked,picked,"',
    'before null true seen "typed,ticked,picked,"',
    'after seen "typed,ticked,picked,clicked,"',
  ]);

  log.length = 0;
  await page.getByRole("button", { name: "Go" }).click();
  expect(log).toEqual([]);
  expect(await title()).toBe("typed,ticked,picked,clicked,clicked,");
});

test("when paced, setChecked is one action, not two", async ({ page }) => {
  await page.setContent('<input type="checkbox" aria-label="On">');
  const log: string[] = [];
  const end = paceActions(page, {
    before: async () => {
      log.push("before");
    },
    after: async () => {
      log.push("after");
    },
  });
  try {
    await page.getByLabel("On").setChecked(true);
  } finally {
    end();
  }
  expect(log).toEqual(["before", "after"]);
  await expect(page.getByLabel("On")).toBeChecked();
});

test("when paced, a failed action names itself, also when it fails while the ring finds its thing", async ({ page }) => {
  await page.setContent("<p>Nothing to press.</p>");
  const gone = page.locator("#gone");
  const fast = { timeout: 50 };
  let end = paceActions(page, { before: async () => {}, after: async () => {} });
  try {
    await expect(gone.click(fast)).rejects.toThrow(/locator\.click: Timeout/);
  } finally {
    end();
  }
  end = paceActions(page, {
    before: async (thing) => {
      await thing.evaluate(() => {}, undefined, fast);
    },
    after: async () => {},
  });
  try {
    await expect(gone.fill("x", fast)).rejects.toThrow(/locator\.fill: Timeout/);
  } finally {
    end();
  }
});

demo("in the suite, a story's captions and actions wait for nothing", OPENING, async ({ page, say }) => {
  const waited: number[] = [];
  page.waitForTimeout = async (ms) => {
    waited.push(ms);
  };
  const feedback = page.getByRole("button", { name: "Submit feedback" });
  await say("A caption.", feedback);
  await feedback.click();
  await expect(page.getByLabel("Your note")).toBeVisible();
  expect(waited).toEqual([]);
});

demo("a story with no caption fails", OPENING, async () => {
  test.fail();
});
