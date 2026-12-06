import { execFileSync } from "node:child_process";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE, HOST_CODE, STILL } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";
import { ownSizeOnly } from "./own-size";

// Around the card and after a reply (slice 5, part B): the house photo, the leaves, the pumpkin, the large
// turkey, and the reveal. These tests ask for motion; every other browser test runs with reduced motion.

test.use({ contextOptions: { reducedMotion: "no-preference" } });
test.beforeEach(aFreshEvent);
// These browsers have seen the flight: it plays once for a browser, and has tests of its own (flight.spec.ts).
const seenTheFlight = () => {
  try {
    localStorage.setItem("flight", "seen");
  } catch {
    // a browser that keeps nothing
  }
};
test.beforeEach(async ({ context }) => {
  await context.addInitScript(seenTheFlight);
});

const state = (page: Page) => page.evaluate(() => document.body.className);
const words = (page: Page) => page.evaluate(() => [document.getElementById("encore-title")?.textContent, document.getElementById("encore-line")?.textContent]);
const cardShows = (page: Page) => page.locator(".card").evaluate((card) => Number(getComputedStyle(card).opacity));

async function sayYes(page: Page, household: string) {
  await page.getByText("Yes", { exact: true }).click();
  await page.getByLabel("Last name").fill(household);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("2");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill("Two of us");
  await page.getByRole("button", { name: "Next" }).click();
  await page.locator('#dishes label:has(input[value="rolls"])').click();
}

async function withMotion(browser: Browser, baseURL: string | undefined, size: { width: number; height: number } | null) {
  const context = await browser.newContext({ baseURL, reducedMotion: "no-preference", ...(size ? { viewport: size } : {}) });
  await context.addInitScript(seenTheFlight);
  return context.newPage();
}

