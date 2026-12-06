import { execFileSync } from "node:child_process";
import { type Browser, expect, type Locator, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE, STILL } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { guestHeaders, hostHeaders, openAsHost } from "./open-host";
import { dressedIn, OWN_LOOK } from "./themes";

// A row of two or three choices is one group: all on one line, or each on a line of its own, as wide as the row. Never
// two and one: "Not asked" alone on a second line read as a choice of another kind (2026-11-29). On one line each pill
// holds its words and its check mark on one line; a guest's pill is as wide as its words, and the host's pills share the
// row. Stacked, a pill is as wide as the row, never wider: its mark and words may wrap in it. Swept over the widths of a
// phone to a computer, with text from 100% to 200%, in both engines, as the row opens and with each choice picked: a
// picked pill shows a check mark, so it is wider ("Not asked" picked ran 17 px past its row at 320 px with text at 200%,
// 2026-12-03).

test.beforeEach(aFreshEvent);

const WIDTHS = [320, 340, 360, 375, 390, 414, 430, 480, 520, 600, 768, 1024, 1280];
const TEXT = [100, 125, 150, 175, 200];
const LOOKS = [OWN_LOOK, "christmas-santa"];

async function guest(browser: Browser, baseURL: string | undefined) {
  const page = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  return page;
}

async function hostQuestion(page: Page, words: RegExp) {
  await page.getByRole("button", { name: "Questions", exact: true }).click();
  await page.locator(".hostpanel").getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByRole("button", { name: words }).click();
  return page.getByRole("radiogroup", { name: "Must guests answer it?" });
}

async function addOwnQuestion(page: Page) {
  const added = await page.request.post("/api/host/questions", {
    data: { change: "add", words: "Will you stay over?", kind: "yes_no", choices: [] },
    headers: await hostHeaders(page),
  });
  expect(added.ok()).toBe(true);
}

// Each row: how to reach it, its choices, and whether a pill on one line is as wide as its words.
type Row = { reach: (page: Page, browser: Browser, baseURL: string | undefined) => Promise<Locator>; choices: string[]; ownWidth: boolean };
const ROWS: Record<string, Row> = {
  "the guest's first question": {
    choices: ["Yes", "No"],
    ownWidth: true,
    reach: async (_page, browser, baseURL) => (await guest(browser, baseURL)).getByRole("radiogroup", { name: "Can you make it?" }),
  },
  "One more question, on the thanks": {
    choices: ["Yes", "No"],
    ownWidth: true,
    reach: async (page, browser, baseURL) => {
      const family = await guest(browser, baseURL);
      const { stamp } = await (await family.request.get("/api/invite")).json();
      const reply = { coming: true, household: "Birch", headcount: 2, names: "Karl and Ute", dishes: ["salad"], stamp };
      expect((await family.request.post("/api/reply", { data: reply, headers: await guestHeaders(family) })).status()).toBe(200);
      await openAsHost(page);
      await addOwnQuestion(page);
      await family.reload();
      await expect(family.locator(".answers-card").getByRole("heading")).toHaveText("One more question");
      return family.getByRole("radiogroup", { name: "Will you stay over?" });
    },
  },
  "the host's three choices for a built-in question": {
    choices: ["Required", "Optional", "Not asked"],
    ownWidth: false,
    reach: async (page) => {
      await openAsHost(page);
      return hostQuestion(page, /^Allergies/);
    },
  },
  "the host's two choices for a question of the host's own": {
    choices: ["Required", "Optional"],
    ownWidth: false,
    reach: async (page) => {
      await openAsHost(page);
      await addOwnQuestion(page);
      await page.reload();
      return hostQuestion(page, /^Will you stay over\?/);
    },
  },
};

