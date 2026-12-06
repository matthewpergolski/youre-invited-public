import { execFileSync } from "node:child_process";
import { expect } from "@playwright/test";
import { DATABASE } from "../playwright.config";
import { onThisMachine } from "./fresh";
import { demo } from "./narrate";

const LAST_DAY_IN_THE_PAST =
  "update events_event set reply_by='2020-01-01', starts_at='2020-01-02 18:00+00', last_day='2020-01-03' where id=1";

demo(
  "a host's unsaved changes stay kept when they cannot come back",
  {
    tldr: "Unsaved changes stay kept when a reload cannot bring them back. The page says why, and gives the host a way on.",
    who: "It is for a host on a weak connection, or with an older invitation.",
    how: [
      "With no answer from the server, the page says to check the connection, and to try again.",
      "When the server refuses, the page shows the server's own words.",
      "The host can fix the cause, or discard the changes. A discard ends every attempt for good.",
    ],
  },
  async ({ page, say }) => {
    page.on("dialog", (dialog) => dialog.accept());
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const event = page.getByRole("button", { name: "Event", exact: true });
    const kept = page.getByRole("group", { name: "Your kept changes" });
    const changes = page.getByRole("group", { name: "Your changes" });
    const title = page.getByRole("heading", { level: 1 });

    await say("The host opens the Event panel, and changes the name. This change is not saved yet.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    await panel.getByRole("button", { name: /^Name / }).click();
    await panel.getByLabel("Name", { exact: true }).fill("Autumn Feast");
    await panel.getByRole("button", { name: "Done" }).click();
    await expect(title).toHaveText("Autumn Feast");

    await page.route("**/api/host/event/try", (route) => route.abort());
    await say("Now the connection goes bad, and the page reloads.");
    await page.reload();
    await expect(kept).toContainText("Check your connection, then try again.");
    await say("The page says the changes are still kept, and asks the host to check the connection.", kept);

    await page.unroute("**/api/host/event/try");
    await say("The connection comes back. The host presses Try again, with no reload.", kept.getByRole("button", { name: "Try again" }));
    await kept.getByRole("button", { name: "Try again" }).click();
    await expect(changes).toContainText("Your unsaved changes are back.");
    await say("The changes are back, and the new name is on the card.", title);

    execFileSync("psql", ["--quiet", DATABASE, "--command", LAST_DAY_IN_THE_PAST], { env: onThisMachine(), stdio: "pipe" });
    await say("Now the invitation's last day has passed, so the server refuses the changes at the next reload.");
    await page.reload();
    await expect(kept).toContainText("That day is past");
    await say("The page shows the server's own words, and says what to do.", kept);

    await say("The host opens the Event panel, and picks a later last day.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    await panel.getByRole("button", { name: /^Last day of the invitation / }).click();
    await panel.getByLabel("Last day of the invitation", { exact: true }).fill("2031-11-28");
    await panel.getByRole("button", { name: "Done" }).click();

    const save = changes.getByRole("button", { name: "Save changes" });
    await say("The host saves that one change.", save);
    await save.click();
    await expect(title).toHaveText("Autumn Feast");
    await expect(changes).toContainText("Your unsaved changes are back.");
    await say("The kept changes come back by themselves. The new name was never lost, and it is still not saved.", changes);

    await page.route("**/api/host/event/try", (route) => route.abort());
    await say("One more case. The connection goes bad again, and the page reloads.");
    await page.reload();
    await expect(kept).toContainText("Check your connection, then try again.");
    let answer = () => {};
    const answered = new Promise<void>((go) => {
      answer = go;
    });
    await page.unroute("**/api/host/event/try");
    await page.route("**/api/host/event/try", async (route) => {
      await answered;
      await route.continue();
    });
    const tryAgain = kept.getByRole("button", { name: "Try again" });
    await say("The host presses Try again, and the answer is slow.", tryAgain);
    await tryAgain.click();
    await expect(kept).toContainText("Trying again…");
    const discard = kept.getByRole("button", { name: "Discard them" });
    await say("While it waits, the host decides to discard the changes.", discard);
    await say("The page asks first. This recording answers yes by itself, so that question does not show here.", discard);
    await discard.click();
    const gone = page.getByText("Your kept changes are discarded.");
    await expect(gone).toBeVisible();
    answer();
    await page.waitForTimeout(500);
    await expect(title).toHaveText("Harvest Supper");
    await expect(changes).toHaveCount(0);
    await say("The late answer came, and it brought nothing back. Discarded means discarded.", gone);
  },
  { as: "host" },
);