test("the house photo is behind the card and behind the link, with the leaves, the pumpkin, and the card over it", async ({ page, browser, baseURL }) => {
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  // The photo is the ground of the whole window. It is this site's own picture.
  const ground = await page.locator(".bg").evaluate((el) => [getComputedStyle(el).backgroundImage, getComputedStyle(el).position]);
  expect(ground[0]).toContain("/api/photo");
  expect(ground[1]).toBe("fixed");
  const photo = await page.request.get("/api/photo");
  // No browser and no cache keeps it: a browser that has lost the link must not still have the photo.
  expect([photo.status(), photo.headers()["content-type"], photo.headers()["cache-control"]]).toEqual([200, "image/jpeg", "no-store"]);
  // A visitor with no link gets the locked answer, not the photo.
  const stranger = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  expect((await stranger.request.get("/api/photo")).status()).toBe(403);
  await stranger.context().close();
  // The same browser, once its link is gone: the photo is asked for again, and is refused. It is not in a cache.
  const once = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await once.goto(`/?k=${GUEST_CODE}`);
  await expect(once.getByRole("heading", { level: 1 })).toBeVisible();
  await once.context().clearCookies();
  const again = await once.evaluate(async () => (await fetch("/api/photo")).status);
  expect(again).toBe(403);
  await once.context().close();
  // Around the card: twenty-one things fall, a pumpkin is in the corner, and all of it is for the eye only.
  await expect(page.locator(".leaves .leaf")).toHaveCount(21);
  await expect(page.locator(".pumpkin")).toBeVisible();
  await expect(page.locator(".scene")).toHaveAttribute("aria-hidden", "true");
  // The card is over the photo and the leaves: a tap in the middle of the card reaches the card.
  const onCard = await page.evaluate(() => {
    const box = document.querySelector(".card")?.getBoundingClientRect();
    return box ? Boolean(document.elementFromPoint(box.left + box.width / 2, box.top + 60)?.closest(".card")) : false;
  });
  expect(onCard).toBe(true);
  // Nothing around the card takes a tap, and nothing makes the page wider than the screen.
  expect(await page.locator(".leaves, .pumpkin, .strutter, .encore").evaluateAll((all) => all.map((one) => getComputedStyle(one).pointerEvents))).toEqual(["none", "none", "none", "none"]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  // On a wide window the card stands to the left, so that the house can be seen beside it.
  const [card, wide] = [await page.locator(".card").boundingBox(), page.viewportSize()?.width ?? 0];
  if (card && wide >= 900) expect(card.x + card.width).toBeLessThan(wide * 0.6);
  else if (card) expect(Math.abs(card.x + card.width / 2 - wide / 2)).toBeLessThan(4);
});

test("after a reply the card dips away, the house shows with the words, and the card comes back at the thanks", async ({ page }) => {
  await page.goto(`/?k=${GUEST_CODE}`);
  await sayYes(page, "Rowan");
  const began = Date.now();
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect.poll(() => state(page)).toBe("revealing");
  expect(await words(page)).toEqual(["See you at Harvest Supper!", "The Rowan family · 2 coming"]);
  // Sparks and a shower of leaves, while the card is away.
  expect(await page.locator("#encore-fx .spark").count()).toBe(30);
  expect(await page.locator("#encore-fx .shower").count()).toBe(22);
  // The thanks takes the form's place while the card is out of sight.
  const whenThanksCame = await page.waitForFunction(() => (document.querySelector(".thanks h2") ? [document.body.className, getComputedStyle(document.querySelector(".card") as Element).opacity] : null));
  const [stillAway, shown] = (await whenThanksCame.jsonValue()) as [string, string];
  expect(stillAway).toBe("revealing");
  expect(Number(shown)).toBeLessThan(0.2);
  // Then the card comes back, about three seconds after the reply.
  await expect.poll(() => state(page), { timeout: 6000 }).toBe("");
  expect(Date.now() - began).toBeGreaterThan(2400);
  expect(await cardShows(page)).toBe(1);
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  expect(await page.locator("#encore-fx > *").count()).toBe(0);
  // The page is at the thanks, not somewhere the moved card had been.
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeInViewport();
  // With motion on, the ring on this household's own plate glows, and no other plate's does.
  const glows = await page.locator(".plate").evaluateAll((all) => all.map((plate) => [plate.querySelector(".who")?.textContent, getComputedStyle(plate.querySelector("svg") as Element).animationName]));
  expect(glows).toEqual([
    ["Alder", "none"],
    ["Alder", "none"],
    ["Rowan", "glow"],
  ]);
  // After a yes the large turkey walks.
  await expect(page.locator(".strutter.go")).toHaveCount(1, { timeout: 6000 });
  // The card takes taps again.
  await page.getByRole("button", { name: "Change your reply" }).click();
  await expect(page.getByLabel("Last name")).toHaveValue("Rowan");
});

test("a tap ends a reveal early; a reply that says no has its own words", async ({ page }) => {
  await page.goto(`/?k=${GUEST_CODE}`);
  await page.getByText("No", { exact: true }).click();
  await page.getByLabel("Last name").fill("Rowan");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect.poll(() => state(page)).toBe("revealing");
  expect(await words(page)).toEqual(["We'll miss you", "The Rowan family"]);
  const began = Date.now();
  await page.waitForTimeout(250);
  await page.mouse.click(5, 5);
  await expect.poll(() => state(page)).toBe("");
  expect(Date.now() - began).toBeLessThan(1500);
  await expect(page.locator("#thanks-line")).toHaveText("We received your reply. We'll miss you this year.");
  expect(await cardShows(page)).toBe(1);
});

test("a family that comes back, and the host, open on the house with their words; the card comes up after", async ({ page, browser, baseURL }) => {
  await page.goto(`/?k=${GUEST_CODE}`);
  await sayYes(page, "Rowan");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  // The reply is saved (its reveal begins), and the reveal has run its course.
  await expect.poll(() => state(page)).toBe("revealing");
  await expect.poll(() => state(page), { timeout: 6000 }).toBe("");
  // The same browser comes back: the house first, with "Welcome back" and the days to go.
  await page.reload();
  await expect.poll(() => state(page)).toBe("arriving");
  const [title, line] = await words(page);
  expect(title).toBe("Welcome back");
  expect(line).toMatch(/^\d+ days to go$/);
  // The card is not shown before the house.
  expect(await cardShows(page)).toBeLessThan(0.2);
  await expect.poll(() => state(page), { timeout: 6000 }).toBe("");
  expect(await cardShows(page)).toBe(1);
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();

  const host = await withMotion(browser, baseURL, page.viewportSize());
  await host.goto(`/?host=${HOST_CODE}`);
  await expect(host.getByRole("heading", { name: "Your invitations" })).toBeVisible();
  expect(await state(host)).toBe("");
  // A tap loads the page again: the page is read only once that load has asked for its invitation.
  const loaded = host.waitForResponse((response) => new URL(response.url()).pathname === "/api/invite");
  await host.getByRole("button", { name: /^Harvest Supper/ }).click();
  await loaded;
  await expect.poll(() => state(host)).toBe("arriving");
  const hosts = await words(host);
  expect(hosts[0]).toBe("You're in host mode");
  expect(hosts[1]).toMatch(/^1 family coming · \d+ days to go$/);
  await host.mouse.click(5, 5);
  await expect.poll(() => state(host)).toBe("");
  await expect(host.getByText("Host mode")).toBeVisible();
  await host.context().close();

  // A new visitor has no arrival: the card is there at once.
  const fresh = await withMotion(browser, baseURL, page.viewportSize());
  await fresh.goto(`/?k=${GUEST_CODE}`);
  await expect(fresh.getByText("Can you make it?")).toBeVisible();
  expect([await state(fresh), await cardShows(fresh)]).toEqual(["", 1]);
  await fresh.context().close();
});

test("a person who asked for less motion gets a still page: no reveal, no falling leaf, no walking turkey", async ({ browser, baseURL }) => {
  const page = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await sayYes(page, "Rowan");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  // The thanks is there at once, and the card never left.
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  expect([await state(page), await cardShows(page)]).toEqual(["", 1]);
  expect(await page.locator(".leaf, .strutter").evaluateAll((all) => all.every((one) => getComputedStyle(one).display === "none"))).toBe(true);
  // The photo and the pumpkin are still there.
  await expect(page.locator(".pumpkin")).toBeVisible();
  expect(await page.locator(".bg").evaluate((el) => getComputedStyle(el).backgroundImage)).toContain("/api/photo");
  // A return visit has no arrival either.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  expect(await state(page)).toBe("");
  await page.context().close();
});

// The walk across the bottom as the browser draws it, from the page's first moment: each time it starts, ends, or is
// cut short.
const watchTheWalk = () => {
  const seen = window as unknown as { walk: string[] };
  seen.walk = [];
  for (const kind of ["animationstart", "animationend", "animationcancel"])
    document.addEventListener(kind, (event) => {
      if ((event as AnimationEvent).animationName === "strut" && (event.target as Element).classList.contains("strutter")) seen.walk.push(kind.slice(9));
    });
};
const walk = (page: Page) => page.evaluate(() => (window as unknown as { walk: string[] }).walk);

test("the walk after a yes goes all the way across: the page's next walk comes 26 seconds after it", async ({ page }) => {
  // Two walks of 9 s each, on the browser's own time.
  test.setTimeout(60_000);
  // The page's clock is held still, and the test moves it on. The walk itself moves on the browser's own time.
  await page.clock.install({ time: new Date("2026-11-20T12:00:00") });
  await page.clock.pauseAt(new Date("2026-11-20T12:00:01"));
  await page.addInitScript(watchTheWalk);
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  // The first walk goes across, and the guest replies 20 seconds after the page opened.
  await page.clock.runFor(20_000);
  await expect.poll(() => walk(page), { timeout: 15_000 }).toEqual(["start", "end"]);
  await sayYes(page, "Rowan");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect.poll(() => state(page)).toBe("revealing");
  const before = (await walk(page)).length;
  const since = async () => (await walk(page)).slice(before);
  // The thanks comes while the card is away, and the walk 1.5 seconds after it.
  await page.clock.runFor(1750 + 1500);
  await expect.poll(since).toEqual(["start"]);
  // Almost 26 seconds on the page's clock: nothing starts the walk again, and it reaches the far side.
  await page.clock.runFor(25_999);
  await expect.poll(since, { timeout: 15_000 }).toEqual(["start", "end"]);
  // At 26 seconds, the next walk.
  await page.clock.runFor(1);
  await expect.poll(since).toEqual(["start", "end", "start"]);
});

// What happened on this page, kept from its first moment, so that a thing that is over is still known: was
// the pumpkin ever sent flying, how high did its top get in the flight (in points from the top of the screen),
// and has the turkey's walk ended?
const watchTheScene = () => {
  const seen = window as { flew?: boolean; walked?: boolean; highest?: number };
  new MutationObserver(() => {
    if (document.querySelector(".pumpkin.fly")) seen.flew = true;
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ["class"] });
  const measure = () => {
    const flying = document.querySelector(".pumpkin.fly");
    if (flying) seen.highest = Math.min(seen.highest ?? Number.POSITIVE_INFINITY, flying.getBoundingClientRect().top);
    requestAnimationFrame(measure);
  };
  requestAnimationFrame(measure);
  // The turkey's own movement, not the waddle of the picture inside it.
  document.addEventListener("animationend", (event) => {
    if ((event.target as Element).classList?.contains("strutter")) seen.walked = true;
  });
};
const flew = (page: Page) => page.evaluate(() => Boolean((window as { flew?: boolean }).flew));
const walked = (page: Page) => page.evaluate(() => Boolean((window as { walked?: boolean }).walked));

test("the walking turkey bumps the pumpkin: it is lobbed off the screen, a new one falls from the sky, and it is home; it stays while a guest types", async ({ page, browser, baseURL }) => {
  test.setTimeout(60_000);
  await page.addInitScript(watchTheScene);
  // A second guest, who is typing a last name when the turkey comes by; and a third, who starts to type while
  // the pumpkin is in the air.
  const [typing, late] = [await withMotion(browser, baseURL, null), await withMotion(browser, baseURL, null)];
  await typing.addInitScript(watchTheScene);
  await Promise.all([page, typing, late].map((one) => one.goto(`/?k=${GUEST_CODE}`)));
  await typing.getByText("Yes", { exact: true }).click();
  await expect(typing.getByLabel("Last name")).toBeFocused();

  const pumpkin = page.locator(".pumpkin");
  // Its place at rest: when its entry (a second and a bit) is over, and long before the turkey comes.
  await page.waitForTimeout(1300);
  const corner = await pumpkin.boundingBox();
  const layer = (what: string) => page.locator(what).evaluate((el) => Number(getComputedStyle(el).zIndex));
  await expect(pumpkin).toHaveClass(/fly/, { timeout: 15_000 });
  // At rest the pumpkin is in front of the card. In the air it is behind it: it crosses the house, never the form.
  expect(await layer(".pumpkin")).toBeLessThan(await layer(".page"));
  // The third guest starts to type under it. It goes on behind the card, where it disturbs nothing.
  await expect(late.locator(".pumpkin")).toHaveClass(/fly|fall/, { timeout: 15_000 });
  await late.getByText("Yes", { exact: true }).click();
  await expect(late.getByLabel("Last name")).toBeFocused();
  expect(await late.locator(".pumpkin").evaluate((el) => [/fly|fall/.test(el.className.baseVal), Number(getComputedStyle(el).zIndex)])).toEqual([true, 1]);
  // That guest then asks the device for less motion, in the middle of it: the drawing is cut short, and the
  // pumpkin is back in its corner, in front, with nothing left on.
  await late.emulateMedia({ reducedMotion: "reduce" });
  await expect(late.locator(".pumpkin")).not.toHaveClass(/fly|fall|home/, { timeout: 2_000 });
  expect(await late.locator(".pumpkin").evaluate((el) => Number(getComputedStyle(el).zIndex))).toBe(3);
  await late.context().close();

  // Then a new one falls from the sky, in the pumpkin's own corner, still behind the card.
  await expect(pumpkin).toHaveClass(/fall/, { timeout: 5_000 });
  // The lob was high: at its top the pumpkin was in the highest sixth of the screen.
  const height = page.viewportSize()?.height ?? 0;
  expect(await page.evaluate(() => (window as { highest?: number }).highest ?? Number.POSITIVE_INFINITY)).toBeLessThan(height / 6);
  expect((await pumpkin.boundingBox())?.y ?? 0).toBeLessThan(corner?.y ?? 0);
  expect(await layer(".pumpkin")).toBeLessThan(await layer(".page"));
  // It lands and is home: where it was, in front again, for the next walk.
  await expect(pumpkin).toHaveClass(/home/, { timeout: 6_000 });
  expect(await layer(".pumpkin")).toBeGreaterThan(await layer(".page"));
  // (Within a few points: at rest it sways, and its edges move with the sway.)
  const off = async () => {
    const now = await pumpkin.boundingBox();
    return Math.max(Math.abs((now?.x ?? 0) - (corner?.x ?? -99)), Math.abs((now?.y ?? 0) - (corner?.y ?? -99)));
  };
  await expect.poll(off, { timeout: 3_000 }).toBeLessThan(8);
  expect(await flew(page)).toBe(true);
  // It took no tap on its way, and a screen reader does not hear it.
  expect(await pumpkin.evaluate((el) => [getComputedStyle(el).pointerEvents, el.getAttribute("aria-hidden")])).toEqual(["none", "true"]);

  // For the guest who types, the turkey walked past and the pumpkin stayed.
  await expect.poll(() => walked(typing), { timeout: 20_000 }).toBe(true);
  await expect(typing.getByLabel("Last name")).toBeFocused();
  expect(await flew(typing)).toBe(false);
  await typing.context().close();
});

// The pumpkin, frame by frame, for a while: how strong it is drawn, whether it moved off its corner, and whether it is
// wholly in the window. Kept in the page, and read after.
type Frame = { opacity: number; translate: string; inside: boolean };
const watchTheCorner = (page: Page, ms: number) =>
  page.evaluate(
    (ms) =>
      new Promise<Frame[]>((done) => {
        const frames: Frame[] = [];
        const until = performance.now() + ms;
        const look = () => {
          const corner = document.querySelector(".pumpkin") as Element;
          const style = getComputedStyle(corner);
          frames.push({ opacity: Number(style.opacity), translate: style.translate, inside: corner.getBoundingClientRect().bottom <= innerHeight });
          if (performance.now() < until) requestAnimationFrame(look);
          else done(frames);
        };
        requestAnimationFrame(look);
      }),
    ms,
  );
const strength = (page: Page) => page.locator(".pumpkin").evaluate((corner) => Number(getComputedStyle(corner).opacity));
const SEE_THROUGH = 0.12;

test("where the card is over the pumpkin's corner, the pumpkin stays in its corner, see-through, and is not bumped; it is at full strength again when the card has moved on", async ({ browser, baseURL }) => {
  ownSizeOnly();
  // A screen so short that the first card reaches its foot, as a long form does on a phone.
  const page = await withMotion(browser, baseURL, { width: 390, height: 380 });
  await page.addInitScript(watchTheScene);
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const at = await page.locator(".pumpkin").boundingBox();
  const under = await page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest(".card")), [(at?.x ?? 0) + (at?.width ?? 0) / 2, (at?.y ?? 0) + (at?.height ?? 0) / 2]);
  expect(under).toBe(true);
  await expect.poll(() => strength(page), { timeout: 3_000 }).toBe(SEE_THROUGH);
  // It stays so, in its corner, while the card is there.
  expect((await watchTheCorner(page, 1500)).filter((frame) => frame.opacity !== SEE_THROUGH || frame.translate !== "none" || !frame.inside)).toEqual([]);
  // The fade is the opacity, never a filter: Safari on an iPad kept drawing a filter fade after it was taken off.
  expect(await page.locator(".pumpkin").evaluate((corner) => getComputedStyle(corner).filter)).toBe("drop-shadow(rgba(0, 0, 0, 0.35) 0px 8px 10px)");
  await expect.poll(() => walked(page), { timeout: 20_000 }).toBe(true);
  expect(await flew(page)).toBe(false);
  // A taller screen: the card ends above the corner. The pumpkin comes back to full strength, and is seen on its way.
  await page.setViewportSize({ width: 390, height: 844 });
  const frames = await watchTheCorner(page, 1200);
  expect(frames.at(-1)?.opacity).toBe(1);
  expect(frames.filter((frame) => frame.opacity > SEE_THROUGH && frame.opacity < 1).length).toBeGreaterThan(2);
  expect(frames.filter((frame) => frame.translate !== "none" || !frame.inside)).toEqual([]);
  await page.context().close();
});

