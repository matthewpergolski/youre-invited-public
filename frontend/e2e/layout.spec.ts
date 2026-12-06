import { execFileSync } from "node:child_process";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { DATABASE, GUEST_CODE } from "../playwright.config";
import { aStoryEvent, onThisMachine } from "./fresh";
import { hostHeaders, openAsHost, openList } from "./open-host";
import { LARGE_TEXT, layoutProblems } from "./page-checks";
import { pickLook } from "./pick-look";
import { atEachSaying, holdSayings, nextSaying } from "./sayings";
import { dressedIn, KEYS, nameOf, OWN_LOOK } from "./themes";

// The layout of each main screen, at each setup the run has: words whole and readable, nothing past the screen or
// its box, and no control under another thing (page-checks.ts, layoutProblems). The event has one household's reply,
// so that the dinner table has a seat beside the host's.

test.beforeEach(aStoryEvent);
// The turkey beside "Thank you" changes what it says only when a test asks (sayings.ts): a measure sees one saying.
test.beforeEach(({ page }) => holdSayings(page));

async function guest(page: Page) {
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
}

async function toTheDishes(page: Page, household = "Rowan") {
  await guest(page);
  await page.getByText("Yes", { exact: true }).click();
  await page.getByLabel("Last name").fill(household);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("How many people, including you?").fill("2");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Who's coming?").fill("Karl and Ute");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.locator("#dishes")).toBeVisible();
}