// What is wrong with the row at this setup, or nothing.
async function faultOf(row: Locator, count: number, ownWidth: boolean): Promise<string | null> {
  return row.evaluate(
    (el, { count, ownWidth }) => {
      const pills = [...el.querySelectorAll(":scope > label")];
      if (pills.length !== count) return `${pills.length} choices, not ${count}`;
      const box = el.getBoundingClientRect();
      const rects = pills.map((pill) => pill.getBoundingClientRect());
      const lines = new Set(rects.map((r) => Math.round(r.top))).size;
      const words = pills.map((pill) => pill.textContent?.trim()).join(", ");
      const wordsOf = (pill: Element) => {
        const texts = [...pill.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
        const range = document.createRange();
        range.setStartBefore(texts[0]);
        range.setEndAfter(texts[texts.length - 1]);
        return range;
      };
      if (lines === 1) {
        // The room left in a pill past its padding, its border, its words and its check mark (when it is picked): below 0
        // when they do not fit on one line in it. And the lines its words take.
        const fit = pills.map((pill, at) => {
          const style = getComputedStyle(pill);
          const mark = getComputedStyle(pill, "::before");
          const markSides = ["margin-left", "margin-right", ...(mark.boxSizing === "border-box" ? [] : ["border-left-width", "border-right-width"])];
          const markWidth =
            mark.content === "none" || mark.content === "normal"
              ? 0
              : markSides.reduce((all, side) => all + Number.parseFloat(mark.getPropertyValue(side)), Number.parseFloat(mark.width));
          const range = wordsOf(pill);
          const edges = ["padding-left", "padding-right", "border-left-width", "border-right-width"].reduce((all, side) => all + Number.parseFloat(style.getPropertyValue(side)), 0);
          const wordLines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
          return { room: rects[at].width - edges - markWidth - range.getBoundingClientRect().width, wordLines };
        });
        const wraps = pills.find((_pill, at) => fit[at].room < -1 || fit[at].wordLines > 1);
        if (wraps) return `on one line, "${wraps.textContent?.trim()}" wraps in its pill`;
        const wide = ownWidth && pills.find((_pill, at) => fit[at].room > 2);
        return wide ? `on one line, "${wide.textContent?.trim()}" is wider than its words` : null;
      }
      if (lines !== count) return `${words} on ${lines} lines`;
      const narrow = pills.find((_pill, at) => Math.abs(rects[at].width - box.width) > 1);
      if (narrow) return `stacked, "${narrow.textContent?.trim()}" is ${Math.round(narrow.getBoundingClientRect().width)} px in a row of ${Math.round(box.width)} px`;
      const spills = pills.find((pill, at) => {
        const style = getComputedStyle(pill);
        const [left, right] = [rects[at].left + Number.parseFloat(style.borderLeftWidth), rects[at].right - Number.parseFloat(style.borderRightWidth)];
        return [...wordsOf(pill).getClientRects()].some((r) => r.left < left - 0.5 || r.right > right + 0.5);
      });
      return spills ? `stacked, the words of "${spills.textContent?.trim()}" run past its pill` : null;
    },
    { count, ownWidth },
  );
}

for (const look of LOOKS)
  for (const [name, { reach, choices, ownWidth }] of Object.entries(ROWS))
    for (const pick of [null, ...choices])
      test(`${name}, in the look ${look}, ${pick ? `with ${pick} picked` : "as it opens"}: all on one line or all stacked, at each width and text size`, async ({
        page,
        browser,
        baseURL,
      }, info) => {
        test.skip(!info.project.name.endsWith("phone"), "the sweep sets its own widths: once for each engine");
        execFileSync("psql", ["--quiet", DATABASE, "--command", dressedIn(look, null)], { env: onThisMachine(), stdio: "pipe" });
        const row = await reach(page, browser, baseURL);
        await expect(row).toBeVisible();
        if (pick) {
          await row.getByText(pick, { exact: true }).click();
          await expect(row.getByRole("radio", { name: pick, exact: true })).toBeChecked();
        }
        const faults: string[] = [];
        for (const width of WIDTHS) {
          await row.page().setViewportSize({ width, height: 800 });
          for (const text of TEXT) {
            await row.page().evaluate((size) => {
              document.documentElement.style.fontSize = size;
            }, `${text}%`);
            const fault = await faultOf(row, choices.length, ownWidth);
            if (fault) faults.push(`${width} px, text at ${text}%: ${fault}`);
          }
        }
        expect(faults).toEqual([]);
      });