test("with less motion the pumpkin fades out of the card's way and comes back with no step between", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const page = await (await browser.newContext({ ...STILL, baseURL, viewport: { width: 390, height: 380 } })).newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect.poll(() => strength(page), { timeout: 3_000 }).toBe(SEE_THROUGH);
  await page.setViewportSize({ width: 390, height: 844 });
  const frames = await watchTheCorner(page, 1200);
  expect(frames.at(-1)?.opacity).toBe(1);
  // Each frame it is see-through or at full strength: nothing in between.
  expect(frames.filter((frame) => frame.opacity !== SEE_THROUGH && frame.opacity !== 1)).toEqual([]);
  await page.context().close();
});

test("where the card is over the corner as the page opens, the pumpkin comes in, then fades: it never jumps from full strength to see-through", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const context = await browser.newContext({ baseURL, reducedMotion: "no-preference", viewport: { width: 390, height: 380 } });
  await context.addInitScript(seenTheFlight);
  // How strong the pumpkin is drawn, each frame from the first, for 2.5 seconds.
  await context.addInitScript(() => {
    const seen = window as { strengths?: number[] };
    seen.strengths = [];
    const look = () => {
      const corner = document.querySelector(".pumpkin");
      if (corner) seen.strengths?.push(Number(getComputedStyle(corner).opacity));
      if (performance.now() < 2500) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect.poll(() => page.evaluate(() => performance.now()), { timeout: 10_000 }).toBeGreaterThan(2600);
  const strengths = await page.evaluate(() => (window as { strengths?: number[] }).strengths ?? []);
  expect(strengths.at(-1)).toBe(SEE_THROUGH);
  // A fade, seen on its way: frames between see-through and full strength after it was at full strength.
  const full = strengths.indexOf(1);
  expect(full).toBeGreaterThan(-1);
  expect(strengths.slice(full).filter((one) => one > SEE_THROUGH && one < 1).length).toBeGreaterThan(2);
  // No drop from one frame to the next as large as half the way.
  const drops = strengths.slice(1).map((one, nth) => strengths[nth] - one);
  expect(Math.max(...drops)).toBeLessThan(0.5);
  await context.close();
});

test("a modal dialog over the page leaves the pumpkin as the card under it has it: see-through on a phone in Practice, before, during, and after; at full strength beside the card in the Event panel on a computer", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const phone = await (await browser.newContext({ ...STILL, baseURL, viewport: { width: 320, height: 568 } })).newPage();
  await phone.goto(`/?host=${HOST_CODE}`);
  // The list draws the Practice link first, then its rows, which push the link down: a click before then can land on
  // a row. "New invitation" is enabled once the rows are in (practice.spec.ts, openPractice).
  await expect(phone.getByRole("button", { name: "+ New invitation" })).toBeEnabled();
  await phone.getByRole("link", { name: "Practice" }).click();
  await expect(phone.getByRole("heading", { level: 1 })).toHaveText("Practice Party");
  await expect.poll(() => strength(phone), { timeout: 3_000 }).toBe(SEE_THROUGH);
  const bar = phone.getByRole("region", { name: "Practice", exact: true });
  await bar.getByRole("button", { name: /^Look: / }).click();
  await bar.getByRole("menuitem", { name: /^All looks/ }).click();
  await expect(phone.getByRole("dialog", { name: "Choose a look" })).toBeVisible();
  // Longer than two of the corner's looks (scene.ts, every 400 ms).
  await phone.waitForTimeout(1000);
  expect(await strength(phone)).toBe(SEE_THROUGH);
  // Each frame from the close on.
  const afterClose = await phone.evaluate(
    () =>
      new Promise<number[]>((done) => {
        const strengths: number[] = [];
        (document.querySelector("dialog:modal .look-close") as HTMLButtonElement).click();
        const until = performance.now() + 900;
        const look = () => {
          strengths.push(Number(getComputedStyle(document.querySelector(".pumpkin") as Element).opacity));
          if (performance.now() < until) requestAnimationFrame(look);
          else done(strengths);
        };
        requestAnimationFrame(look);
      }),
  );
  await expect(phone.getByRole("dialog", { name: "Choose a look" })).toBeHidden();
  expect(afterClose.filter((one) => one !== SEE_THROUGH)).toEqual([]);
  await phone.context().close();

  const computer = await (await browser.newContext({ ...STILL, baseURL, viewport: { width: 1280, height: 800 } })).newPage();
  await computer.goto(`/?host=${HOST_CODE}`);
  await computer.getByRole("button", { name: /^Harvest Supper/ }).click();
  await expect(computer.getByText("Host mode", { exact: true })).toBeVisible();
  await computer.getByRole("button", { name: "Event", exact: true }).click();
  const panel = computer.locator('.hostpanel[aria-label="Event"]');
  await panel.getByRole("button", { name: "Edit" }).click();
  await panel.getByRole("button", { name: /^Look/ }).first().click();
  await panel.getByRole("button", { name: /^Look: / }).click();
  await panel.getByRole("menuitem", { name: /^All looks/ }).click();
  await expect(computer.getByRole("dialog", { name: "Choose a look" })).toBeVisible();
  await computer.waitForTimeout(1000);
  expect(await strength(computer)).toBe(1);
  await computer.keyboard.press("Escape");
  await expect(computer.getByRole("dialog", { name: "Choose a look" })).toBeHidden();
  expect(await strength(computer)).toBe(1);
  await computer.context().close();
});

test("the look picker's short list over the corner leaves the pumpkin as the card under it has it: see-through on a phone in Practice, each frame while it is open and after it closes", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const phone = await (await browser.newContext({ ...STILL, baseURL, viewport: { width: 320, height: 568 } })).newPage();
  await phone.goto(`/?host=${HOST_CODE}`);
  await expect(phone.getByRole("button", { name: "+ New invitation" })).toBeEnabled();
  await phone.getByRole("link", { name: "Practice" }).click();
  await expect(phone.getByRole("heading", { level: 1 })).toHaveText("Practice Party");
  await expect.poll(() => strength(phone), { timeout: 3_000 }).toBe(SEE_THROUGH);
  const bar = phone.getByRole("region", { name: "Practice", exact: true });
  await bar.getByRole("button", { name: /^Look: / }).click();
  await expect(bar.getByRole("menu")).toBeVisible();
  // The list lies over each of the five places the corner asks of (scene.ts, cardOver): no part of the card answers.
  const underTheList = await phone.evaluate(() => {
    const at = (document.querySelector(".pumpkin") as Element).getBoundingClientRect();
    return [
      [0.5, 0.5],
      [0.2, 0.25],
      [0.8, 0.25],
      [0.2, 0.8],
      [0.8, 0.8],
    ].map(([x, y]) => Boolean(document.elementFromPoint(at.left + at.width * x, at.top + at.height * y)?.closest('[role="menu"]')));
  });
  expect(underTheList).toEqual([true, true, true, true, true]);
  // Longer than two of the corner's looks (Scene.tsx, every 400 ms).
  expect((await watchTheCorner(phone, 1200)).filter((frame) => frame.opacity !== SEE_THROUGH)).toEqual([]);
  const afterClose = await phone.evaluate(
    () =>
      new Promise<number[]>((done) => {
        const strengths: number[] = [];
        (document.querySelector('.practice-bar [aria-haspopup="menu"]') as HTMLButtonElement).click();
        const until = performance.now() + 900;
        const look = () => {
          strengths.push(Number(getComputedStyle(document.querySelector(".pumpkin") as Element).opacity));
          if (performance.now() < until) requestAnimationFrame(look);
          else done(strengths);
        };
        requestAnimationFrame(look);
      }),
  );
  await expect(bar.getByRole("menu")).toBeHidden();
  expect(afterClose.filter((one) => one !== SEE_THROUGH)).toEqual([]);
  await phone.context().close();
});