async function practice(page: Page) {
  await openList(page);
  // The rows push the Practice link down when they come in (practice.spec.ts, openPractice).
  await expect(page.getByRole("button", { name: "+ New invitation" })).toBeEnabled();
  await page.getByRole("link", { name: "Practice" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Practice Party");
}

async function reply(page: Page, household?: string) {
  await toTheDishes(page, household);
  await page.locator('#dishes label:has(input[value="rolls"])').click();
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
}

// The host's card with a panel open, after the host has added one thing to the event.
async function withAdded(page: Page, panel: string, path: string, data: object) {
  await openAsHost(page);
  const added = await page.request.post(path, { data, headers: await hostHeaders(page) });
  expect(added.ok()).toBe(true);
  await page.reload();
  await page.getByRole("button", { name: panel, exact: true }).click();
  await expect(page.locator(".hostpanel")).toBeVisible();
}

// The made-up event's dates moved to put the host's strip in one standing (backend/events/standing.py), counted from
// the moment the test runs, in the event's own zone. Then host mode, with the strip's line as it reads.
const LOCAL_DAY = "(now() at time zone time_zone)::date";
async function standingAt(page: Page, change: string, says: string | RegExp) {
  execFileSync("psql", ["--quiet", DATABASE, "--command", `update events_event set ${change}`], { env: onThisMachine(), stdio: "pipe" });
  await openAsHost(page);
  await expect(page.getByRole("region", { name: "Where you stand" }).getByRole("status")).toHaveText(says);
}

const SCREENS: Record<string, (page: Page) => Promise<void>> = {
  "the guest's card, before a reply": guest,
  "the reply form, at its first question": async (page) => {
    await guest(page);
    await page.getByText("Yes", { exact: true }).click();
    await expect(page.getByLabel("Last name")).toBeVisible();
  },
  "the reply form, at the dishes": toTheDishes,
  "the guest's card, after a reply": (page) => reply(page),
  // The turkey beside "Thank you" says "Goble! Goble!" and "Gobble! Gobble!" in turn: the second is the wider bubble.
  "the guest's card, after a reply, at the turkey's next saying": async (page) => {
    await reply(page);
    await nextSaying(page, page.locator(".thanks-turkey .speech"));
  },
  // A long family name on its seat at the dinner table: one line, cut with "…" (long-names.spec.ts).
  "the guest's card, after a reply from a family with a long name": (page) => reply(page, "Wolfeschlegelsteinhausenber"),
  "the list of invitations": async (page) => {
    await openList(page);
    await expect(page.getByRole("button", { name: "+ New invitation" })).toBeEnabled();
  },
  // A hidden one, with its delete asked and its name typed: the row's buttons and the group's, under the tiles.
  "the list of invitations, with a hidden one and its delete asked": async (page) => {
    await openList(page);
    await page.getByRole("button", { name: "Hide Harvest Supper" }).click();
    await page.getByRole("button", { name: "Hidden (1)" }).click();
    await page.getByRole("button", { name: "Delete Harvest Supper for good" }).click();
    await page.getByRole("group", { name: "Delete Harvest Supper for good" }).getByRole("textbox").fill("Harvest Supper");
    await expect(page.getByRole("button", { name: "Delete for good" })).toBeEnabled();
  },
  "the host's card": (page) => openAsHost(page),
  // The host's strip in each standing, by the made-up event's dates: its line, the counts, and its one step.
  "the host's card, before its dates are set": (page) => standingAt(page, "dates_set = false", "Not ready yet. Give it a date."),
  "the host's card, with a family to nudge in the last days to reply": async (page) => {
    await standingAt(
      page,
      `starts_at = now() + interval '10 days', reply_by = ${LOCAL_DAY} + 3, last_day = ${LOCAL_DAY} + 11`,
      /^Replies are open\./,
    );
    const added = await page.request.post("/api/host/invited", { data: { add: "Whittington" }, headers: await hostHeaders(page) });
    expect(added.ok()).toBe(true);
    await page.reload();
    await expect(page.getByRole("button", { name: "Nudge 1 family" })).toBeVisible();
  },
  "the host's card, after the reply-by day": (page) =>
    standingAt(
      page,
      `starts_at = now() + interval '20 days', reply_by = ${LOCAL_DAY} - 2, last_day = ${LOCAL_DAY} + 21`,
      /^Replies were due /,
    ),
  "the host's card, in the last week": (page) =>
    standingAt(
      page,
      `starts_at = now() + interval '3 days', reply_by = ${LOCAL_DAY} - 1, last_day = ${LOCAL_DAY} + 4`,
      /^\w+, in \d days\./,
    ),
  "the host's card, on the day": (page) =>
    standingAt(page, `starts_at = now() - interval '1 hour', reply_by = ${LOCAL_DAY} - 7, last_day = ${LOCAL_DAY} + 1`, /^Today, at /),
  "the host's card, after the party": (page) =>
    standingAt(
      page,
      `starts_at = now() - interval '4 hours', reply_by = ${LOCAL_DAY} - 7, last_day = ${LOCAL_DAY} + 1`,
      /^Harvest Supper is over\./,
    ),
  ...Object.fromEntries(
    ["Event", "Replies", "Menu", "Questions", "Links"].map((panel) => [
      `the host's ${panel} panel`,
      async (page: Page) => {
        await openAsHost(page);
        await page.getByRole("button", { name: panel, exact: true }).click();
        await expect(page.locator(".hostpanel")).toBeVisible();
      },
    ]),
  ),
  // A family on the list with no reply yet: the longest status a row has, beside a long name.
  "the host's Replies panel, with a family still to reply": async (page: Page) => {
    await withAdded(page, "Replies", "/api/host/invited", { add: "Whittington" });
    await expect(page.getByText("No reply yet")).toBeVisible();
  },
  // A name as long as one word can be on the list of the invited who have not replied.
  "the host's Replies panel, with a long name still to reply": async (page: Page) => {
    await withAdded(page, "Replies", "/api/host/invited", { add: "Wolfeschlegelsteinhausenberger" });
    await expect(page.getByText("No reply yet")).toBeVisible();
  },
  // With Edit, each row is a button, with its mark and an arrow at its end.
  ...Object.fromEntries(
    ["Event", "Questions"].map((panel) => [
      `the host's ${panel} panel, with Edit pressed`,
      async (page: Page) => {
        await openAsHost(page);
        await page.getByRole("button", { name: panel, exact: true }).click();
        await page.locator(".hostpanel").getByRole("button", { name: "Edit", exact: true }).click();
        await expect(page.locator(".hostpanel").getByRole("button", { name: "Done", exact: true })).toBeVisible();
      },
    ]),
  ),
  // A built-in question open: Required, Optional, and Not asked share one row of pills.
  "the host's Questions panel, with a question open": async (page: Page) => {
    await openAsHost(page);
    await page.getByRole("button", { name: "Questions", exact: true }).click();
    await page.locator(".hostpanel").getByRole("button", { name: "Edit", exact: true }).click();
    await page.getByRole("button", { name: /^Allergies/ }).click();
    await expect(page.getByRole("radiogroup", { name: "Must guests answer it?" }).getByRole("radio")).toHaveCount(3);
  },
  "the host's Questions panel, with a question that holds a link": async (page: Page) => {
    const words = "Bring your recipe? See https://example.com/recipes/cranberry-relish";
    await withAdded(page, "Questions", "/api/host/questions", { change: "add", words, kind: "text", choices: [] });
    await expect(page.getByText(words)).toBeVisible();
  },
  Practice: practice,
  "the look picker": async (page) => {
    await practice(page);
    const bar = page.getByRole("region", { name: "Practice", exact: true });
    await bar.getByRole("button", { name: /^Look: / }).click();
    await bar.getByRole("menuitem", { name: /^All looks/ }).click();
    await expect(page.getByRole("dialog", { name: "Choose a look" })).toBeVisible();
  },
};

// Each screen's lines in three cases, so that a known fault parks its own case alone and the other two still guard the
// screen.
const CASES: Record<string, (line: string) => boolean> = {
  "its words can be read": (line) => line.startsWith("faint words"),
  "its shape holds at its own size and at 320 px": (line) => !line.startsWith("faint words") && !line.startsWith(LARGE_TEXT),
  [`its shape holds ${LARGE_TEXT}`]: (line) => line.startsWith(LARGE_TEXT),
};

// A fault this check finds on the site, parked until it is fixed: the screen, the case, whether it shows at phone size
// only, and the fault.
type Fault = { screen: string; case: string; phoneOnly: boolean; fault: string };
const FAULTS: Fault[] = [
  {
    screen: "the host's Questions panel, with a question open",
    case: `its shape holds ${LARGE_TEXT}`,
    phoneOnly: false,
    fault:
      "At 320 px with text at 200%, the down arrow of Move runs off the screen (div.menu-acts, 29 px). Its own change: the two arrows wrap to the next line together, as in Menu (.menu-arrows).",
  },
];

for (const [screen, open] of Object.entries(SCREENS)) {
  for (const [named, belongs] of Object.entries(CASES)) {
    test(`${screen}: ${named}`, async ({ page }, info) => {
      const known = FAULTS.find((one) => one.screen === screen && one.case === named);
      test.fixme(!!known && (!known.phoneOnly || info.project.name.endsWith("phone")), known?.fault);
      await open(page);
      expect((await layoutProblems(page)).filter(belongs)).toEqual([]);
    });
  }
}

// The example in each field a guest or the host meets, for each gathering, in two looks, at each setup of the layout
// check: the reply form's questions one by one (a dish of their own among them), the feedback note, and the host's
// panels with Edit pressed. A field's example changes with the gathering, and its font with the look. Phone only, as
// the looks are: the setups are the same page at a desktop.
for (const gathering of ["families", "friends", "one"])
  for (const look of ["thanksgiving", "christmas-santa"])
    test(`for ${gathering}, in the look ${nameOf(look)}: the example in each field a guest or the host meets fits`, async ({
      page,
    }, info) => {
      test.skip(!info.project.name.endsWith("phone"), "the gatherings run at phone size only");
      execFileSync("psql", ["--quiet", DATABASE, "--command", `update events_event set gathering = '${gathering}', theme = '${look}'`], {
        env: onThisMachine(),
        stdio: "pipe",
      });
      const cut: string[] = [];
      const measure = async (where: string) =>
        cut.push(...(await layoutProblems(page)).filter((line) => line.includes("cut text in a field")).map((line) => `${where}: ${line}`));
      await guest(page);
      await page.getByRole("button", { name: "Submit feedback" }).click();
      await expect(page.locator(".feedback-box")).toBeVisible();
      await measure("the feedback note");
      await page.reload();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
      await page.getByText("Yes", { exact: true }).click();
      const steps = page.locator("#reply-form [data-step]");
      const ANSWERS: Record<string, string> = { household: "Rowan", headcount: "2", names: "Karl and Ute" };
      for (let count = 1; ; count++) {
        await expect(steps).toHaveCount(count);
        const step = steps.last();
        const key = (await step.getAttribute("data-step")) ?? "";
        if (key === "dishes") {
          await step.locator('label:has(input[value="other"])').click();
          await expect(page.locator("#dish_detail")).toBeVisible();
        }
        await measure(key);
        if (ANSWERS[key]) await step.locator("input, textarea").first().fill(ANSWERS[key]);
        const next = step.getByRole("button", { name: /^(Next|Skip)$/ });
        if (!(await next.isVisible())) break;
        await next.click();
      }
      await expect(page.getByRole("button", { name: "Reply", exact: true })).toBeVisible();
      await openAsHost(page);
      // Each panel's box for a new one: the guest list's, under it; a dish's and a question's, from the card that adds one.
      const adders: Record<string, (panel: Locator) => Promise<Locator>> = {
        Replies: async (panel) => panel.locator(".menu-add input"),
        Menu: async (panel) => {
          await panel.locator(".menu-card.add").click();
          return panel.getByLabel("A new dish");
        },
        Questions: async (panel) => {
          await panel.getByRole("button", { name: "+ Add a question" }).click();
          return panel.getByLabel("A new question");
        },
      };
      for (const [name, openAdder] of Object.entries(adders)) {
        await page.getByRole("button", { name, exact: true }).click();
        const panel = page.locator(".hostpanel");
        await panel.getByRole("button", { name: "Edit", exact: true }).click();
        await expect(panel.getByRole("button", { name: "Done", exact: true })).toBeVisible();
        await expect(await openAdder(panel)).toBeVisible();
        await measure(`the host's ${name} panel, with Edit pressed`);
      }
      expect(cut).toEqual([]);
    });

// A heading word as long as "Thanksgiving" is wider than the card with text at 200% on a phone: the heading stops growing
// where the word still fits its line, on the narrowest phone too.
test("a name of one word as long as Thanksgiving stays on one line, with text at 200%, at 390 px and at 320 px", async ({ page }) => {
  execFileSync("psql", ["--quiet", DATABASE, "--command", "update events_event set name = 'Thanksgiving'"], {
    env: onThisMachine(),
    stdio: "pipe",
  });
  await page.goto(`/?k=${GUEST_CODE}`);
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText("Thanksgiving");
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  const lines = () =>
    heading.evaluate((words) => {
      const range = document.createRange();
      range.selectNodeContents(words);
      return new Set([...range.getClientRects()].filter((line) => line.width > 0).map((line) => Math.round(line.top))).size;
    });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(lines, `${width} px`).toBe(1);
  }
});

// The card's top row with text at 200%. On a phone the eyebrow stays beside the round buttons, its words on two lines, as
// it was. On the narrowest phone the row has no room for both: the buttons keep the top corner, and the eyebrow goes
// under them.
test("the card's top row, with text at 200%: the eyebrow stays beside the round buttons at 390 px, and goes under them at 320 px", async ({
  page,
}) => {
  await guest(page);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  const row = () =>
    page.locator(".topline").evaluate((line) => {
      const [eyebrow, buttons] = [".eyebrow", ".card-buttons"].map((one) => (line.querySelector(one) as Element).getBoundingClientRect());
      return {
        eyebrow: eyebrow.top >= buttons.bottom ? "under" : eyebrow.right <= buttons.left ? "beside" : "over",
        buttons: buttons.right >= line.getBoundingClientRect().right ? "in the corner" : "away from the corner",
      };
    });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(row).toEqual({ eyebrow: "beside", buttons: "in the corner" });
  await page.setViewportSize({ width: 320, height: 844 });
  await expect.poll(row).toEqual({ eyebrow: "under", buttons: "in the corner" });
});

// The turkey beside "Thank you" with text at 200%. On a phone it stays beside the heading, as it was. On the narrowest
// phone the row has no room for both: it goes to a row of its own under the heading, at the right, where its bubble has
// room in the card.
test('the turkey beside "Thank you", with text at 200%: it stays beside the heading at 390 px, and goes under it, at the right, at 320 px', async ({
  page,
}) => {
  await reply(page);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  const place = () =>
    page.locator(".thanks-head").evaluate((head) => {
      const [title, turkey] = ["h2", ".thanks-turkey"].map((one) => (head.querySelector(one) as Element).getBoundingClientRect());
      const row = head.getBoundingClientRect();
      return {
        turkey: turkey.top >= title.bottom ? "under" : turkey.left >= title.right ? "beside" : "over",
        side: turkey.left + turkey.width / 2 > row.left + row.width / 2 ? "right" : "left",
      };
    });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(place).toEqual({ turkey: "beside", side: "right" });
  await page.setViewportSize({ width: 320, height: 844 });
  await expect.poll(place).toEqual({ turkey: "under", side: "right" });
});

// The dishes' grid is in a box of its own, the room a container query measures (`.dish-room`, styles.css). The box holds
// the grid's margins: at normal text size the space above and below the dishes is what it was before the box.
test("the reply form, at the dishes: the space above and below the dishes is as it was", async ({ page }) => {
  await toTheDishes(page);
  const space = await page.locator("#dishes").evaluate((grid) => {
    const box = grid.getBoundingClientRect();
    const help = (grid.closest(".step") as Element).querySelector(".help") as Element;
    // The first thing drawn after the dishes, in the page's order.
    const next = [...document.querySelectorAll("body *")].find(
      (el) => grid.compareDocumentPosition(el) === Node.DOCUMENT_POSITION_FOLLOWING && el.getBoundingClientRect().height > 0,
    );
    return [box.top - help.getBoundingClientRect().bottom, (next as Element).getBoundingClientRect().top - box.bottom].map(
      (gap) => Math.round(gap * 10) / 10,
    );
  });
  expect(space).toEqual([5.6, 32]);
});

// The plain page's side gutter stops growing at its normal 16 px, as the occasion page's does: with text at 200% on a
// phone, the room it would take is the card's.
test("the list of invitations, with text at 200%: the card keeps its side gutter of 16 px, at 390 px and at 320 px", async ({ page }) => {
  await openList(page);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  const gutters = () =>
    page.locator(".card").evaluate((card) => {
      const box = card.getBoundingClientRect();
      return [Math.round(box.left), Math.round(document.documentElement.clientWidth - box.right)];
    });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(gutters, `${width} px`).toEqual([16, 16]);
  }
});

