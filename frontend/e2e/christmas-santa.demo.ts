import { execFileSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";
import { DATABASE } from "../playwright.config";
import { onThisMachine } from "./fresh";
import { demo } from "./narrate";

// The suite asks for less motion, so nothing crosses there. In a recording, the story waits until the sleigh is on a
// pass, with all of it on the screen.
const sleighInView = (page: Page) =>
  page.waitForFunction(
    () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const sleigh = document.querySelector(".strutter");
      const passing = sleigh
        ?.getAnimations()
        .some((move) => (move as CSSAnimation).animationName === "strut" && move.playState === "running");
      const { left, right } = sleigh?.getBoundingClientRect() ?? { left: -1, right: 0 };
      return Boolean(passing) && left >= 0 && right <= innerWidth;
    },
    null,
    { timeout: 90_000 },
  );

demo(
  "Santa crosses with two eyes and a very long list, and a guest who replies is on it",
  {
    tldr: "In Santa's Christmas look, Santa now has two eyes, and a guest who replies finds their name on his nice list.",
    who: "It is for everyone who gets a Christmas invitation, children too.",
    how: [
      "Santa is making a list, and checking it twice.",
      "His list is so long that it streams out behind the sleigh.",
      "Beside Thank you, he holds it up. The guest is on it, checked twice.",
    ],
  },
  async ({ page, say }) => {
    execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'christmas-santa'"], {
      env: onThisMachine(),
      stdio: "pipe",
    });
    await page.reload();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.occasion)).toBe("christmas");
    await say("A guest opens a Christmas invitation. Look along the bottom of the page.");

    await sleighInView(page);
    // The pass waits while the captions speak. The reindeer, the nose, and the list keep moving.
    const pass = (move: "pause" | "play") =>
      page.evaluate((move) => {
        for (const one of document.querySelector(".strutter")?.getAnimations() ?? [])
          if ((one as CSSAnimation).animationName === "strut") one[move]();
      }, move);
    await pass("pause");
    await say("Here is Santa's sleigh, held still for a moment. Before, Santa had one eye. Now he has two.");
    await say("His list streams out behind him. The reindeer gallop, and Rudolph's nose glows.");
    await pass("play");

    await say("Now the guest says yes.", page.getByText("Yes", { exact: true }));
    await page.getByText("Yes", { exact: true }).click();
    await page.getByLabel("Last name").pressSequentially("Maple", { delay: 45 });
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("3");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Tom and Ann");
    await page.getByRole("button", { name: "Next" }).click();
    await page.locator('#dishes label:has(input[value="rolls"])').click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();

    const santa = page.locator(".thanks-turkey");
    await expect(santa.locator("svg text")).toHaveText(["NICE"]);
    await say("Beside Thank you, Santa holds up his list. It says nice, and the guest's line has two ticks: checked twice.", santa);

    const change = page.getByRole("button", { name: "Change your reply" });
    await say("And a guest who cannot come?", change);
    await change.click();
    await page.getByText("No", { exact: true }).click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(santa.locator("svg text")).toHaveText(["STILL", "NICE"]);
    await say("Still nice. Santa does not hold it against them.", santa);
  },
);
