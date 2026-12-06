import { expect, type Page, request } from "@playwright/test";
import { GUEST_CODE, HOST_CODE } from "../playwright.config";
import { confirmLink, taken } from "./mail-folder";
import { demo } from "./narrate";

const AUNT = "aunt@family.example";
// The confirm page, as the video shows it: its code is a stand-in, which no check takes for a code. On the way to the
// server the real one takes its place, and on the way back the stand-in takes the real one's.
const STAND_IN = "made-up-stand-in";

async function showConfirmPages(page: Page, code: string) {
  await page.route("**/email/confirm*", async (route) => {
    const sent = route.request();
    const real = await route.fetch({
      url: sent.method() === "GET" ? sent.url().replace(STAND_IN, code) : sent.url(),
      postData: sent.postData()?.replace(STAND_IN, code),
    });
    await route.fulfill({ response: real, body: (await real.text()).replaceAll(code, STAND_IN) });
  });
}

async function aGuestReplies(origin: string, household: string) {
  const guest = await request.newContext({ baseURL: origin });
  await guest.get(`/?k=${GUEST_CODE}`);
  const { stamp, invitation } = await (await guest.get("/api/invite")).json();
  const reply = { coming: true, household, headcount: 2, names: "Karl and Ute", dishes: ["drinks"], stamp };
  const sent = await guest.post("/api/reply", { data: reply, headers: { Origin: origin, "X-Hosting-Event": String(invitation) } });
  expect(sent.status()).toBe(200);
  await guest.dispose();
}

demo(
  "the host of one invitation gets its reply emails, once the address is confirmed",
  {
    tldr: "The host of one invitation can now get reply emails at an address of their own, once its owner confirms it.",
    who: "It is for a host who is not the admin. Before, only the admin got these emails.",
    how: [
      "The host types an address in Replies. One confirm email goes there, and nothing else.",
      "Replies come there only after its owner confirms. A leaked link cannot mail a stranger.",
      "Confirm emails: one an hour, three a day. The admin sees the address, and can stop it.",
    ],
  },
  async ({ page, say }) => {
    const origin = new URL(page.url()).origin;
    // The admin's side, out of view: Harvest Supper's own host link. Links shows codes, so it stays out of the video.
    const admin = await request.newContext({ baseURL: origin });
    await admin.get(`/?host=${HOST_CODE}`);
    const { link } = await (await admin.post("/api/host/host-link", { data: { id: 1 } })).json();
    await admin.dispose();

    await page.context().clearCookies();
    await page.goto(link);
    await page.waitForURL((address) => !/[?&]host=/.test(address.search));
    const title = page.locator(".host-title");
    await expect(title).toHaveText("Host mode · Harvest Supper");
    await say("This is the host of Harvest Supper, by the link the admin sent. This host is not the admin.", title);

    const replies = page.getByRole("button", { name: "Replies", exact: true });
    await replies.click();
    const part = page.getByRole("group", { name: "Email me when a family replies" });
    await part.scrollIntoViewIfNeeded();
    await say("At the foot of Replies: Email me when a family replies. The host types an address of their own.", part);
    await page.getByLabel("Your email address").fill(AUNT);
    const send = page.getByRole("button", { name: "Send the confirm email" });
    await say("Send the confirm email. One email goes to that address, and nothing else.", send);
    await send.click();
    await expect(part).toContainText("A confirm email went to a•••@family.example.");
    await say("The box says where it went, with most of the address hidden. A reply now goes nowhere yet.", part);

    // The owner of the address opens the confirm email's link, in this window.
    const code = confirmLink(AUNT).split("code=")[1];
    await showConfirmPages(page, code);
    await page.goto(`/email/confirm?code=${STAND_IN}`);
    const words = page.getByRole("status");
    await expect(words).toHaveText("Send the replies to Harvest Supper to a•••@family.example?");
    await say("Now the owner of that address opens the email, and its Confirm button. The page asks first.", words);
    const yes = page.getByRole("button", { name: "Yes, send them here" });
    await say("A look at the page confirms nothing. Only this button does.", yes);
    await yes.click();
    await expect(words).toHaveText("Replies to Harvest Supper now come to you.");
    const notMe = page.getByRole("button", { name: "Stop these emails" });
    await say("Confirmed. The page shows no guest's name. Stop these emails ends them at any time.", notMe);

    await aGuestReplies(origin, "Hazel");
    const reply = taken().find((email) => email.to === AUNT && email.subject.includes("new reply"));
    expect(reply?.subject).toBe("[local] Harvest Supper: a new reply, coming (2)");
    await say("A family replies. The email about it goes to that address, in the invitation's look.", words);

    await page.unroute("**/email/confirm*");
    await page.goto("/");
    await page.getByRole("button", { name: "Replies", exact: true }).click();
    await part.scrollIntoViewIfNeeded();
    await expect(part).toContainText("Each reply comes to a•••@family.example.");
    await say("Back in host mode: each reply comes to that address. The host can change it, or stop it.", part);
    const stop = page.getByRole("button", { name: "Stop the emails" });
    await stop.click();
    await expect(page.locator(".host-email .email-note")).toHaveText("No more emails go to that address.");
    expect(taken().at(-1)?.subject).toBe("[local] Replies to Harvest Supper no longer come here.");
    await say("Stopped. The old address gets one line: replies no longer come here.", part);

    await page.getByLabel("Your email address").fill(AUNT);
    await send.click();
    const note = page.locator(".host-email .email-note");
    await expect(note).toHaveText("A confirm email went out recently. Try again in an hour.");
    await say("A new confirm email must wait: one an hour, three a day, even after a stop.", note);
  },
  { as: "host" },
);