test("on a computer, the turkey bumps the pumpkin beside the card, and not while a modal dialog lies over the page", async ({ browser, baseURL }) => {
  ownSizeOnly();
  test.setTimeout(90_000);
  const page = await withMotion(browser, baseURL, { width: 1280, height: 800 });
  await page.addInitScript(watchTheScene);
  await page.goto(`/?host=${HOST_CODE}`);
  await page.getByRole("button", { name: /^Harvest Supper/ }).click();
  await expect(page.getByText("Host mode", { exact: true })).toBeVisible();
  await expect.poll(() => flew(page), { timeout: 30_000 }).toBe(true);
  await expect.poll(() => walked(page), { timeout: 10_000 }).toBe(true);
  await page.getByRole("button", { name: "Event", exact: true }).click();
  const panel = page.locator('.hostpanel[aria-label="Event"]');
  await panel.getByRole("button", { name: "Edit" }).click();
  await panel.getByRole("button", { name: /^Look/ }).first().click();
  await panel.getByRole("button", { name: /^Look: / }).click();
  await panel.getByRole("menuitem", { name: /^All looks/ }).click();
  const looks = page.getByRole("dialog", { name: "Choose a look" });
  await expect(looks).toBeVisible();
  // The dialog opens with the focus in its search box, and a person who types is never bumped: they move on to the looks.
  await looks.locator('[aria-current="true"]').focus();
  await expect.poll(() => page.evaluate(() => document.querySelector(".pumpkin.fly, .pumpkin.fall") === null), { timeout: 10_000 }).toBe(true);
  expect(await strength(page)).toBe(1);
  await page.evaluate(() => Object.assign(window, { flew: false, walked: false }));
  await expect.poll(() => walked(page), { timeout: 30_000 }).toBe(true);
  expect(await flew(page)).toBe(false);
  await page.context().close();
});

