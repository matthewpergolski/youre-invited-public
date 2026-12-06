import { execFileSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";
import { DATABASE } from "../playwright.config";
import { onThisMachine } from "./fresh";
import { demo } from "./narrate";

// The suite asks for less motion, so no one crosses there. In a recording, a caption waits until it is true: she is on
// her pass now, between `from` and `until` seconds into it.
const flyingAt = (page: Page, from: number, until = 9) =>
  page.waitForFunction(
    ([from, until]) => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const pass = document
        .querySelector(".strutter")
        ?.getAnimations()
        .find((move) => (move as CSSAnimation).animationName === "strut" && move.playState === "running");
      const at = Number(pass?.currentTime ?? -1);
      return at >= from * 1000 && at < until * 1000;
    },
    [from, until],
    // A moment missed comes round again on the next pass, 26 s later.
    { timeout: 60_000 },
  );

// Holds her pass at the moment she is right over the shepherd, or lets her fly on from there. With less motion she does
// not fly, and there is nothing to hold.
const overTheShepherd = (page: Page, what: "hold" | "let go") =>
  page.evaluate((what) => {
    const her = document.querySelector(".strutter");
    const moves = her?.getAnimations({ subtree: true }) ?? [];
    const pass = moves.find((move) => (move as CSSAnimation).animationName === "strut");
    if (!her || !pass) return;
    if (what === "let go") {
      for (const move of moves) move.play();
      return;
    }
    for (const move of moves) move.pause();
    const corner = (document.querySelector(".pumpkin") as Element).getBoundingClientRect();
    const middle = (box: DOMRect) => box.left + box.width / 2;
    while (Number(pass.currentTime) < 9000 && middle(her.getBoundingClientRect()) < middle(corner))
      pass.currentTime = Number(pass.currentTime) + 50;
  }, what);

demo(
  "the herald angel flies over the shepherd, and after a reply the nativity stands beside Thank you",
  {
    tldr: "In the angel's Christmas look, the angel flies over a shepherd, and a guest who replies sees the nativity.",
    who: "It is for every guest who gets an invitation in the angel's look.",
    how: [
      "A shepherd and his lamb stand in the corner. The angel flies over them, not behind them.",
      "Stars, feathers, doves, and golden notes fall from her sky, and nothing of Santa's.",
      "After a reply, the nativity stands beside Thank you: Mary, Joseph, the baby, and a lamb.",
    ],
  },
  async ({ page, say }) => {
    execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'christmas-angel'"], {
      env: onThisMachine(),
      stdio: "pipe",
    });
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-occasion", "christmas");
    const shepherd = page.locator(".pumpkin");
    // Her first pass starts a moment after the page opens: the first caption is short, so that she is still on her way.
    await say("Look along the bottom of the page.");
    await flyingAt(page, 1, 3.5);
    await say("She plays her trumpet. Watch her halo hop.");
    // A caption takes longer to start than she takes to pass him: her pass holds still over him while it speaks.
    await flyingAt(page, 0.5, 6.5);
    await overTheShepherd(page, "hold");
    await say("She flies over the shepherd in the corner, not behind him. He points up at her.", shepherd);
    await overTheShepherd(page, "let go");
    await say("Stars, feathers, doves, and golden notes fall from her sky.");

    const yes = page.getByText("Yes", { exact: true });
    await say("Now the guest says yes.", yes);
    await yes.click();
    await page.getByLabel("Last name").pressSequentially("Maple", { delay: 45 });
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("3");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Tom and Ann");
    await page.getByRole("button", { name: "Next" }).click();
    await page.locator('#dishes label:has(input[value="rolls"])').click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();

    const nativity = page.locator(".thanks-head .thanks-turkey");
    await expect(nativity.locator("text")).toHaveText("GOOD NEWS!");
    await say("Beside Thank you now: the nativity. Mary, Joseph, the baby in the manger, and a lamb, under the star.", nativity);
    await say("The ribbon over the stable says good news.", nativity);

    const change = page.getByRole("button", { name: "Change your reply" });
    await say("A guest who says no gets a kind word too.", change);
    await change.click();
    await page.getByText("No", { exact: true }).click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(nativity.locator("text")).toHaveText("JOY TO YOU");
    await say("Now the ribbon says: joy to you.", nativity);

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("In the dark look, the stable stays lit and warm.", dark);
    await dark.click();
    await say("Every face has two eyes, on the dark card too.", nativity);
  },
);
