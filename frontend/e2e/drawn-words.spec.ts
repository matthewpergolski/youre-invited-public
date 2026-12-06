import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { ownSizeOnly } from "./own-size";
import { atEachTime, dressedIn, hasDrawnWords, KEYS } from "./themes";

// Every look: each line of words drawn in its drawings (a sign, a card, a calendar page) reads at 4.5 to 1 or more on
// the shape painted under it. A sign at 3.9 to 1 passed every test of its look (#180 L1).

test.beforeEach(aFreshEvent);

// Where a look's drawings are: what falls, crosses, and stands in the corner; beside Thank you and the welcome's words;
// and by the maker's line.
const ART = ".scene, .thanks-turkey, .mini-turkey";

// Each line of words below 4.5 to 1 on what it is drawn on, at its left end, its middle, and its right end, each at
// mid-height: the last shape painted before it whose fill holds that point. Under a word, a shape that lets what is
// behind it show through (its own opacity or fill-opacity, or a group's that the word is not in) fails: its colour on
// the page is not its fill. A word that is see-through itself fails too. A line or a shape that cannot be seen at this
// moment (its opacity, or a group's, near 0) is left out, and so is a line with no box: it is not drawn at this moment
// (a falling drawing that has not begun its fall). First the corner's entry and the welcome drawing's pop-up end:
// before then they fade in.
const words = (page: Page, when: string) =>
  page.evaluate(
    async ([roots, when]) => {
      const settling = [...document.querySelectorAll(".pumpkin")]
        .flatMap((one) => one.getAnimations())
        .filter((one) => (one as CSSAnimation).animationName === "settle");
      const popping = [...document.querySelectorAll(".welcome-mascot")]
        .flatMap((one) => one.getAnimations({ subtree: true }))
        .filter((one) => one.effect?.getTiming().iterations !== Infinity);
      await Promise.all([...settling, ...popping].map((one) => one.finished));
      const toward = (drawing: SVGSVGElement, element: SVGGraphicsElement) =>
        (drawing.getScreenCTM() as DOMMatrix).inverse().multiply(element.getScreenCTM() as DOMMatrix);
      // How much of an element shows: its opacity and each group's, up to `top` (not counted).
      const shows = (element: Element, top: Element | null) => {
        let part = 1;
        for (let one: Element | null = element; one && one !== top; one = one.parentElement) part *= Number(getComputedStyle(one).opacity);
        return part;
      };
      const seen = (element: Element, drawing: SVGSVGElement) => shows(element, drawing.parentElement) > 0.02;
      const light = (colour: string) => {
        const [r, g, b] = (colour.match(/[\d.]+/g) ?? []).map((part) => {
          const value = Number(part) / 255;
          return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const lines = [...document.querySelectorAll<SVGTextElement>(roots.split(",").map((root) => `${root} svg text`).join(","))];
      const low: string[] = [];
      let read = 0;
      for (const line of lines) {
        const drawing = line.ownerSVGElement as SVGSVGElement;
        const { x, y, width, height } = line.getBBox();
        if ((width === 0 && height === 0) || !seen(line, drawing)) continue;
        read++;
        // The parts of the line that paint letters, each in its own fill: the line, and each tspan.
        const inks = [line, ...line.querySelectorAll("tspan")].filter((one) =>
          [...one.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()),
        );
        const shapes = [...drawing.querySelectorAll<SVGGeometryElement>("path, circle, ellipse, rect, polygon")].filter(
          (shape) =>
            !shape.closest("defs, clipPath, mask, pattern") &&
            shape.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING &&
            getComputedStyle(shape).fill !== "none" &&
            seen(shape, drawing),
        );
        const ends = { "left end": x, middle: x + width / 2, "right end": x + width };
        for (const [where, along] of Object.entries(ends)) {
          const point = new DOMPoint(along, y + height / 2).matrixTransform(toward(drawing, line));
          const under = shapes.filter((shape) => shape.isPointInFill(point.matrixTransform(toward(drawing, shape).inverse()))).at(-1);
          const said = `${when}: "${line.textContent}" ${where} on ${under ? (under.getAttribute("class") ?? under.tagName) : "nothing"}`;
          if (under) {
            let both = under.parentElement as Element;
            while (!both.contains(line)) both = both.parentElement as Element;
            const through = [under, ...inks].map((one) => shows(one, both) * Number(getComputedStyle(one).fillOpacity));
            if (through.some((part) => part < 0.99)) {
              low.push(`${said}, see-through (${through.map((part) => part.toFixed(2)).join(", ")})`);
              continue;
            }
          }
          const ground = under ? light(getComputedStyle(under).fill) : Number.NaN;
          const ratio = Math.min(
            ...inks.map((one) => {
              const ink = light(getComputedStyle(one).fill);
              return (Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05);
            }),
          );
          if (!(ratio >= 4.5)) low.push(`${said}, ${ratio.toFixed(2)} to 1`);
        }
      }
      return { low, read, welcoming: document.body.classList.contains("arriving") };
    },
    [ART, when],
  );

for (const { key, time, named } of atEachTime(KEYS)) {
  for (const answer of ["Yes", "No"] as const) {
    test(`${key}${named}: every word its drawings show, before and after a ${answer} and on the welcome back, in both looks, reads at 4.5 to 1 on what it is drawn on`, async ({
      browser,
      baseURL,
    }) => {
      ownSizeOnly();
      execFileSync("psql", ["--quiet", DATABASE, "--command", dressedIn(key, time)], { env: onThisMachine(), stdio: "pipe" });
      const context = await browser.newContext({ baseURL, reducedMotion: "no-preference", viewport: { width: 390, height: 700 } });
      await context.addInitScript(() => localStorage.setItem("flight", "seen"));
      const page = await context.newPage();
      await page.goto(`/?k=${GUEST_CODE}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator(".strutter svg > *").first()).toBeAttached();
      if (time) await expect(page.locator("html"), "the page draws the event's time of day").toHaveAttribute("data-time-of-day", time);
      const moments = [await words(page, "before")];
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.getByText(answer, { exact: true }).click();
      await page.getByLabel("Last name").fill("Maple");
      if (answer === "Yes") {
        await page.getByRole("button", { name: "Next" }).click();
        await page.getByLabel("How many people, including you?").fill("2");
        await page.getByRole("button", { name: "Next" }).click();
        await page.getByLabel("Who's coming?").fill("Tom and Ann");
        await page.getByRole("button", { name: "Next" }).click();
        await page.locator('#dishes label:has(input[value="rolls"])').click();
      }
      await page.getByRole("button", { name: "Reply", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
      await expect(page.locator(".thanks-turkey svg > *").first()).toBeAttached();
      moments.push(await words(page, `after a ${answer}`));
      await page.getByRole("button", { name: "Switch to the dark look" }).click();
      moments.push(await words(page, `after a ${answer}, dark`));
      // The family comes back: the welcome's words, with the look's mascot beside them while they show.
      await page.emulateMedia({ reducedMotion: "no-preference" });
      for (const look of ["dark", "light"]) {
        if (look === "light") await page.getByRole("button", { name: "Switch to the light look" }).click();
        await page.reload();
        await expect.poll(() => page.evaluate(() => document.body.classList.contains("arriving"))).toBe(true);
        const welcome = await words(page, `on the welcome back, ${look}`);
        expect(welcome.welcoming, "the welcome still shows when its words are read").toBe(true);
        moments.push(welcome);
      }
      expect(moments.flatMap(({ low }) => low)).toEqual([]);
      expect(moments.some(({ read }) => read > 0), "the look draws words: its folder says drawnWords").toBe(hasDrawnWords(key));
      await context.close();
    });
  }
}
