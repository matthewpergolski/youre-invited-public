import { type Browser, expect, type Page, test } from "@playwright/test";
import { GUEST_CODE, STILL } from "../playwright.config";
import { aFreshEvent } from "./fresh";
import { guestHeaders, hostHeaders, openAsHost } from "./open-host";

// The questions behind Edit: what the host changes in the Questions panel, and how the reply form follows.

test.beforeEach(aFreshEvent);

// A guest on a phone of its own.
async function aGuest(browser: Browser, baseURL: string | undefined) {
  const page = await (await browser.newContext({ ...STILL, baseURL })).newPage();
  await page.goto(`/?k=${GUEST_CODE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Harvest Supper");
  return page;
}

// Each line of the panel as its words, then its label.
const lines = (page: Page) =>
  page.locator(".questions li").evaluateAll((all) => all.map((one) => `${one.querySelector(".question-words")?.firstChild?.textContent} | ${one.querySelector(".question-need")?.textContent ?? ""}`));
const line = (page: Page, words: string) => page.locator(".questions li", { has: page.locator(".question-words", { hasText: words }) });
const asked = (page: Page) => page.locator("[data-step]").evaluateAll((steps) => steps.map((step) => (step as HTMLElement).dataset.step));

test("the host changes the questions behind Edit, and the reply form asks what the host set", async ({ page, browser, baseURL }) => {
  await openAsHost(page);
  await page.getByRole("button", { name: "Questions", exact: true }).click();
  // The panel opens read only: the six built-in questions, each with one label.
  expect(await lines(page)).toEqual([
    "Can you make it? | required",
    "Last name | required",
    "How many people, including you? | required",
    "Who's coming? | required",
    "What is your family bringing? | required",
    "Allergies, or anything the cook should know? | optional",
  ]);
  await expect(page.locator(".hostpanel input")).toHaveCount(0);
  await expect(page.locator("button.question-line")).toHaveCount(0);
  // Read only, a question is the same row with an edge as in Edit; Edit adds the arrow.
  const edge = () => line(page, "Last name").evaluate((row) => [getComputedStyle(row).borderTopWidth, getComputedStyle(row).borderRadius, Math.round(row.getBoundingClientRect().height)].join());
  const readOnly = await edge();
  expect(readOnly.startsWith("1px,12px,")).toBe(true);
  await expect(page.locator(".question-arrow")).toHaveCount(0);

  await page.getByRole("button", { name: "Edit" }).click();
  const controls = page.locator(".menu-controls");
  // With Edit, each question is a row with an edge and an arrow: it shows that it can be tapped.
  await expect(page.locator(".question-arrow")).toHaveCount(6);
  expect(await edge()).toBe(readOnly);
  // "Who's coming?" is switched off: it stays in the list, and says so.
  await line(page, "Who's coming?").locator(".question-line").click();
  await expect(controls).toHaveCount(1);
  // One choice of three for a built-in question: it cannot be removed, so "Not asked" takes it off the form.
  // One line or stacked, at each width and text size: choice-rows.spec.ts.
  await expect(controls.getByRole("radio")).toHaveCount(3);
  await controls.getByText("Not asked", { exact: true }).click();
  await expect(line(page, "Who's coming?").locator(".question-need")).toHaveText("not asked");
  await expect(controls.getByRole("radio", { name: "Not asked" })).toBeChecked();
  // The last name may be left empty: the panel says what that means for a reply.
  await line(page, "Last name").locator(".question-line").click();
  await controls.getByText("Optional", { exact: true }).click();
  await expect(line(page, "Last name").locator(".question-need")).toHaveText("optional");
  await expect(controls).toContainText('A reply with no last name is saved as "Guest".');
  // It is reworded: saved when the host leaves the box.
  await controls.getByLabel("The words").fill("Family name");
  await controls.getByLabel("The words").blur();
  await expect(line(page, "Family name")).toHaveCount(1);
  // Two questions of the host's own: one yes or no, one multiple choice.
  await page.getByRole("button", { name: "+ Add a question" }).click();
  await controls.getByLabel("A new question").fill("Will you stay over?");
  await controls.getByLabel("A new question").press("Enter");
  await expect(line(page, "Will you stay over?")).toHaveCount(1);
  // One of the host's own has two choices, and Remove: the host removes a question that is not wanted.
  await line(page, "Will you stay over?").locator(".question-line").click();
  await expect(controls.getByRole("radio")).toHaveCount(2);
  await expect(controls.getByRole("button", { name: "Remove" })).toBeVisible();
  // The open question holds little: no small print for a question that nobody answered.
  await expect(controls.locator(".question-note")).toHaveCount(0);
  await page.getByRole("button", { name: "+ Add a question" }).click();
  await controls.getByLabel("A new question").fill("Which meal?");
  await controls.getByLabel("Kind of answer").selectOption("choice");
  // Multiple choice needs its choices.
  await controls.getByRole("button", { name: "Add", exact: true }).click();
  await expect(controls.locator('[role="status"]')).toHaveText("A multiple-choice question needs 2 to 8 choices, one on a line.");
  await controls.getByLabel("The choices, one on a line").fill("Fish\nBeef\n");
  await controls.getByRole("button", { name: "Add", exact: true }).click();
  await expect(line(page, "Which meal?").locator(".question-choices")).toHaveText("Fish · Beef");
  // The stay-over question must be answered, and goes after the meal.
  await line(page, "Will you stay over?").locator(".question-line").click();
  await controls.getByText("Required", { exact: true }).click();
  await expect(line(page, "Will you stay over?").locator(".question-need")).toHaveText("required");
  await page.getByRole("button", { name: 'Move "Will you stay over?" down' }).click();
  await expect.poll(async () => (await lines(page)).slice(1, 9)).toEqual([
    "Family name | optional",
    "How many people, including you? | required",
    "Who's coming? | not asked",
    "What is your family bringing? | required",
    "Allergies, or anything the cook should know? | optional",
    "Which meal? | optional",
    "Will you stay over? | required",
    "+ Add a question | ",
  ]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".hostpanel input")).toHaveCount(0);

  // A guest gets the form as the host set it.
  const guest = await aGuest(browser, baseURL);
  await guest.getByText("Yes", { exact: true }).click();
  await expect(guest.getByLabel("Family name (optional)")).toBeVisible();
  await guest.getByRole("button", { name: "Skip" }).click();
  await guest.getByLabel("How many people, including you?").fill("2");
  await guest.getByRole("button", { name: "Next" }).click();
  // "Who's coming?" is not asked: the dishes follow the number of people.
  expect(await asked(guest)).toEqual(["household", "headcount", "dishes"]);
  await guest.locator('#dishes label:has(input[value="salad"])').click();
  // The note for the cook may be left empty: it says Skip, as every such question does.
  await guest.getByRole("button", { name: "Skip" }).click();
  // The meal can be skipped, or one of its choices picked.
  await expect(guest.getByRole("button", { name: "Skip" })).toBeVisible();
  await guest.getByText("Beef", { exact: true }).click();
  await guest.getByRole("button", { name: "Next" }).click();
  // The last question must be answered: Reply says so, and nothing is sent.
  await guest.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(guest.locator(".step-msg").last()).toHaveText("Please answer this question.");
  await guest.getByRole("radiogroup", { name: "Will you stay over?" }).getByText("Yes").click();
  await guest.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(guest.getByRole("heading", { name: "Thank you" })).toBeVisible();
  // A reply with no last name is a Guest. Its plate has no names under a tap.
  await expect(guest.locator(".plate.mine .who")).toHaveText(["Guest"]);
  await guest.reload();
  await expect(guest.locator("#thanks-line")).toHaveText("We have you down. Looking forward to Harvest Supper.");
  // Every question is answered: the thanks has no card of questions, and shows no answer again.
  await expect(guest.locator(".answers-card")).toHaveCount(0);
  await expect(guest.getByText("Which meal? Beef")).toHaveCount(0);
  // The answers are in the reply's own form, filled in: that is where a household sees and changes them.
  await guest.getByRole("button", { name: "Change your reply" }).click();
  await expect(guest.getByRole("radiogroup", { name: "Which meal?" }).getByRole("radio", { name: "Beef" })).toBeChecked();
  await expect(guest.getByRole("radiogroup", { name: "Will you stay over?" }).getByRole("radio", { name: "Yes" })).toBeChecked();
  await guest.context().close();

  // The host sees the reply, and a count for each choice.
  await page.reload();
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  await expect(page.locator(".household-row")).toContainText(["Guest"]);
  // Replies has the family's own answers on its card, and no count of answers: each question's count is in
  // Questions, under its words.
  await page.getByRole("button", { name: /^Guest/ }).click();
  await expect(page.locator(".household-reply > div", { hasText: "Which meal?" }).locator("dd")).toHaveText("Beef");
  await expect(page.locator(".hostpanel")).not.toContainText("0 Fish");
  await page.getByRole("button", { name: "Questions", exact: true }).click();
  await expect(line(page, "Which meal?").locator(".question-count")).toHaveText("0 Fish · 1 Beef");
  await expect(line(page, "Will you stay over?").locator(".question-count")).toHaveText("1 yes · 0 no");
  await page.getByRole("button", { name: "Replies", exact: true }).click();
  // A question that a family answered keeps its kind, and goes only when the host means it.
  await page.getByRole("button", { name: "Questions", exact: true }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  await line(page, "Which meal?").locator(".question-line").click();
  // Its kind is not offered, and one line says why, and that its answers stay with it.
  await expect(controls.getByLabel("Kind of answer")).toHaveCount(0);
  await expect(controls.locator(".question-note")).toHaveText(["1 family answered it. Its kind stays, and its answers stay with it when you change the words."]);
  await controls.getByRole("button", { name: "Remove" }).click();
  await expect(controls.locator('[role="status"]')).toHaveText("1 family answered it. Press Remove again to remove the question and their answers.");
  await expect(line(page, "Which meal?")).toHaveCount(1);
  await controls.getByRole("button", { name: "Remove it and its answers" }).click();
  await expect(line(page, "Which meal?")).toHaveCount(0);
});

test("a guest whose page is older than the questions is told so, gets the new ones, and can then reply", async ({ page, browser, baseURL }) => {
  const guest = await aGuest(browser, baseURL);
  await guest.getByText("Yes", { exact: true }).click();
  await guest.getByLabel("Last name").fill("Birch");
  await guest.getByRole("button", { name: "Next" }).click();
  await guest.getByLabel("How many people, including you?").fill("2");
  await guest.getByRole("button", { name: "Next" }).click();
  await guest.getByLabel("Who's coming?").fill("Karl and Ute");
  await guest.getByRole("button", { name: "Next" }).click();
  await guest.locator('#dishes label:has(input[value="salad"])').click();
  // Meanwhile the host switches "Who's coming?" off, and adds a question that must be answered.
  await openAsHost(page);
  const headers = await hostHeaders(page);
  const change = async (data: Record<string, unknown>) => expect((await page.request.post("/api/host/questions", { data, headers })).status()).toBe(200);
  await change({ change: "ask", key: "names", on: false });
  await change({ change: "add", words: "Will you stay over?", kind: "yes_no", choices: [] });
  const key = (await (await page.request.get("/api/host")).json()).questions.at(-1).key;
  await change({ change: "require", key, on: true });

  await guest.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(guest.locator(".error")).toHaveText("The questions have just changed. Please look at your answers, then send again.");
  // Nothing was saved. The form has the questions as they are now, all open, and what was typed is still there.
  expect((await (await page.request.get("/api/host")).json()).totals.replied).toBe(0);
  expect(await asked(guest)).toEqual(["household", "headcount", "dishes", "food_note", key]);
  await expect(guest.getByLabel("Last name")).toHaveValue("Birch");
  await guest.getByRole("radiogroup", { name: "Will you stay over?" }).getByText("No").click();
  await guest.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(guest.getByRole("heading", { name: "Thank you" })).toBeVisible();
  const reply = (await (await page.request.get("/api/host")).json()).households[0].reply;
  expect([reply.household, reply.names, reply.answers[key]]).toEqual(["Birch", null, "no"]);
  await guest.context().close();
});

test("the host moves any question but the first, and the form asks the questions in that order", async ({ page, browser, baseURL }) => {
  await openAsHost(page);
  await page.getByRole("button", { name: "Questions", exact: true }).click();
  // The Edit button does not touch the first row.
  const [edit, first] = [await page.getByRole("button", { name: "Edit" }).boundingBox(), await page.locator(".questions li").first().boundingBox()];
  expect(edit && first && first.y - (edit.y + edit.height) >= 4).toBe(true);
  await page.getByRole("button", { name: "Edit" }).click();
  const controls = page.locator(".menu-controls");
  // "Can you make it?" stays first, and says why.
  await line(page, "Can you make it?").locator(".question-line").click();
  await expect(page.getByRole("button", { name: /^Move/ })).toHaveCount(0);
  await expect(controls).toContainText("This question stays first: a No ends the form there.");
  // A built-in question moves: "Who's coming?" goes above the last name.
  await line(page, "Who's coming?").locator(".question-line").click();
  await page.getByRole("button", { name: 'Move "Who\'s coming?" up' }).click();
  await expect.poll(async () => (await lines(page))[2]).toBe("Who's coming? | required");
  await page.getByRole("button", { name: 'Move "Who\'s coming?" up' }).click();
  await expect.poll(async () => (await lines(page))[1]).toBe("Who's coming? | required");
  // It is the highest now: it cannot pass "Can you make it?".
  await expect(page.getByRole("button", { name: 'Move "Who\'s coming?" up' })).toBeDisabled();
  // One of the host's own goes between two built-in questions.
  await page.getByRole("button", { name: "+ Add a question" }).click();
  await controls.getByLabel("A new question").fill("Will you stay over?");
  await controls.getByLabel("A new question").press("Enter");
  await line(page, "Will you stay over?").locator(".question-line").click();
  for (let place = 6; place > 2; place--) {
    await page.getByRole("button", { name: 'Move "Will you stay over?" up' }).click();
    await expect.poll(async () => (await lines(page)).indexOf("Will you stay over? | optional")).toBe(place - 1);
  }
  expect((await lines(page)).slice(0, 7)).toEqual([
    "Can you make it? | required",
    "Who's coming? | required",
    "Will you stay over? | optional",
    "Last name | required",
    "How many people, including you? | required",
    "What is your family bringing? | required",
    "Allergies, or anything the cook should know? | optional",
  ]);
  await page.getByRole("button", { name: "Done" }).click();

  // A guest is asked in that order.
  const guest = await aGuest(browser, baseURL);
  await guest.getByText("Yes", { exact: true }).click();
  await expect(guest.getByLabel("Who's coming?")).toBeFocused();
  await guest.getByLabel("Who's coming?").fill("Karl and Ute");
  await guest.getByRole("button", { name: "Next" }).click();
  await guest.getByRole("button", { name: "Skip" }).click();
  await guest.getByLabel("Last name").fill("Birch");
  await guest.getByRole("button", { name: "Next" }).click();
  await guest.getByLabel("How many people, including you?").fill("2");
  await guest.getByRole("button", { name: "Next" }).click();
  expect((await asked(guest)).map((step) => (step?.startsWith("q-") ? "own" : step))).toEqual(["names", "own", "household", "headcount", "dishes"]);
  await guest.locator('#dishes label:has(input[value="salad"])').click();
  await guest.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(guest.getByRole("heading", { name: "Thank you" })).toBeVisible();
  await guest.context().close();
  // A family that says No is asked its last name, wherever that question stands, and nothing else.
  const no = await aGuest(browser, baseURL);
  await no.getByText("No", { exact: true }).click();
  expect(await asked(no)).toEqual(["household"]);
  await expect(no.getByLabel("Last name")).toBeFocused();
  await no.getByLabel("Last name").fill("Rowan");
  await no.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(no.getByRole("heading", { name: "Thank you" })).toBeVisible();
  await no.context().close();
});

test("a question added after a family replied: the host's view of that family shows it as the family sees it, switched off", async ({ page, browser, baseURL }) => {
  // The Birch family replies before the question is there.
  const guest = await aGuest(browser, baseURL);
  const { stamp } = await (await guest.request.get("/api/invite")).json();
  const reply = { coming: true, household: "Birch", headcount: 2, names: "Karl and Ute", dishes: ["salad"], stamp };
  expect((await guest.request.post("/api/reply", { data: reply, headers: await guestHeaders(guest) })).status()).toBe(200);
  // The host adds a question in the Questions panel, and makes it one that must be answered.
  await openAsHost(page);
  await page.getByRole("button", { name: "Questions", exact: true }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  const controls = page.locator(".menu-controls");
  await page.getByRole("button", { name: "+ Add a question" }).click();
  await controls.getByLabel("A new question").fill("Will you stay over?");
  await controls.getByLabel("A new question").press("Enter");
  await line(page, "Will you stay over?").locator(".question-line").click();
  await controls.getByText("Required", { exact: true }).click();
  await expect(line(page, "Will you stay over?").locator(".question-need")).toHaveText("required");
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Questions", exact: true }).click();

  // View as a family, also after the page is loaded again: the card asks what the family will be asked.
  for (const again of [false, true]) {
    if (again) await page.reload();
    await page.getByRole("button", { name: "View as a family" }).click();
    await page.getByRole("button", { name: "Birch", exact: true }).click();
    await expect(page.locator(".viewing-as")).toHaveText("You are seeing what the Birch family sees.");
    const card = page.locator(".answers-card");
    await expect(card.getByRole("heading")).toHaveText("One more question");
    await expect(card.getByRole("radiogroup", { name: "Will you stay over?" }).getByRole("radio")).toHaveCount(2);
    // A view saves nothing: the two choices and Save are switched off, and the card says where to answer for a family.
    expect(await card.getByRole("radio").evaluateAll((all) => all.map((one) => (one as HTMLInputElement).disabled))).toEqual([true, true]);
    await expect(card.getByRole("button", { name: "Save" })).toBeDisabled();
    await expect(card.locator(".help")).toHaveText('Only the family can answer here. To answer for it, use "Change your reply".');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  }
  expect((await (await page.request.get("/api/host")).json()).households.find((row: { household: string }) => row.household === "Birch").reply.answers).toEqual({});

  // The family's own page has the same card, and there it can answer.
  await guest.reload();
  const own = guest.locator(".answers-card");
  await expect(own.getByRole("heading")).toHaveText("One more question");
  await own.getByRole("radiogroup", { name: "Will you stay over?" }).getByText("No").click();
  await own.getByRole("button", { name: "Save" }).click();
  // The business is done: the card goes, and one line says that it was saved. On the next visit that is gone too.
  await expect(guest.getByText("Saved. Thank you.")).toBeVisible();
  await expect(own).toHaveCount(0);
  await guest.reload();
  await expect(guest.locator("#thanks-line")).toBeVisible();
  await expect(own).toHaveCount(0);
  await expect(guest.getByText("Saved. Thank you.")).toHaveCount(0);
  // The host's view of the family has no card now either, and the host has the answer in Replies.
  await page.reload();
  await page.getByRole("button", { name: "View as a family" }).click();
  await page.getByRole("button", { name: "Birch", exact: true }).click();
  await expect(page.locator(".viewing-as")).toBeVisible();
  await expect(page.locator(".answers-card")).toHaveCount(0);
  expect(Object.values((await (await page.request.get("/api/host")).json()).households.find((row: { household: string }) => row.household === "Birch").reply.answers)).toEqual(["no"]);
  await guest.context().close();
});
