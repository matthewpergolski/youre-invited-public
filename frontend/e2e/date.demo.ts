import { expect, type Page } from "@playwright/test";
import { demo } from "./narrate";
import { lookButton, pickLook } from "./pick-look";

// The suite asks for less motion, so nothing moves there and each wait passes at once. In a recording, a caption stays
// on the screen until what it promises has happened.

// The pass is at `from` to `to` ms of its 9 s. This never waits for the next pass for longer than one.
const passBetween = (page: Page, from: number, to: number) =>
  page.waitForFunction(
    ([from, to]) => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const pass = document.querySelector(".strutter.go")?.getAnimations()[0];
      const at = Number(pass?.currentTime ?? 0);
      return at >= from && at < to;
    },
    [from, to],
    { timeout: 40_000 },
  );

demo(
  "a host gives the invitation the Date look, and two foxes ride by on a tandem bicycle, by day or in the evening",
  {
    tldr: "A host can dress an invitation for a date: two foxes ride by on a tandem, and a café table waits in the corner.",
    who: "It is for a host who asks a partner or friends out, by day or at night.",
    how: [
      "The host picks Date in the Event panel, and saves it.",
      "By day, the table is under an open umbrella. In the evening, string lights hang over it.",
      "The server picks day or evening from the event's time and town.",
    ],
  },
  async ({ page, say, asGuest, asHost }) => {
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("The host plans a date. Press Event.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    const row = panel.locator(".event-rows button", { hasText: "Look" });
    await say("Open the row called Look.", row);
    await row.click();
    await say("Pick Date. Only the host's page changes for now.", lookButton(panel));
    await pickLook(panel, "Date");
    await expect(page.locator(".strutter .speech")).toHaveText("Just the two of us!");
    await say("A latte card, cocoa titles, and green lines. The tiles take turns in cocoa and olive.", page.locator(".bigcount-tiles"));
    await event.click();
    const save = page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" });
    await say("Press Save, and the guests get it too.", save);
    await save.click();
    await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();

    await asGuest();
    expect(await page.evaluate(() => document.documentElement.dataset.occasion)).toBe("date");
    await say("A guest opens it. Two foxes ride by on a tandem bicycle.");
    await passBetween(page, 3400, 6000);
    await say("The wheels turn as far as the bicycle rolls. The front fox rings the bell.");
    await say("Milkshakes, roller skates, music notes, and ice-cream cones fall.");
    const corner = page.locator("svg.pumpkin");
    await expect(corner.locator(".dt-canopy")).toHaveCount(1);
    await say("The party starts at 6 pm, before sunset in this town. So a striped umbrella is open over the café table.", corner);
    await passBetween(page, 6000, 8000);
    await say("Its fringe sways as the bicycle passes behind it.", corner);

    await say("The guest says yes.", page.getByText("Yes", { exact: true }));
    await page.getByText("Yes", { exact: true }).click();
    await page.getByLabel("Last name").pressSequentially("Maple", { delay: 45 });
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("2");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Tom and Ann");
    await page.getByRole("button", { name: "Next" }).click();
    await page.locator('#dishes label:has(input[value="rolls"])').click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();
    const foxes = page.locator(".thanks-head .thanks-turkey");
    await expect(foxes.locator("text")).toHaveText(["IT'S A", "DATE!"]);
    await say("Two foxes share one milkshake, behind a café chalkboard: It's a date!", foxes);
    const change = page.getByRole("button", { name: "Change your reply" });
    await say("A guest who cannot come gets a kind word too.", change);
    await change.click();
    await page.getByText("No", { exact: true }).click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(foxes.locator("text")).toHaveText(["RAIN", "CHECK?"]);
    await say("Now a sign under a small rain umbrella asks: Rain check?", foxes);

    await asHost();
    const back = page.locator(".way-back").getByRole("button", { name: "Your invitations" });
    await say("A date in the evening looks different. The host can try it in Practice.", back);
    await back.click();
    await page.getByRole("link", { name: "Practice" }).click();
    await expect(page).toHaveURL(/\/practice$/);
    const bar = page.getByRole("region", { name: "Practice", exact: true });
    const flies = await page.evaluate(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (flies) await page.locator(".voyage.voyage-done").waitFor({ state: "attached" });
    await say("Pick Date in the bar.", lookButton(bar));
    await pickLook(bar, "Date");
    // The Time field is in the bar's line from 1200 pixels; under that, in More.
    const more = bar.getByRole("button", { name: "More", exact: true });
    const time = bar.getByRole("combobox", { name: "Time", exact: true });
    const inMore = !(await time.isVisible());
    if (inMore) await more.click();
    await expect(page.locator(".card .when")).toContainText("at 9 pm");
    await say("A Time field comes with this look. It says Evening, 9 pm.", time);
    if (inMore) await more.click();
    await expect(page.locator("svg.pumpkin .dt-furled")).toHaveCount(1);
    await say("The umbrella is folded and tied. String lights hang over the table, and a candle burns.", page.locator("svg.pumpkin"));
    await passBetween(page, 6000, 8000);
    await say("The bulbs glow brighter, one after another, as the bicycle passes.", page.locator("svg.pumpkin"));
    if (inMore) await more.click();
    await say("Change the time to Day, 1 pm. The umbrella opens again.", time);
    await time.selectOption({ label: "Day, 1 pm" });
    await expect(page.locator(".card .when")).toContainText("at 1 pm");
    await expect(page.locator("svg.pumpkin .dt-canopy")).toHaveCount(1);
    await say(
      "Only the corner changes with the time. The server picks it from the event's start and its town.",
      page.locator("svg.pumpkin"),
    );
  },
  { as: "host" },
);
