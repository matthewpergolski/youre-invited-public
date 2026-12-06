import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { type HeldWalk, heldWalk } from "./held-walk";

test.use({ contextOptions: { reducedMotion: "no-preference" } });
test.beforeEach(aFreshEvent);
test.beforeEach(async ({ context }) => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'christmas-angel'"], { env: onThisMachine(), stdio: "pipe" });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  await context.addInitScript(heldWalk);
});

const WALKER = ".strutter";
const THANKS = ".thanks-head .thanks-turkey";
const MAKER = ".made-by-row .mini-turkey";
const CORNER = ".pumpkin";

async function open(page: Page) {
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".strutter.go")).toBeAttached();
}

async function reply(page: Page, answer: "Yes" | "No") {
  await page.getByText(answer, { exact: true }).click();
  await page.getByLabel("Last name").fill("Rowan");
  if (answer === "Yes") {
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("2");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Two of us");
    await page.getByRole("button", { name: "Next" }).click();
    await page.locator('#dishes label:has(input[value="rolls"])').click();
  }
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
}

// The walker, held on the screen, with every move inside it at one moment of its 9 s pass. The hold stays on until
// the next one, also across the page's 26 s restart, so the checks after it measure the held walker.
const holdWalker = (page: Page, seconds: number) =>
  page.evaluate((seconds) => (window as unknown as HeldWalk).holdTheWalk(seconds * 1000, 0, { strut: 4500 }), seconds);

// What each face of a drawing needs: two eyes, each on top of the rest of the drawing (no hair, halo, trumpet, or
// veil over it), inside its face, apart from each other, and large enough on the screen to be seen. A face is the
// shape with `data-face`; its eyes have `data-eye` with the same name. Gives each face's name, and what is wrong or
// "two eyes".
const facesOf = (page: Page, where: string) =>
  page.evaluate((where) => {
    const drawing = document.querySelector(where);
    if (!drawing) return { [where]: "no drawing" };
    const lift = document.head.appendChild(document.createElement("style"));
    lift.textContent = `${where}, ${where} * { pointer-events: auto !important }`;
    try {
      const verdict = (face: Element) => {
        const name = face.getAttribute("data-face");
        const eyes = [...drawing.querySelectorAll(`[data-eye="${name}"]`)];
        if (eyes.length !== 2) return `${eyes.length} eyes`;
        const head = face.getBoundingClientRect();
        const centres = eyes.map((eye) => {
          const { left, top, width, height } = eye.getBoundingClientRect();
          return { x: left + width / 2, y: top + height / 2, size: Math.min(width, height) };
        });
        for (const { x, y, size } of centres) {
          if (size < 1.2) return `an eye ${size.toFixed(2)} px across`;
          if (x < head.left || x > head.right || y < head.top || y > head.bottom) return "an eye outside the face";
          const top = document.elementsFromPoint(x, y).find((one) => drawing.contains(one));
          if (!top || !eyes.includes(top)) return `an eye under ${top?.getAttribute("class") ?? top?.tagName ?? "nothing"}`;
        }
        const apart = Math.hypot(centres[0].x - centres[1].x, centres[0].y - centres[1].y);
        // Two eyes that touch read as one spot: a clear gap between them, of a fifth of an eye or more.
        if (apart < ((centres[0].size + centres[1].size) / 2) * 1.2) return "the eyes on one spot";
        return "two eyes";
      };
      return Object.fromEntries([...drawing.querySelectorAll("[data-face]")].map((face) => [face.getAttribute("data-face"), verdict(face)]));
    } finally {
      lift.remove();
    }
  }, where);

const ANGEL = { "the angel": "two eyes" };
const NATIVITY = { Mary: "two eyes", Joseph: "two eyes", "the baby": "two eyes", "the lamb": "two eyes" };
const SHEPHERD = { "the shepherd": "two eyes", "his lamb": "two eyes" };

// Each piece of the card's words that the drawing beside "Thank you", or what it says, lies over.
const wordsUnderTheThanks = (page: Page) =>
  page.evaluate(() => {
    const art = document.querySelector(".thanks-turkey") as Element;
    const boxes = [art.querySelector("svg"), art.querySelector(".speech")].map((part) => (part as Element).getBoundingClientRect());
    const words = document.createTreeWalker(document.querySelector(".card") as Element, NodeFilter.SHOW_TEXT);
    const under: string[] = [];
    for (let text = words.nextNode(); text; text = words.nextNode()) {
      if (!text.textContent?.trim() || art.contains(text)) continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      for (const line of range.getClientRects()) {
        const over = boxes.some((box) => line.left < box.right && line.right > box.left && line.top < box.bottom && line.bottom > box.top);
        if (line.width > 0 && over) under.push(text.textContent.trim());
      }
    }
    return under;
  });

