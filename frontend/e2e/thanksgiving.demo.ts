import { expect, type Page } from "@playwright/test";
import { demo } from "./narrate";

// The suite asks for less motion, so nothing crosses there. In a recording, a caption waits until it is true: he is on a
// walk now, and his sign is on the screen.
const walksAs = (page: Page, sign: string) =>
  page.waitForFunction(
    (words) => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      const walker = document.querySelector(".strutter");
      const lines = [...(walker?.querySelectorAll("text") ?? [])];
      if (lines.map((line) => line.textContent).join(" ") !== words) return false;
      const walking = walker
        ?.getAnimations()
        .some((move) => (move as CSSAnimation).animationName === "strut" && move.playState === "running");
      const { left, right } = lines[0].getBoundingClientRect();
      return walking && left >= 0 && right <= innerWidth;
    },
    sign,
    // A sign missed by a moment comes round again three walks later.
    { timeout: 90_000 },
  );

demo(
  "a turkey who can read a calendar crosses in a new disguise, and a guest who replies is let in on it",
  {
    tldr: "On a Thanksgiving invitation, the turkey crosses in a new disguise on each walk, and brings a pie when a guest replies.",
    who: "It is for everyone who gets a Thanksgiving invitation, children too.",
    how: [
      "The turkey can read a calendar, so he hides in plain sight.",
      "A sign says what he is. Then he opens his beak.",
      "A guest who replies is let in on it. He comes as himself, with a pie.",
    ],
  },
  async ({ page, say }) => {
    await page.reload();
    await say("A guest opens the invitation. The card has not changed. Look along the bottom of the page.");
    await walksAs(page, "NOT A TURKEY");
    await say("The sign says: not a turkey. Watch the moustache slip.");

    await walksAs(page, "JUST A PUMPKIN");
    await say("Next walk: just a pumpkin. The feathers are a small problem.");

    await walksAs(page, "MOO.");
    // The corner comes after the three walks, so that no walk passes while the story looks at it. The cow's walk ends at
    // the pumpkin: the story notes the knock, and waits for the new pumpkin to be home.
    const knocked = page.evaluate(
      () =>
        new Promise<void>((done) => {
          const pumpkin = document.querySelector(".pumpkin");
          if (!pumpkin || matchMedia("(prefers-reduced-motion: reduce)").matches) return done();
          new MutationObserver((_, watch) => {
            if (pumpkin.classList.contains("fly")) {
              watch.disconnect();
              done();
            }
          }).observe(pumpkin, { attributes: true });
        }),
    );
    await say("Third walk: a cow. The sign says moo. He says something else.");
    await knocked;
    await page.waitForFunction(() => !document.querySelector(".pumpkin.fly, .pumpkin.fall"), null, { timeout: 15_000 });
    const corner = page.locator(".pumpkin");
    await say("He knocked the pumpkin from its corner, and a new one fell in. It is only a pumpkin.", corner);
    await say("Behind that pumpkin, a smaller one is learning the trade. Keep your eye on it.", corner);
    await page.waitForFunction(
      () => {
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
        const peek = document.querySelector(".thanksgiving-peek");
        const home = !document.querySelector(".pumpkin.fly, .pumpkin.fall");
        // As the head starts up: the look lasts under two seconds, and a ring on the swaying pumpkin waits for it to hold still.
        return Boolean(home && peek && new DOMMatrix(getComputedStyle(peek).transform).f < -5);
      },
      null,
      { timeout: 30_000 },
    );
    await say("There. A small head.");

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

    const thanks = page.locator(".thanks-turkey");
    await expect(thanks.locator("text").last()).toHaveText("PIE");
    await say("Beside Thank you, he comes as himself, with the pie and a sign: try the pie.", thanks);

    await say("A guest who says no is let in on it too.", page.getByRole("button", { name: "Change your reply" }));
    await page.getByRole("button", { name: "Change your reply" }).click();
    await page.getByText("No", { exact: true }).click();
    await page.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(thanks.locator("text").last()).toHaveText("A SLICE");
    await say("Now his sign says: saved you a slice.", thanks);
  },
);