// The looks scroll down in their dialog, never sideways: the dialog's body scrolls, so the page's own check of a
// sideways scroll does not see it. With text at 200% on a phone, two cards to a row do not fit: one does.
test("the look picker, with text at 200%: the looks fit their dialog, with no sideways scroll in it, at 390 px and at 320 px", async ({
  page,
}) => {
  await SCREENS["the look picker"](page);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  const past = () => page.locator(".look-dialog-body").evaluate((body) => body.scrollWidth - body.clientWidth);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(past, `${width} px`).toBeLessThanOrEqual(1);
  }
});

// Every look in the registry, at each setup of the layout check (with text at 200% at 320 px wide among them): the
// guest's card before a reply, the card after a Yes at each saying of the turkey beside "Thank you", and Practice with
// the look picked. Each look has words of its own in its bubbles, so one look's check says nothing of another's. Phone
// only, to keep the run short: the setups are the same page at a desktop.
const FOOT = ".made-by-row .speech";
for (const key of KEYS) {
  test(`in the look ${nameOf(key)}: the card before a reply, after a Yes at each saying, and Practice hold their shape`, async ({
    page,
  }, info) => {
    test.skip(!info.project.name.endsWith("phone"), "every look runs at phone size only");
    execFileSync("psql", ["--quiet", DATABASE, "--command", dressedIn(key, null)], { env: onThisMachine(), stdio: "pipe" });
    const found: string[] = [];
    const measure = async (screen: string) => found.push(...(await layoutProblems(page)).map((line) => `${screen}: ${line}`));
    await guest(page);
    await expect(page.locator(FOOT)).toHaveCount(2);
    await measure("before a reply");
    await reply(page);
    const said = await atEachSaying(page, page.locator(".thanks-turkey .speech"), (saying) => measure(`after a Yes, at "${saying}"`));
    if (key === "thanksgiving") expect(said).toEqual(["Goble! Goble!", "Gobble! Gobble!"]);
    await practice(page);
    const own = await page.locator(FOOT).first().textContent();
    await pickLook(page.getByRole("region", { name: "Practice", exact: true }), nameOf(key));
    await expect(page.locator(FOOT)).toHaveCount(2);
    if (key !== OWN_LOOK) await expect(page.locator(FOOT).first()).not.toHaveText(own ?? "");
    await measure("Practice");
    expect(found).toEqual([]);
  });
}