// How the gown's edge stands out from the light look's cream card: its contrast, and how wide it is drawn on the screen.
const gownEdge = (page: Page, where: string) =>
  page.evaluate((where) => {
    const gown = document.querySelector(`${where} .angel-gown`) as SVGGraphicsElement | null;
    if (!gown) return null;
    const rgb = (text: string) => (text.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const light = ([r, g, b]: number[]) => {
      const part = (value: number) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4);
      return 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b);
    };
    const edge = light(rgb(getComputedStyle(gown).stroke));
    const card = light(rgb(getComputedStyle(document.querySelector(".card") as Element).backgroundColor));
    const scale = gown.getScreenCTM() as DOMMatrix;
    return {
      contrast: Number(((Math.max(edge, card) + 0.05) / (Math.min(edge, card) + 0.05)).toFixed(2)),
      wide: Number((Number.parseFloat(getComputedStyle(gown).strokeWidth) * Math.hypot(scale.a, scale.b)).toFixed(2)),
    };
  }, where);

// The sign beside "Thank you" can be read: each line is on the screen, nothing is over it, and its letters are large enough.
const signSeen = (page: Page, words: string) =>
  page.evaluate((words) => {
    const lines = [...document.querySelectorAll<SVGTextElement>(".thanks-turkey text")];
    if (lines.map((line) => line.textContent).join(" ") !== words) return `another sign: ${lines.map((line) => line.textContent).join(" ")}`;
    for (const line of lines) {
      const { left, right, top, bottom } = line.getBoundingClientRect();
      if (left < 0 || top < 0 || right > innerWidth || bottom > innerHeight) return "off the screen";
      const across = [left + 1, (left + right) / 2, right - 1];
      if (across.some((x) => !document.elementFromPoint(x, (top + bottom) / 2)?.closest(".thanks-turkey"))) return "covered";
      const scale = line.getScreenCTM() as DOMMatrix;
      if (Number(line.getAttribute("font-size")) * Math.hypot(scale.a, scale.b) < 9) return "too small";
    }
    return "seen";
  }, words);

test("the angel who crosses has two eyes that can be seen all through her pass, and stays inside her box", async ({ page }) => {
  await open(page);
  await expect(page.locator(".strutter .speech")).toHaveText("Hark! The herald angels sing");
  for (const seconds of [0.3, 2, 3.9, 4.3, 4.8, 5.4, 7.5]) {
    await holdWalker(page, seconds);
    expect(await facesOf(page, WALKER), `at ${seconds} s`).toEqual(ANGEL);
    // Each part of her that sticks out of the box, which the box would cut off: its outline and by how many px.
    const outside = await page.locator(".strutter svg").evaluate((frame) => {
      const edge = frame.getBoundingClientRect();
      return [...frame.querySelectorAll("path, circle, ellipse, rect, text")].flatMap((part) => {
        const box = part.getBoundingClientRect();
        const over = Math.max(edge.left - box.left, edge.top - box.top, box.right - edge.right, box.bottom - edge.bottom);
        return over > 1 ? [`${part.outerHTML.slice(0, 60)} by ${over.toFixed(1)}`] : [];
      });
    });
    expect(outside, `inside her box at ${seconds} s`).toEqual([]);
  }
});

for (const [answer, words] of [
  ["Yes", "GOOD NEWS!"],
  ["No", "JOY TO YOU"],
] as const) {
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [1280, 760],
  ]) {
    test(`at ${width} wide, after a ${answer}, the nativity stands beside "Thank you" with "${words}" over it, every face in it has two eyes, and it covers none of the card's words`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await open(page);
      await reply(page, answer);
      await expect.poll(() => signSeen(page, words), { timeout: 8000 }).toBe("seen");
      await expect(page.locator(`${THANKS} .speech`)).toHaveText("Glory!");
      // The four faces of the stable, and no angel among them.
      expect(await facesOf(page, THANKS)).toEqual(NATIVITY);
      expect(await wordsUnderTheThanks(page), "light look").toEqual([]);
      await page.getByRole("button", { name: "Switch to the dark look" }).click();
      expect(await facesOf(page, THANKS), "dark look").toEqual(NATIVITY);
      expect(await wordsUnderTheThanks(page), "dark look").toEqual([]);
    });
  }
}

test("after a reply the page shows one nativity, beside the thanks, and the corner is the shepherd with his lamb, both with two eyes", async ({ page }) => {
  await open(page);
  expect(await facesOf(page, CORNER), "before a reply").toEqual(SHEPHERD);
  await expect(page.locator('[data-face="Mary"]'), "no nativity before a reply").toHaveCount(0);
  await reply(page, "Yes");
  await expect(page.locator('[data-face="Mary"]'), "one nativity").toHaveCount(1);
  await expect(page.locator(`${THANKS} [data-face="Mary"]`)).toHaveCount(1);
  expect(await facesOf(page, CORNER), "after a reply").toEqual(SHEPHERD);
});

