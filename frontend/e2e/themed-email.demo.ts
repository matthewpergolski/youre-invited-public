import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";
import { MAIL_FOLDER } from "../playwright.config";
import { demo } from "./narrate";
import { lookButton, pickLook } from "./pick-look";

// The HTML part of the newest email the stand-in took. Python writes it as quoted-printable.
function newestHtml(): string {
  const newest = readdirSync(MAIL_FOLDER)
    .filter((name) => name.endsWith(".eml"))
    .sort()
    .at(-1);
  if (!newest) throw new Error("The stand-in took no email.");
  const message = readFileSync(join(MAIL_FOLDER, newest), "latin1");
  const part =
    /Content-Type: text\/html; charset="utf-8"\r?\nContent-Transfer-Encoding: quoted-printable\r?\n(?:[^\r\n]+\r?\n)*\r?\n([\s\S]*?)\r?\n--/.exec(
      message,
    );
  if (!part) throw new Error("The email has no HTML part.");
  const bytes = part[1].replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
  return Buffer.from(bytes, "latin1").toString("utf8");
}

// The email opens in this tab, as a mail app would show it. Its one picture comes from the local site.
async function openTheEmail(page: Page) {
  const html = newestHtml();
  await page.route("**/the-test-email", (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: html }));
  await page.goto("/the-test-email");
  await page.unroute("**/the-test-email");
}

async function sendATestEmail(page: Page) {
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  const send = page.getByRole("button", { name: "Send a test email" });
  await send.scrollIntoViewIfNeeded();
  await send.click();
  await expect(page.locator(".email-note")).toHaveText("The test email went.");
}

demo(
  "the email about a reply wears the invitation's look",
  {
    tldr: "The email to the host about a reply now looks like its invitation: its colours, and its picture at the top.",
    who: "It is for the host, who reads each reply in the inbox.",
    how: [
      "The email has the invitation's colours, and the picture its link shows.",
      "It never puts a guest's words inside a sentence. The name has its own line.",
      "It works in light and dark mail apps, and has no link that opens the invitation.",
    ],
  },
  async ({ page, say }) => {
    const replies = page.getByRole("button", { name: "Replies", exact: true });
    await say("The host is in host mode, on a Thanksgiving invitation. Open Replies, and send a test email.", replies);
    await sendATestEmail(page);

    await openTheEmail(page);
    const heading = page.getByRole("heading", { name: "Harvest Supper" });
    await expect(heading).toBeVisible();
    await say("This is the test email. It has the turkey's picture, and the cream card of the invitation.", heading);
    const name = page.getByText("Sample", { exact: true });
    await say("The guest's name is in a row of its own, beside the word Name. It is never inside a sentence.", name);

    await page.goto("/");
    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("Now give the invitation the Halloween theme. Press Event.", event);
    await event.click();
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    await panel.getByRole("button", { name: "Edit" }).click();
    await panel.locator(".event-rows button", { hasText: "Look" }).click();
    const theme = lookButton(panel);
    await say("Pick Halloween, and save.", theme);
    await pickLook(panel, "Halloween");
    await event.click();
    await page.getByRole("group", { name: "Your changes" }).getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
    await sendATestEmail(page);

    await page.emulateMedia({ colorScheme: "dark" });
    await openTheEmail(page);
    await expect(heading).toBeVisible();
    await say("The same email, now in Halloween's colours, with its ghost. This mail app is in its dark look.", heading);
    const answer = page.getByText("coming (4)", { exact: true });
    await say("The answer is on the theme's button colour. Every word is easy to read on the dark card.", answer);
    await say("The email has no link with a code. A forwarded email opens nothing.");
  },
  { as: "host" },
);
