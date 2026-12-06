import { expect } from "@playwright/test";
import { demo } from "./narrate";

const drawn = (shapes: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='1600' height='1000'>${shapes}</svg>`)}")`;
const LIGHT = drawn("<rect width='1600' height='1000' fill='#fdfdfd'/>");
const DARK = drawn("<rect width='1600' height='1000' fill='#030303'/>");
let trees = "<rect width='1600' height='1000' fill='#eef1f4'/>";
for (let nth = 0; nth < 60; nth++) {
  const [x, y, h] = [(nth * 263) % 1600, 180 + ((nth * 151) % 700), 70 + ((nth * 37) % 170)];
  trees += `<polygon points='${x},${y} ${x - h / 3},${y + h} ${x + h / 3},${y + h}' fill='${nth % 3 ? "#1d2b22" : "#3c5a46"}'/>`;
}
const BUSY = drawn(trees);
// The look before this change: for one moment of the story, so that a viewer can compare the same words.
const OLD_LOOK = `.words-on-picture::before { display: none }
  .encore-title { text-shadow: 0 2px 16px rgba(0, 0, 0, 0.65), 0 0 46px rgba(255, 190, 90, 0.6) }
  .encore-line { text-shadow: 0 2px 10px rgba(0, 0, 0, 0.7) }`;

demo(
  "words on any picture can be read",
  {
    tldr: "The words over the host's picture can now be read on any picture, also a nearly white one.",
    who: "It is for each guest who comes back, and for a host with a light picture.",
    how: [
      "The words now bring a soft, dark ground of their own.",
      "The ground moves with the words, so no picture needs a check.",
      "Words and ground reach the 4.5 to 1 contrast rule, on white and on black.",
    ],
  },
  async ({ page, say }) => {
    await page.addInitScript(() => {
      addEventListener("DOMContentLoaded", () => {
        const picture = sessionStorage.getItem("made-up picture");
        if (picture) document.documentElement.style.setProperty("--photo", picture);
        const look = sessionStorage.getItem("old look");
        if (look) document.head.append(Object.assign(document.createElement("style"), { textContent: look }));
      });
    });
    const showing = (picture: string) =>
      page.evaluate((chosen) => {
        sessionStorage.setItem("made-up picture", chosen);
        document.documentElement.style.setProperty("--photo", chosen);
      }, picture);

    // The words open as the page's data comes, before the card can be found. The picture stays until they have ended.
    const comesBack = async () => {
      await page.reload();
      await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
      await page.waitForFunction(() => !document.body.classList.contains("arriving"));
    };

    await showing(LIGHT);
    await say("A host chose a nearly white picture. A guest replies. Watch the words open on their soft, dark ground.");

    await page.getByText("Yes", { exact: true }).click();
    await page.getByLabel("Last name").pressSequentially("Maple", { delay: 45 });
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("How many people, including you?").fill("3");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Who's coming?").fill("Tom and Ann");
    await page.getByRole("button", { name: "Next" }).click();
    await page.locator('#dishes label:has(input[value="rolls"])').click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();

    await page.evaluate((look) => sessionStorage.setItem("old look", look), OLD_LOOK);
    await say("Now the guest comes back. First, the old look: Welcome back, white on white. A person could not read it.");
    await comesBack();

    await page.evaluate(() => sessionStorage.removeItem("old look"));
    await say("The same words on the same picture, with the new look. Now a person can read them.");
    await comesBack();

    await showing(DARK);
    await say("On a nearly black picture the ground melts away, and the words stay clear.");
    await comesBack();

    await showing(BUSY);
    await say("On a busy picture, with dark trees on snow, the words stay calm.");
    await comesBack();

    await say("A host can choose any picture. Nothing needs a check.");
  },
);