// The box round every shape of a drawing, as it is drawn on the screen now.
const drawnBox = (page: Page, where: string) =>
  page.evaluate((where) => {
    const shapes = [...document.querySelectorAll(`${where} :is(path, circle, ellipse, rect)`)].map((shape) => shape.getBoundingClientRect());
    return {
      left: Math.min(...shapes.map((box) => box.left)),
      top: Math.min(...shapes.map((box) => box.top)),
      right: Math.max(...shapes.map((box) => box.right)),
      bottom: Math.max(...shapes.map((box) => box.bottom)),
    };
  }, where);

// Her pass, held at one moment: every move in her at that time, until the next hold.
const holdPass = (page: Page, ms: number) => page.evaluate((ms) => (window as unknown as HeldWalk).holdTheWalk(ms, 0), ms);

// What is drawn on top at the middle of her gown: her, or what lies over her, or "off the screen". The page's own
// ground, which covers the whole screen and has no colour, is nothing in the way.
const onTopOfHer = (page: Page) =>
  page.evaluate(() => {
    const lift = document.head.appendChild(document.createElement("style"));
    lift.textContent = ".strutter, .strutter * { pointer-events: auto !important }";
    try {
      const { left, top, width, height } = (document.querySelector(".strutter .angel-gown") as Element).getBoundingClientRect();
      const [x, y] = [left + width / 2, top + height / 2];
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return "off the screen";
      const ground = [document.documentElement, document.body, document.querySelector(".page")];
      const hit = document.elementsFromPoint(x, y).find((one) => !ground.includes(one));
      return hit?.closest(".strutter") ? "her" : (hit?.closest("[class]")?.getAttribute("class") ?? "nothing");
    } finally {
      lift.remove();
    }
  });

for (const [width, height, what] of [
  [390, 844, "a phone"],
  [1280, 760, "a computer"],
  [1280, 480, "a short window"],
  [844, 390, "a phone on its side"],
] as const) {
  test(`on ${what}, the angel flies over the shepherd in the corner, not behind him, and he stays where he is, in both looks`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    for (const look of ["light", "dark"]) {
      if (look === "dark") await page.getByRole("button", { name: "Switch to the dark look" }).click();
      let over = 0;
      for (let ms = 0; ms <= 9000; ms += 150) {
        await holdPass(page, ms);
        const [her, him] = [await drawnBox(page, ".strutter svg"), await drawnBox(page, CORNER)];
        if (her.right <= him.left || her.left >= him.right) continue;
        over += 1;
        expect(her.bottom, `${look}, at ${ms} ms: her lowest point over his highest`).toBeLessThanOrEqual(him.top);
        expect(await onTopOfHer(page), `${look}, at ${ms} ms`).toMatch(/^(her|off the screen)$/);
      }
      expect(over, `${look}: moments she is over the corner`).toBeGreaterThan(0);
      await expect(page.locator(CORNER)).not.toHaveClass(/fly|fall/);
    }
  });
}

test("on the light look's cream, the small angel at the card's foot keeps an edge on her white gown, and two eyes in both looks", async ({ page }) => {
  await open(page);
  await reply(page, "Yes");
  await page.locator(MAKER).first().scrollIntoViewIfNeeded();
  const angel = `${MAKER}:first-child`;
  const edge = await gownEdge(page, angel);
  expect(edge).not.toBeNull();
  expect(edge?.contrast, "contrast to the cream").toBeGreaterThanOrEqual(3);
  expect(edge?.wide, "px on the screen").toBeGreaterThanOrEqual(1);
  expect(await facesOf(page, angel), "light look").toEqual(ANGEL);
  await page.getByRole("button", { name: "Switch to the dark look" }).click();
  await page.locator(angel).scrollIntoViewIfNeeded();
  expect(await facesOf(page, angel), "dark look").toEqual(ANGEL);
});

test("for a person who asked for less motion, no angel crosses, and the nativity beside the thanks holds still", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, reducedMotion: "reduce" });
  await context.addInitScript(() => localStorage.setItem("flight", "seen"));
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await reply(page, "Yes");
  await expect(page.locator(WALKER)).toBeHidden();
  expect(await page.locator(THANKS).evaluate((nativity) => nativity.getAnimations({ subtree: true }).length)).toBe(0);
  expect(await facesOf(page, THANKS)).toEqual(NATIVITY);
  await context.close();
});
