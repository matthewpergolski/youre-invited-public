import { expect, type Page } from "@playwright/test";
import { demo, madeUpPhoto } from "./narrate";

// A made-up picture, drawn in the page: an evening sky over a lawn, and a statue on its plinth near the left edge,
// where the middle of the picture does not reach on a phone.
const aStatueOnALawn = (page: Page) =>
  page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [1800, 1200];
    const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
    const sky = ctx.createLinearGradient(0, 0, 0, 760);
    sky.addColorStop(0, "#3d5a8c");
    sky.addColorStop(1, "#f2b880");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1800, 760);
    ctx.fillStyle = "#3f6f3a";
    ctx.fillRect(0, 760, 1800, 440);
    ctx.fillStyle = "#8a8f96";
    ctx.fillRect(230, 640, 220, 160);
    ctx.fillRect(300, 330, 80, 320);
    ctx.beginPath();
    ctx.arc(340, 290, 55, 0, Math.PI * 2);
    ctx.fill();
    const made = await new Promise<Blob>((done) => canvas.toBlob((blob) => done(blob as Blob), "image/png"));
    return Array.from(new Uint8Array(await made.arrayBuffer()));
  });

demo(
  "a host frames the picture for a phone and for a computer",
  {
    tldr: "A host moves and zooms the picture behind the card, for a phone and a computer apart: a new picture, or the one in use.",
    who: "It is for a host whose picture is cut off on a phone or on a computer.",
    how: [
      "Under each preview, the host drags the picture or uses the arrow keys, and zooms it.",
      "Frame this picture frames the saved picture again. Only the framing is saved, not a file.",
      "Zoom stops where the picture fills the screen, so a guest never sees a gap.",
    ],
  },
  async ({ page, say }) => {
    const panel = page.locator('.hostpanel[aria-label="Event"]');
    const event = page.getByRole("button", { name: "Event", exact: true });
    await say("The host opens the Event panel, presses Edit, and opens the Picture row.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    await panel.getByRole("button", { name: /^Picture / }).click();

    await say("The host chooses a picture. This one is made up: a statue on a lawn, near the left edge.");
    const statue = Buffer.from(await aStatueOnALawn(page));
    await panel.locator('input[type="file"]').setInputFiles({ name: "statue.png", mimeType: "image/png", buffer: statue });
    const phone = panel.getByRole("img", { name: "On a phone: the part of the picture behind the card" });
    await say("On a phone, only the middle of the picture shows. The statue is not in it.", phone);

    const mover = panel.getByRole("button", { name: /^Move the picture on a phone/ });
    await say("The host moves the phone's picture to the right, here with the arrow keys. A drag does the same.", mover);
    for (let step = 0; step < 9; step += 1) await mover.press("ArrowRight");
    await say("Now the statue shows on a phone.", phone);

    const zoom = panel.getByRole("slider", { name: "Zoom on a phone" });
    await say("Zoom makes it larger. A pinch does the same. It cannot go smaller than the screen.", zoom);
    await zoom.fill("1.3");

    const computer = panel.getByRole("img", { name: "On a computer: the part of the picture behind the card" });
    await say("The computer has its own framing. Here the statue shows already, so the host leaves it.", computer);

    const tryIt = panel.getByRole("button", { name: "Try it on the page" });
    await say("Try it on the page shows the picture behind the card, in this browser only.", tryIt);
    await tryIt.click();
    await expect(page.getByRole("group", { name: "Your changes" })).toBeVisible();
    await say("This screen shows its own framing. Guests see it after Save changes, with the rest of the draft.");
    const changes = page.getByRole("group", { name: "Your changes" });
    await changes.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();

    await say("Later, the host wants the statue larger on a computer. The host opens the Picture row again.", event);
    await event.click();
    await panel.getByRole("button", { name: "Edit" }).click();
    await panel.getByRole("button", { name: /^Picture / }).click();
    // The recording's guard stops every picture from /api/photo. At the saved picture's address, the page gets the
    // made-up picture's own bytes from this story, not the server's: the editor reads the saved picture from there.
    const saved = (await panel.getByRole("link", { name: "Download this picture" }).getAttribute("href")) as string;
    await madeUpPhoto(page, saved, statue);
    const frameIt = panel.getByRole("button", { name: "Frame this picture" });
    await say("Frame this picture opens the saved picture. The host does not choose the file again.", frameIt);
    await frameIt.click();
    await expect(panel.getByRole("slider", { name: "Zoom on a phone" })).toHaveValue("1.3");
    await say("It opens framed as it was saved. The phone still shows the statue.", phone);
    const computerZoom = panel.getByRole("slider", { name: "Zoom on a computer" });
    await say("The host zooms the computer's picture, and moves it to the statue.", computerZoom);
    await computerZoom.fill("1.6");
    const computerMover = panel.getByRole("button", { name: /^Move the picture on a computer/ });
    for (let step = 0; step < 8; step += 1) await computerMover.press("ArrowRight");
    await say("Now the statue is larger on a computer too.", computer);
    await panel.getByRole("button", { name: "Try it on the page" }).click();
    await expect(changes).toBeVisible();
    await say(
      "Save changes sends only the new framing. The picture file stays the same.",
      changes.getByRole("button", { name: "Save changes" }),
    );
    await changes.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Saved. Guests see these changes at their next visit.")).toBeVisible();
    await say("Guests see the new framing at their next visit.");
  },
  { as: "host" },
);