test("a person who asked for less motion keeps the pumpkin in its corner", async ({ browser, baseURL }) => {
  const still = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await still.addInitScript(watchTheScene);
  await still.goto(`/?k=${GUEST_CODE}`);
  await expect(still.getByRole("heading", { level: 1 })).toBeVisible();
  // Longer than the wait before the first walk: no walk began, so nothing reached the pumpkin.
  await still.waitForTimeout(3500);
  expect(await still.locator(".strutter.go").count()).toBe(0);
  expect(await flew(still)).toBe(false);
  await still.context().close();
});

test("the sound button switches the sound off and on, and the choice is still there after a reload", async ({ page }) => {
  await page.goto(`/?k=${GUEST_CODE}`);
  // The two buttons of the card are a pair in its top corner, and neither is cut off.
  const [sound, look] = [page.getByRole("button", { name: "Switch the sound off" }), page.getByRole("button", { name: /^Switch to the (dark|light) look$/ })];
  const [a, b, card] = [await sound.boundingBox(), await look.boundingBox(), await page.locator(".card").boundingBox()];
  expect(Math.round(a?.y ?? 0)).toBe(Math.round(b?.y ?? -1));
  expect((a?.x ?? 0) + (a?.width ?? 0)).toBeLessThanOrEqual(b?.x ?? 0);
  expect((b?.x ?? 0) + (b?.width ?? 0)).toBeLessThanOrEqual((card?.x ?? 0) + (card?.width ?? 0));
  await sound.click();
  await expect(page.getByRole("button", { name: "Switch the sound on" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("sound"))).toBe("off");
  await page.reload();
  await page.getByRole("button", { name: "Switch the sound on" }).click();
  await expect(page.getByRole("button", { name: "Switch the sound off" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("sound"))).toBe("on");
});

test("the maker's line stands between its two turkeys, with the room at the card's foot shared out evenly", async ({ page }) => {
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.locator(".made-by")).toHaveText("Built by Matt Pergolski");
  // From the row's edge to a turkey, from a turkey to the words, and the same again on the other side.
  const spaces = () =>
    page.locator(".made-by-row").evaluate((row) => {
      const edges = (el: Element) => [el.getBoundingClientRect().left, el.getBoundingClientRect().right];
      const [[left, right], [a, b, c]] = [edges(row), [...row.children].map(edges)];
      return [a[0] - left, b[0] - a[1], c[0] - b[1], right - c[1]];
    });
  const even = await spaces();
  expect(Math.max(...even) - Math.min(...even)).toBeLessThanOrEqual(2);
  expect(Math.min(...even)).toBeGreaterThan(12);
});

test("on the narrowest phone the card's two buttons, the maker's line, and what the turkeys say all stay inside the card", async ({ browser, baseURL }) => {
  ownSizeOnly();
  const context = await browser.newContext({ ...STILL, baseURL, viewport: { width: 320, height: 568 } });
  const page = await context.newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const box = async (what: string) => {
    const at = await page.locator(what).first().boundingBox();
    return { left: at?.x ?? 0, right: (at?.x ?? 0) + (at?.width ?? 0) };
  };
  const card = await box(".card");
  // The top row: the words, then the sound button, then the look button, and no one over another.
  const [words, sound, look] = [await box(".eyebrow"), await box(".sound-button"), await box(".look-button")];
  expect(words.right).toBeLessThanOrEqual(sound.left);
  expect(sound.right).toBeLessThanOrEqual(look.left);
  expect(look.right).toBeLessThanOrEqual(card.right);
  // The foot: a turkey, the words, a turkey, with room between them; and each turkey's words inside the card.
  // (A page with less motion shows both at once.)
  const parts = await page.locator(".made-by-row > *").evaluateAll((els) => els.map((el) => [el.getBoundingClientRect().left, el.getBoundingClientRect().right]));
  expect(parts[0][1]).toBeLessThan(parts[1][0]);
  expect(parts[1][1]).toBeLessThan(parts[2][0]);
  for (const says of await page.locator(".made-by-row .speech").evaluateAll((els) => els.map((el) => [el.getBoundingClientRect().left, el.getBoundingClientRect().right]))) {
    expect(says[0]).toBeGreaterThanOrEqual(card.left);
    expect(says[1]).toBeLessThanOrEqual(card.right);
  }
  await context.close();
});

test("in Santa's theme, with the sound on, the sleigh's first pass asks for the sleigh bells, and the site gives them as audio", async ({ page }) => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'christmas-santa'"], { env: onThisMachine(), stdio: "pipe" });
  await page.addInitScript(seenTheFlight);
  const bells = page.waitForResponse((answer) => /\/static\/assets\/sleigh-bells-[\w-]+\.m4a$/.test(new URL(answer.url()).pathname), { timeout: 20000 });
  await page.goto(`/?k=${GUEST_CODE}`);
  // A tap lets the page make sound; the sleigh's first pass comes a moment after the card shows.
  await page.getByRole("heading", { level: 1 }).click();
  const answer = await bells;
  expect(answer.status()).toBe(200);
  expect(answer.headers()["content-type"]).toMatch(/^audio\//);
  expect((await answer.body()).length).toBeGreaterThan(10000);
});
