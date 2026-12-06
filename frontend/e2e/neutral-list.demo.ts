import { expect } from "@playwright/test";
import { demo } from "./narrate";

demo(
  "the host's list and a stranger's locked page wear no theme",
  {
    tldr: "The host's list of invitations is now a calm, neutral workspace. It has no turkeys, no falling leaves, and no flight.",
    who: "It is for a host with several invitations, and a stranger with no link.",
    how: [
      "A list holds invitations of many themes, so it wears none of them.",
      "A page with no invitation behind it, like the locked page, is neutral too.",
      "An invitation opened from the list still wears its own theme.",
    ],
  },
  async ({ page, say }) => {
    const toList = page.locator(".way-back").getByRole("button", { name: "Your invitations" });
    await say("The host is on one invitation, in its own Thanksgiving theme, with its turkey and its leaves.");
    await say("The host goes back to the list of all invitations.", toList);
    await toList.click();
    await expect(page.getByRole("heading", { name: "Your invitations" })).toBeVisible();
    await expect(page.locator("html")).not.toHaveAttribute("data-occasion", /.*/);

    await say(
      "The list is calm graphite and white. Nothing falls or walks, and the tab shows an envelope.",
      page.getByRole("heading", { name: "Your invitations" }),
    );
    const feedback = page.getByRole("button", { name: "Submit feedback" });
    await feedback.scrollIntoViewIfNeeded();
    await say("Submit feedback now stands well clear of the buttons, so a thumb does not hit it by mistake.", feedback);

    const row = page.getByRole("button", { name: /^Harvest Supper/ });
    await row.scrollIntoViewIfNeeded();
    await say("A tap on a row opens that invitation, and it wears its own theme again.", row);
    await row.click();
    await page.getByText("Host mode", { exact: true }).waitFor();
    await expect(page.locator("html")).toHaveAttribute("data-occasion", "thanksgiving");
    await say("The theme and its art are all still here. A guest still gets the flight on a first visit.");

    await page.context().clearCookies();
    await page.goto("/");
    await expect(page.getByText("Ask the host for yours.")).toBeVisible();
    await say("A stranger with no link sees a plain page. It suggests no occasion, and its tab shows the envelope too.");
  },
  { as: "host" },
);
