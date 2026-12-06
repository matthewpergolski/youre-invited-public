import { execFileSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";
import { DATABASE } from "../playwright.config";
import { onThisMachine } from "./fresh";
import { demo } from "./narrate";
import { guestHeaders, openAsHost } from "./open-host";

const wearing = (theme: string) =>
  execFileSync("psql", ["--quiet", DATABASE, "--command", `update events_event set theme = '${theme}'`], {
    env: onThisMachine(),
    stdio: "pipe",
  });

// "Watch the flight again", and the wait until it has landed on the card. With less motion there is no flight.
async function theFlight(page: Page) {
  await page.goto("/?flight=1");
  await page.waitForFunction(() => matchMedia("(prefers-reduced-motion: reduce)").matches || document.querySelector(".voyage-done"), null, {
    timeout: 25_000,
  });
}

// The welcome runs by itself, then the card comes up. It begins only once the page has its invitation, and a paced
// press waits until it has ended, so each page notes that it began. With less motion there is no welcome.
const noteTheWelcome = () =>
  new MutationObserver(() => {
    if (document.body?.classList.contains("arriving")) Object.assign(window, { welcomed: true });
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ["class"] });

async function theWelcome(page: Page) {
  const began = () => matchMedia("(prefers-reduced-motion: reduce)").matches || "welcomed" in window;
  await page.waitForFunction(began, null, { timeout: 10_000 });
  await page.waitForFunction(() => !document.body.classList.contains("arriving"), null, { timeout: 10_000 });
}

demo(
  "the look's mascot crosses the opening flight, and greets on the welcome",
  {
    tldr: "Each look's mascot now greets the visitor once: it crosses the opening flight, or pops up on the welcome.",
    who: "It is for every guest and host, in every look.",
    how: [
      "On a first visit, the mascot of the look crosses the opening flight and says its line.",
      "One that flies crosses in front of the globe. One that walks crosses the clouds.",
      "On a later visit there is no flight. The mascot pops up beside the welcome words.",
    ],
  },
  async ({ page, say }) => {
    const heading = page.getByRole("heading", { level: 1 });
    await page.addInitScript(noteTheWelcome);
    await say("This invitation is in the Thanksgiving look. Watch the flight. At the end, the turkey walks on the clouds.");
    await theFlight(page);
    await say("The turkey crossed once, and then the card came at its usual time.", heading);

    wearing("christmas-santa");
    await say("Now the same invitation, in Santa's look. Santa's sleigh glides across in front of the globe.");
    await theFlight(page);
    await say("The sleigh crossed as Earth showed. The flight itself did not change.", heading);

    const { stamp } = await (await page.request.get("/api/invite")).json();
    const reply = { coming: true, household: "Maple", headcount: 2, names: "Tom and Ann", dishes: ["rolls"], stamp };
    expect((await page.request.post("/api/reply", { data: reply, headers: await guestHeaders(page) })).status()).toBe(200);
    await say("The Maple family replied, and now they come back. A later visit has no flight, but a welcome.");
    await page.reload();
    await theWelcome(page);
    await say("Santa popped up beside Welcome back, said his line, and left with the words.", heading);

    wearing("halloween");
    await say("The host gets the welcome too. Here, in the Halloween look, the ghost greets the host.");
    await openAsHost(page);
    await theWelcome(page);
    await say("The ghost stood beside the host's welcome, and never covered the words.", page.locator(".host-title"));
  },
);
