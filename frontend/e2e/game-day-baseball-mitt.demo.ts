import { execFileSync } from "node:child_process";
import { expect } from "@playwright/test";
import { DATABASE } from "../playwright.config";
import { onThisMachine } from "./fresh";
import { demo } from "./narrate";

// A close-up of the art beside "Thank you", on a patch of the card, so that a viewer can see what the captions name. A
// guest's page shows it at 96 px; the close-up is only for the video.
const CLOSE_UP = `.thanks-head .thanks-turkey.holds-sign {
  transform: scale(2.6);
  transform-origin: 100% 0;
  position: relative;
  z-index: 20;
  background: var(--card);
  border-radius: 10px;
  box-shadow: 0 2px 12px rgb(0 0 0 / 0.25);
}
.thanks-head .thanks-turkey.holds-sign .speech {
  display: none;
}`;

demo(
  "in the baseball look, the squirrel beside Thank you is the catcher",
  {
    tldr: "In the baseball look, the squirrel by Thank you is now the catcher: a mask, a mitt, and a ball it tosses up.",
    who: "It is for the guests of a baseball game day.",
    how: [
      "The squirrel wears a catcher's mask, and holds up its mitt with a baseball in it.",
      "It tosses the ball up out of the mitt, and catches it again.",
      "After a reply, it holds up a ticket: SEE YOU AT FIRST PITCH, or RAIN CHECK.",
    ],
  },
  async ({ page, say }) => {
    execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set theme = 'game-day-baseball'"], {
      env: onThisMachine(),
      stdio: "pipe",
    });
    await page.reload();
    await expect(page.locator("svg.pumpkin .gdb-riser")).toBeAttached();

    const yes = page.getByText("Yes", { exact: true });
    await say("A guest opens the invitation, in the baseball look. They say yes.", yes);
    await yes.click();
    await page.getByLabel("Last name").pressSequentially("Maple", { delay: 45 });
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("2");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Tom and Ann");
    await page.getByRole("button", { name: "Next" }).click();
    await page.locator('#dishes label:has(input[value="rolls"])').click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();

    await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
    const squirrel = page.locator(".thanks-head .thanks-turkey");
    await expect(squirrel.locator("text")).toHaveText(["SEE YOU AT", "FIRST PITCH!"]);
    await say("Beside Thank you, the squirrel is the catcher. It holds up its ticket.", squirrel);

    await page.addStyleTag({ content: CLOSE_UP });
    await say("Here it is up close, larger than on the page.", squirrel);
    await say("It wears a catcher's mask. Its mitt has a thumb, a laced web, and a baseball in it.", squirrel);
    await say("Watch the ball. The squirrel tosses it up out of the mitt, and catches it.", squirrel);

    const dark = page.getByRole("button", { name: "Switch to the dark look" });
    await say("Now the dark look.", dark);
    await dark.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await say("On the night card, the mask, the mitt, and the ball show just as well.", squirrel);
  },
);
