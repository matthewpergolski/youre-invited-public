import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { answerInThePage } from "../api/client";
import { forgetChoice, holdLookInThePage } from "../look";
import { askForLessMotion, lessMotion } from "../motion";
import { PRACTICE_NAME } from "../practice";
import { holdSoundInThePage, sceneAtRest, soundOn } from "../scene";
import { startPractice } from "./PracticePage";

// The window's width, as a browser's: the bar is narrow under 1200 pixels.
const sized = (width: number) =>
  (window as unknown as { happyDOM: { setViewport: (size: { width: number; height: number }) => void } }).happyDOM.setViewport({
    width,
    height: 800,
  });

const realFetch = globalThis.fetch;
// Every request the page sends, whatever its kind: its method and its address.
let requests: string[] = [];
beforeEach(() => {
  sized(1440);
  requests = [];
  globalThis.fetch = mock(async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push(`${init?.method ?? "GET"} ${String(input)}`);
    return new Response("{}", { status: 500 });
  }) as unknown as typeof fetch;
});
afterEach(() => {
  sized(1024);
  globalThis.fetch = realFetch;
  answerInThePage(null);
  askForLessMotion(null);
  holdLookInThePage(false);
  holdSoundInThePage(false);
  forgetChoice();
  sceneAtRest();
  localStorage.clear();
  sessionStorage.clear();
  delete document.documentElement.dataset.occasion;
  delete document.documentElement.dataset.theme;
});

// The Event panel's help for Who's invited: the bar shows the same words.
const HELP =
  "Families: guests reply by last name, for their whole family. Friends: guests reply by their own name. Just one person: a date or a one-on-one; the table shows just the two of you.";

const pick = (label: string | RegExp) => fireEvent.click(screen.getByLabelText(label));
const box = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const thanks = () => screen.findByRole("heading", { name: "Thank you" });
const toggle = (name: string) => screen.getByRole("switch", { name });
const isOn = (name: string) => toggle(name).getAttribute("aria-checked");
const bar = () => screen.getByRole("region", { name: "Practice" });
const moreButton = () => within(bar()).getByRole("button", { name: "More" });
// More, open: the controls it holds can then be pressed.
function openMore() {
  if (moreButton().getAttribute("aria-expanded") !== "true") fireEvent.click(moreButton());
  return within(bar()).getByRole("group", { name: "More" });
}
// What a person meets in a part of the bar, in order: its words, each named group as [its name], and each control by
// its name. `leaving`: a part inside it that is not counted (More, for the bar's own line).
function said(part: HTMLElement, leaving?: HTMLElement) {
  const named = (one: HTMLElement) => {
    if (one.matches("[role=group], fieldset")) {
      const by = one.getAttribute("aria-labelledby");
      return `[${by ? document.getElementById(by)?.textContent : one.querySelector("legend")?.textContent}]`;
    }
    if (one instanceof HTMLSelectElement) return one.labels?.[0]?.textContent;
    return one.getAttribute("aria-label") ?? one.textContent;
  };
  return [...part.querySelectorAll<HTMLElement>("p, button, select, [role=group], fieldset")]
    .filter((one) => !leaving?.contains(one) && !one.closest("[role=menu]"))
    .map(named);
}
// What More opens, open or not.
const moreGroup = () => document.getElementById(moreButton().getAttribute("aria-controls") ?? "") as HTMLElement;
const line = () => said(bar(), moreGroup());
// A look, as the admin picks it: from the short list when it is there, otherwise from every look.
function pickLook(name: string) {
  fireEvent.click(screen.getByRole("button", { name: /^Look: / }));
  const common = screen.queryByRole("menuitemradio", { name });
  if (common) return fireEvent.click(common);
  fireEvent.click(screen.getByRole("menuitem", { name: /^All looks/ }));
  fireEvent.click(within(screen.getByRole("dialog", { name: "Choose a look" })).getByRole("button", { name }));
}

// A whole Yes, as the Rowan household, through every question the practice invitation asks. `dessert`: the host's own
// question is answered in the form; otherwise it is left for the thanks.
async function aYes(dessert = true) {
  pick("Yes");
  type("Last name", "Rowan");
  press("Next");
  type("How many people, including you?", "3");
  press("Next");
  type("Who's coming?", "Ash, Bo, and Cy");
  press("Next");
  pick(/Mashed potatoes/);
  press("Skip");
  if (dessert) fireEvent.click(screen.getByRole("radio", { name: "Yes", checked: false }));
  press("Reply");
  await thanks();
}

async function aNo() {
  pick("No");
  type("Last name", "Hazel");
  press("Reply");
  await thanks();
}

test("the practice invitation is made-up data, and it asks the server for nothing", () => {
  render(startPractice());
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(PRACTICE_NAME);
  expect(screen.getByText("At the Linden home in Willow Creek.")).toBeTruthy();
  expect(screen.getByText("Can you make it?")).toBeTruthy();
  expect(requests).toEqual([]);
});

test("a whole Yes and a whole No send no request that writes, set no cookie, and show the made-up households", async () => {
  render(startPractice());
  await aYes();
  expect(screen.getAllByText("Featherstonehaugh-Montgomery-Abernathy").length).toBeGreaterThan(0);
  expect(screen.getAllByText("Grandma's maple sweet potato casserole").length).toBeGreaterThan(0);
  // The household's own seat is at the table.
  expect(screen.getAllByText("Rowan").length).toBeGreaterThan(0);
  press("Change your reply");
  // "Can you make it?" is the first question with a No.
  fireEvent.click(screen.getAllByLabelText("No")[0]);
  press("Reply");
  await waitFor(() => expect(screen.getByText(/We have you down as not able to make it|We'll miss you this year/)).toBeTruthy());
  press("Start over");
  await aNo();
  expect(requests.filter((request) => !request.startsWith("GET "))).toEqual([]);
  expect(document.cookie).toBe("");
});

test("the host's own question left for later is answered on the thanks, in the page", async () => {
  render(startPractice());
  await aYes(false);
  expect(screen.getByRole("heading", { name: "One more question" })).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: "Yes", checked: false }));
  press("Save");
  expect(await screen.findByText("Saved. Thank you.")).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "One more question" })).toBeNull();
  expect(requests).toEqual([]);
});

test("the feedback door says that nothing goes from practice", async () => {
  render(startPractice());
  press("Submit feedback");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "A note" } });
  press("Send");
  expect(await screen.findByText("This is the practice invitation. Feedback goes from a real one.")).toBeTruthy();
  expect(requests).toEqual([]);
});

test("each control of the bar applies at once", async () => {
  render(startPractice());
  const root = document.documentElement;
  expect(root.dataset.occasion).toBe("thanksgiving");

  pickLook("Halloween");
  await waitFor(() => expect(root.dataset.occasion).toBe("halloween"));
  pickLook("Wedding");
  await waitFor(() => expect(root.dataset.occasion).toBe("wedding"));
  expect(screen.getByRole("button", { name: "Look: Wedding" })).toBeTruthy();

  // Light or dark: two radio buttons in More, one checked.
  openMore();
  const [light, dark] = [screen.getByRole("radio", { name: "Light" }), screen.getByRole("radio", { name: "Dark" })] as HTMLInputElement[];
  expect([light.checked, dark.checked]).toEqual([true, false]);
  fireEvent.click(dark);
  expect(root.dataset.theme).toBe("dark");
  expect([light.checked, dark.checked]).toEqual([false, true]);
  // The card's own button shows the same look, and changes the bar's.
  press("Switch to the light look");
  expect([light.checked, dark.checked]).toEqual([true, false]);

  // The tests run as for a person who asked for less motion: the switch starts on, and turns it off.
  expect(isOn("Less motion")).toBe("true");
  fireEvent.click(toggle("Less motion"));
  expect(lessMotion()).toBe(false);
  expect(isOn("Less motion")).toBe("false");

  expect(isOn("Sound")).toBe("true");
  fireEvent.click(toggle("Sound"));
  expect(soundOn()).toBe(false);
  expect(screen.getByRole("button", { name: "Switch the sound on" })).toBeTruthy();
  // And the card's button changes the bar's.
  press("Switch the sound on");
  expect(isOn("Sound")).toBe("true");
});

test("wide, the bar is the invitation and its actions, then More; More holds the visit and the guest's settings", async () => {
  render(startPractice());
  expect(line()).toEqual(["Look: Thanksgiving", "Food", "See the email", "Start over", "More"]);
  expect(screen.getByText("Practice").getAttribute("title")).toBe("Practice: nothing is saved");
  expect(moreButton().getAttribute("aria-expanded")).toBe("false");
  expect(said(openMore())).toEqual([
    "[The invitation]",
    "Who's invited",
    HELP,
    "[The visit]",
    "Reopen",
    "[The guest's settings]",
    "[Light or dark]",
    "Less motion",
    "Sound",
  ]);
  expect(moreButton().getAttribute("aria-expanded")).toBe("true");
  const reopen = screen.getByRole("button", { name: "Reopen" });
  expect(document.getElementById(reopen.getAttribute("aria-describedby") ?? "")?.textContent).toBe("Later, as the same family");
  const chip = screen.getByRole("button", { name: "Look: Thanksgiving" }).querySelector(".look-chip") as HTMLElement;
  await waitFor(() => expect(chip.querySelector("svg")).toBeTruthy());
  expect(chip.style.background).toContain("radial-gradient");
});

test("Start over returns to the welcome, with the flight when motion is on", async () => {
  render(startPractice());
  await aYes();
  press("Start over");
  expect(screen.queryByRole("heading", { name: "Thank you" })).toBeNull();
  expect(screen.getByText("Can you make it?")).toBeTruthy();

  openMore();
  fireEvent.click(toggle("Less motion"));
  press("Start over");
  expect(screen.getByRole("button", { name: "Skip the opening" })).toBeTruthy();
});

// The scene's greeting on a return visit, over the card: its two lines.
const greeting = () => document.querySelector(".encore")?.textContent ?? "";

test("Reopen before a reply opens the card again, with no flight and no Welcome back; the form starts fresh", () => {
  askForLessMotion(false);
  render(startPractice());
  press("Skip the opening");
  pick("No");
  type("Last name", "Hazel");
  openMore();
  const reopen = screen.getByRole("button", { name: "Reopen" });
  expect(reopen.getAttribute("aria-disabled")).toBeNull();
  expect(reopen.hasAttribute("disabled")).toBe(false);
  fireEvent.click(reopen);
  expect(screen.queryByRole("button", { name: "Skip the opening" })).toBeNull();
  expect(greeting()).not.toContain("Welcome back");
  expect(screen.getByText("Can you make it?")).toBeTruthy();
  expect(screen.queryByLabelText("Last name")).toBeNull();
  // More closes, so that the card shows, and the focus is back on More.
  expect(moreButton().getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement === moreButton()).toBe(true);
});

test("Reopen after a Yes says Welcome back and the days to go, and keeps the reply; Start over forgets it", async () => {
  render(startPractice());
  await aYes();
  askForLessMotion(false);
  openMore();
  press("Reopen");
  await waitFor(() => expect(greeting()).toContain("Welcome back"));
  expect(greeting()).toMatch(/\d+ days to go/);
  expect(screen.getByRole("heading", { name: "Thank you" })).toBeTruthy();
  expect(screen.getAllByText("Rowan").length).toBeGreaterThan(0);
  // Again: the reply is still kept.
  openMore();
  press("Reopen");
  expect(screen.getByRole("heading", { name: "Thank you" })).toBeTruthy();
  press("Start over");
  expect(screen.queryByRole("heading", { name: "Thank you" })).toBeNull();
  openMore();
  press("Reopen");
  expect(screen.queryByRole("heading", { name: "Thank you" })).toBeNull();
  expect(screen.getByText("Can you make it?")).toBeTruthy();
});

test("Reopen after a No says Welcome back and that they will be missed", async () => {
  render(startPractice());
  await aNo();
  askForLessMotion(false);
  openMore();
  press("Reopen");
  await waitFor(() => expect(greeting()).toContain("Welcome back"));
  expect(greeting()).toContain("We'll miss you this year.");
  expect(await screen.findByText("We have you down as not able to make it. We'll miss you this year.")).toBeTruthy();
});

test("no control is named Come back, at either width, with or without a reply", async () => {
  render(startPractice());
  const comeBack = () => screen.queryAllByRole("button", { name: /come back/i, hidden: true });
  expect(comeBack()).toEqual([]);
  await aNo();
  expect(comeBack()).toEqual([]);
  cleanup();
  sized(390);
  render(startPractice());
  openMore();
  expect(comeBack()).toEqual([]);
});

// The admin's way back, as a guest's: the card's first line, in the card (WayBack.tsx), and not in the bar.
const way = () => within(document.querySelector("section.card") as HTMLElement).getByRole("button", { name: "Your invitations" });

test("Your invitations is the card's first control, as a guest's, and not the bar's; a tap ends the choice of an invitation, then opens the list", async () => {
  const assign = spyOn(window.location, "assign").mockImplementation(() => {});
  globalThis.fetch = mock(async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push(`${init?.method ?? "GET"} ${String(input)}`);
    return Response.json({ invitations: [] });
  }) as unknown as typeof fetch;
  try {
    render(startPractice());
    const card = document.querySelector("section.card") as HTMLElement;
    const first = [...card.querySelectorAll<HTMLElement>("a[href], button, select, input, [tabindex='0']")].find(
      (one) => !one.closest("[hidden]") && !one.hasAttribute("disabled"),
    );
    expect(first === way()).toBe(true);
    expect(within(bar()).queryAllByRole("button", { name: "Your invitations" }).length).toBe(0);
    fireEvent.click(way());
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
    expect(requests).toEqual(["POST /api/host/deselect"]);
  } finally {
    assign.mockRestore();
  }
});

test("when the list does not open, an alert says so under the way, and the practice stays as it was", async () => {
  const assign = spyOn(window.location, "assign").mockImplementation(() => {});
  try {
    render(startPractice());
    pick("No");
    type("Last name", "Hazel");
    fireEvent.click(way());
    const alert = await within(way().parentElement as HTMLElement).findByRole("alert");
    expect(alert.textContent).toBe("Your invitations did not open. Check your connection, then try again.");
    expect(assign).not.toHaveBeenCalled();
    expect(requests).toEqual(["POST /api/host/deselect"]);
    expect(box("Last name").value).toBe("Hazel");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(PRACTICE_NAME);
    // The practice still answers in the page: a reply goes nowhere.
    press("Reply");
    await thanks();
    expect(requests).toEqual(["POST /api/host/deselect"]);
  } finally {
    assign.mockRestore();
  }
});

test("See the email shows the chosen look's email, drawn from a sample", async () => {
  // The test page loads no frame: the address is what is checked here, and the server's tests check the email.
  (window as unknown as { happyDOM: { settings: { disableIframePageLoading: boolean } } }).happyDOM.settings.disableIframePageLoading =
    true;
  render(startPractice());
  pickLook("Wedding");
  press("See the email");
  expect(screen.getByRole("heading", { name: "The reply email, in Wedding" })).toBeTruthy();
  const frame = screen.getByTitle("The reply email") as HTMLIFrameElement;
  expect(new URL(frame.src, location.href).pathname).toBe("/practice/email");
  expect(new URL(frame.src, location.href).searchParams.get("look")).toBe("wedding");
  press("Close");
});

// The admin's own saved choices, from a real invitation: the practice changes neither.
const SAVED = { look: "light", sound: "on", "flight-seen": "seen" };
const stored = (storage: Storage) => JSON.stringify(Object.fromEntries(Object.entries(storage).sort()));

test("a whole practice run, with every control of the bar and of the card, leaves the browser's storage as it was", async () => {
  for (const [key, value] of Object.entries(SAVED)) localStorage.setItem(key, value);
  sessionStorage.setItem("kept", "a draft");
  const before = { local: stored(localStorage), session: stored(sessionStorage) };
  render(startPractice());
  const root = document.documentElement;

  pickLook("Wedding");
  openMore();
  fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
  expect(root.dataset.theme).toBe("dark");
  fireEvent.click(toggle("Sound"));
  // The bar's choice holds over what the device saved, and the card's own buttons show it.
  expect(isOn("Sound")).toBe("false");
  expect(soundOn()).toBe(false);
  expect(screen.getByRole("button", { name: "Switch the sound on" })).toBeTruthy();
  press("See the email");
  press("Close");
  await aYes();
  openMore();
  press("Reopen");
  press("Watch the flight again");
  press("Skip the opening");
  // The card's own buttons change the bar's, and save nothing either.
  press("Switch to the light look");
  expect(root.dataset.theme).toBe("light");
  openMore();
  expect((screen.getByRole("radio", { name: "Dark" }) as HTMLInputElement).checked).toBe(false);
  press("Switch the sound on");
  expect(isOn("Sound")).toBe("true");
  press("Switch to the dark look");
  press("Switch the sound off");
  expect(isOn("Sound")).toBe("false");
  fireEvent.click(toggle("Less motion"));
  press("Start over");

  expect({ local: stored(localStorage), session: stored(sessionStorage) }).toEqual(before);
});

test("Watch the flight again plays the practice flight in place, and keeps the practice reply", async () => {
  render(startPractice());
  await aNo();
  press("Watch the flight again");
  expect(screen.getByRole("button", { name: "Skip the opening" })).toBeTruthy();
  expect(location.pathname + location.search).toBe("/");
  press("Skip the opening");
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(PRACTICE_NAME);
  expect(screen.getByRole("heading", { name: "Thank you" })).toBeTruthy();
});

test("Food on the bar: with No food the form has no dish step, and the thanks says who is coming, with marks", async () => {
  render(startPractice());
  const food = screen.getByLabelText("Food") as HTMLSelectElement;
  expect([...food.options].map((one) => one.textContent)).toEqual(["Dinner", "Lunch", "Brunch", "Snacks", "No food"]);
  fireEvent.change(food, { target: { value: "none" } });
  pick("Yes");
  type("Last name", "Rowan");
  press("Next");
  type("How many people, including you?", "3");
  press("Next");
  type("Who's coming?", "Ash, Bo, and Cy");
  press("Next");
  // Straight to the host's own question: no dish, and no note for the cook.
  expect(screen.queryByText("What is your family bringing?")).toBeNull();
  expect(screen.queryByText("Allergies, or anything the cook should know?")).toBeNull();
  press("Reply");
  await thanks();
  expect(screen.getByRole("heading", { name: "Who's coming so far" })).toBeTruthy();
  expect(screen.queryByText("Roast turkey")).toBeNull();
  expect(screen.getByRole("button", { name: "The Rowan family. Show who is coming." })).toBeTruthy();
  // Brunch: the dishes the made-up households bring are back, under its title.
  fireEvent.change(screen.getByLabelText("Food"), { target: { value: "brunch" } });
  expect(await screen.findByRole("heading", { name: "The brunch table so far" })).toBeTruthy();
  expect(screen.getAllByText("Roast turkey").length).toBeGreaterThan(0);
  expect(requests).toEqual([]);
});

test("narrow, the bar is the look and More; More holds the rest in order, and Escape closes it", async () => {
  sized(390);
  render(startPractice());
  expect(line()).toEqual(["Look: Thanksgiving", "More"]);
  expect(moreButton().getAttribute("aria-expanded")).toBe("false");
  const held = openMore();
  expect(said(held)).toEqual([
    "Practice · nothing is saved",
    "[The invitation]",
    "Food",
    "Who's invited",
    HELP,
    "[The visit]",
    "See the email",
    "Start over",
    "Reopen",
    "[The guest's settings]",
    "[Light or dark]",
    "Less motion",
    "Sound",
  ]);
  // A switch keeps More open.
  fireEvent.click(within(held).getByRole("switch", { name: "Sound" }));
  expect(soundOn()).toBe(false);
  expect(moreButton().getAttribute("aria-expanded")).toBe("true");
  fireEvent.keyDown(within(held).getByRole("switch", { name: "Sound" }), { key: "Escape" });
  expect(moreButton().getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement === moreButton()).toBe(true);
  // See the email closes More, and opens the email.
  fireEvent.click(within(openMore()).getByRole("button", { name: "See the email" }));
  expect(moreButton().getAttribute("aria-expanded")).toBe("false");
  expect(screen.getByRole("heading", { name: "The reply email, in Thanksgiving" })).toBeTruthy();
  press("Close");
  // Start over from More closes it too.
  fireEvent.click(within(openMore()).getByRole("button", { name: "Start over" }));
  expect(moreButton().getAttribute("aria-expanded")).toBe("false");
});

test("wide, Escape closes More and puts the focus back on More; a press outside closes it too", () => {
  render(startPractice());
  const held = openMore();
  expect(moreButton().textContent).toBe("More");
  fireEvent.keyDown(within(held).getByRole("radio", { name: "Light" }), { key: "Escape" });
  expect(moreButton().getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement === moreButton()).toBe(true);
  openMore();
  fireEvent.pointerDown(screen.getByRole("heading", { level: 1 }));
  expect(moreButton().getAttribute("aria-expanded")).toBe("false");
});

test("Escape on the More button itself closes More, and the focus stays on the button", () => {
  render(startPractice());
  openMore();
  moreButton().focus();
  fireEvent.keyDown(moreButton(), { key: "Escape" });
  expect(moreButton().getAttribute("aria-expanded")).toBe("false");
  expect(within(bar()).queryByRole("group", { name: "More" })).toBeNull();
  expect(document.activeElement === moreButton()).toBe(true);
});

test("on a computer, Food is a field in the bar's line: its name in sight over its value", () => {
  render(startPractice());
  const food = within(bar()).getByRole("combobox", { name: "Food" }) as HTMLSelectElement;
  expect(food.value).toBe("dinner");
  expect(within(bar()).getByText("Food").tagName).toBe("LABEL");
  expect(moreGroup().contains(food)).toBe(false);
});

test("narrow, Food is in More, first after the note, and a pick from it sets the card: No food asks for no dish", async () => {
  sized(390);
  render(startPractice());
  // Not on the line: only inside More.
  expect(within(bar()).queryByRole("combobox", { name: "Food" })).toBeNull();
  const held = openMore();
  const food = within(held).getByRole("combobox", { name: "Food" });
  expect(held.querySelector("select, button, input") === food).toBe(true);
  fireEvent.change(food, { target: { value: "none" } });
  // More closes, so that the card shows the change, and the focus is back on More.
  expect(moreButton().getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement === moreButton()).toBe(true);
  pick("Yes");
  type("Last name", "Rowan");
  press("Next");
  type("How many people, including you?", "2");
  press("Next");
  type("Who's coming?", "Ash and Bo");
  press("Next");
  expect(screen.queryByText("What is your family bringing?")).toBeNull();
  press("Reply");
  await thanks();
  expect(screen.getByRole("heading", { name: "Who's coming so far" })).toBeTruthy();
  // The food in More still says No food after the reply.
  expect((within(openMore()).getByRole("combobox", { name: "Food" }) as HTMLSelectElement).value).toBe("none");
  expect(requests).toEqual([]);
});

// The words of the card that say when, and which corner the scene draws: the café table under the open umbrella by
// day, or under the lit string of lights in the evening.
const when = () => screen.getByText(/, at \d+ pm/).textContent;
const corner = () => {
  const drawn = document.querySelector("svg.pumpkin");
  return drawn?.querySelector(".dt-canopy") ? "day" : drawn?.querySelector(".dt-furled") ? "evening" : "other";
};
const time = () => screen.queryByRole("combobox", { name: "Time" }) as HTMLSelectElement | null;
const shownTime = () => {
  const field = time();
  return field ? field.options[field.selectedIndex].textContent : null;
};

test("Time is a field only for a look that draws its corner by the time of day: Evening, 9 pm with the evening corner, or Day, 1 pm with the day corner", async () => {
  render(startPractice());
  expect(time()).toBeNull();
  expect(when()).toMatch(/at 6 pm\b/);
  pickLook("Date");
  await waitFor(() => expect(corner()).toBe("evening"));
  expect([...(time() as HTMLSelectElement).options].map((one) => one.textContent)).toEqual(["Day, 1 pm", "Evening, 9 pm"]);
  expect(shownTime()).toBe("Evening, 9 pm");
  expect(when()).toMatch(/at 9 pm\b/);
  fireEvent.change(time() as HTMLSelectElement, { target: { value: "day" } });
  expect(shownTime()).toBe("Day, 1 pm");
  expect(when()).toMatch(/at 1 pm\b/);
  expect(corner()).toBe("day");
  fireEvent.change(time() as HTMLSelectElement, { target: { value: "evening" } });
  expect(when()).toMatch(/at 9 pm\b/);
  expect(corner()).toBe("evening");
  pickLook("Thanksgiving");
  expect(time()).toBeNull();
  expect(when()).toMatch(/at 6 pm\b/);
  expect(requests).toEqual([]);
});

test("a change of Time starts the visit again at the card, as Food does; a change of look does not", async () => {
  render(startPractice());
  pickLook("Date");
  pick("No");
  type("Last name", "Hazel");
  // A new look keeps the visit: what the household typed is still there.
  pickLook("Wedding");
  pickLook("Date");
  expect(box("Last name").value).toBe("Hazel");
  fireEvent.change(time() as HTMLSelectElement, { target: { value: "day" } });
  expect(screen.queryByLabelText("Last name")).toBeNull();
  expect(screen.getByText("Can you make it?")).toBeTruthy();
});

test("narrow, Time is in More after Food, and a pick closes More with the focus back on it", async () => {
  sized(390);
  render(startPractice());
  pickLook("Date");
  expect(within(bar()).queryByRole("combobox", { name: "Time" })).toBeNull();
  const held = openMore();
  expect(said(held).slice(0, 4)).toEqual(["Practice · nothing is saved", "[The invitation]", "Food", "Time"]);
  fireEvent.change(within(held).getByRole("combobox", { name: "Time" }), { target: { value: "day" } });
  expect(moreButton().getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement === moreButton()).toBe(true);
  expect(when()).toMatch(/at 1 pm\b/);
  await waitFor(() => expect(corner()).toBe("day"));
});

test("wide, Time sits in the bar's line after Food", () => {
  render(startPractice());
  pickLook("Date");
  expect(line()).toEqual(["Look: Date", "Food", "Time", "See the email", "Start over", "More"]);
});

test("a window that grows to 1,200 pixels, or narrows under it, changes the bar at once", () => {
  sized(1199);
  render(startPractice());
  expect(line()).toEqual(["Look: Thanksgiving", "More"]);
  act(() => sized(1200));
  expect(line()).toEqual(["Look: Thanksgiving", "Food", "See the email", "Start over", "More"]);
  act(() => sized(1199));
  expect(line()).toEqual(["Look: Thanksgiving", "More"]);
});

test("the bar's width rule follows the text size: with text at 200%, a 1,440 pixel window has the narrow bar", () => {
  document.documentElement.style.fontSize = "200%";
  try {
    render(startPractice());
    expect(line()).toEqual(["Look: Thanksgiving", "More"]);
  } finally {
    document.documentElement.style.fontSize = "";
  }
});

const whoIsInvited = () => within(openMore()).getByRole("combobox", { name: "Who's invited" }) as HTMLSelectElement;
// A pick from Who's invited, as the admin makes it: from More, which then closes.
const invitedAre = (name: string) => {
  const list = whoIsInvited();
  const option = [...list.options].find((one) => one.textContent === name);
  fireEvent.change(list, { target: { value: option?.value } });
};
// The places at the table, by the name a screen reader gives each.
const places = () => [...document.querySelectorAll(".table-top button")].map((place) => place.getAttribute("aria-label"));

test("Who's invited is in More at every width, with the Event panel's three choices and help, and starts at Families", () => {
  for (const width of [1440, 1200, 390, 320]) {
    sized(width);
    render(startPractice());
    expect(line()).not.toContain("Who's invited");
    const list = whoIsInvited();
    expect([...list.options].map((one) => one.textContent)).toEqual(["Families", "Friends", "Just one person"]);
    expect(list.options[list.selectedIndex].textContent).toBe("Families");
    expect(document.getElementById(list.getAttribute("aria-describedby") ?? "")?.textContent).toBe(HELP);
    cleanup();
  }
});

test("a pick from Who's invited closes More, with the focus back on More, and the card shows the new words at once", async () => {
  render(startPractice());
  await aYes();
  expect(
    screen.getByText("Each plate is a dish, with the family bringing it. Yours glow blue. Tap a dish to see who is coming."),
  ).toBeTruthy();
  invitedAre("Friends");
  expect(moreButton().getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement === moreButton()).toBe(true);
  // The reply stays, as for a new food: the card is its thanks, in the friends' words.
  expect(
    await screen.findByText("Each plate is a dish, with the guest bringing it. Yours glow blue. Tap a dish to see who is coming."),
  ).toBeTruthy();
  expect(whoIsInvited().value).toBe("friends");
  expect(requests).toEqual([]);
});

test("in the friends' get-together, Just one person has the walker say Saved you a seat!, and Friends brings Room for one more! back", async () => {
  render(startPractice());
  pickLook("Friends' get‑together");
  const says = () => document.querySelector(".strutter .speech")?.textContent;
  await waitFor(() => expect(says()).toBe("Room for one more!"));
  invitedAre("Just one person");
  expect(says()).toBe("Saved you a seat!");
  invitedAre("Friends");
  expect(says()).toBe("Room for one more!");
});

test("Just one person with No food: the form asks the name alone, a Yes sets the table for two, and a return visit says It's a date!", async () => {
  render(startPractice());
  fireEvent.change(screen.getByLabelText("Food"), { target: { value: "none" } });
  invitedAre("Just one person");
  pick("Yes");
  type("Your name", "Rowan");
  press("Next");
  expect(screen.queryByLabelText("How many people, including you?")).toBeNull();
  expect(screen.queryByLabelText("Who's coming?")).toBeNull();
  press("Reply");
  await thanks();
  expect(screen.getByRole("heading", { name: "Just the two of us" })).toBeTruthy();
  expect(screen.getByText("Yours glows blue. Tap a place to see who it is.")).toBeTruthy();
  expect(places()).toEqual(["Linden. Show who it is.", "Rowan. Show who it is."]);
  expect(document.querySelector(".table-top.for-two")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Linden. Show who it is." }));
  expect(screen.getByText("Linden: your host")).toBeTruthy();
  openMore();
  press("Reopen");
  expect(await screen.findByText("It's a date! Looking forward to Practice Party.")).toBeTruthy();
  expect(requests).toEqual([]);
});

test("Just one person: a No reads Maybe another time, on the thanks and in the Welcome back", async () => {
  render(startPractice());
  invitedAre("Just one person");
  pick("No");
  type("Your name", "Hazel");
  press("Reply");
  await thanks();
  expect(screen.getByText("We received your reply. Maybe another time.")).toBeTruthy();
  askForLessMotion(false);
  openMore();
  press("Reopen");
  await waitFor(() => expect(greeting()).toContain("Welcome back"));
  expect(greeting()).toContain("Maybe another time.");
  expect(greeting()).not.toContain("We'll miss you this year.");
});

test("Friends with a dish: the guest's own name, how many, who, and what you bring; the table in the guests' words; then Families again", async () => {
  render(startPractice());
  invitedAre("Friends");
  pick("Yes");
  type("Your name", "Rowan");
  press("Next");
  type("How many people, including you?", "2");
  press("Next");
  type("Who's coming?", "Rowan and Sky");
  press("Next");
  expect(screen.getByText("What are you bringing?")).toBeTruthy();
  pick(/Mashed potatoes/);
  press("Skip");
  press("Reply");
  await thanks();
  expect(
    screen.getByText("Each plate is a dish, with the guest bringing it. Yours glow blue. Tap a dish to see who is coming."),
  ).toBeTruthy();
  expect(places()).toContain("Mashed potatoes, Rowan. Show who is coming.");
  expect(places()).toContain("Roast turkey, Linden. Show who is coming.");
  invitedAre("Families");
  expect(
    await screen.findByText("Each plate is a dish, with the family bringing it. Yours glow blue. Tap a dish to see who is coming."),
  ).toBeTruthy();
  press("Start over");
  pick("Yes");
  expect(screen.getByLabelText("Last name")).toBeTruthy();
  expect(screen.queryByLabelText("Your name")).toBeNull();
  expect(requests).toEqual([]);
});

test("a Families practice with No food seats the host too, with the look's mark", async () => {
  render(startPractice());
  fireEvent.change(screen.getByLabelText("Food"), { target: { value: "none" } });
  pick("No");
  type("Last name", "Hazel");
  press("Reply");
  await thanks();
  press("Start over");
  pick("Yes");
  type("Last name", "Rowan");
  press("Next");
  type("How many people, including you?", "2");
  press("Next");
  type("Who's coming?", "Ash and Bo");
  press("Next");
  press("Reply");
  await thanks();
  expect(places()[0]).toBe("The Linden family. Show who is coming.");
  fireEvent.click(screen.getByRole("button", { name: "The Linden family. Show who is coming." }));
  expect(screen.getByText("Linden: your hosts")).toBeTruthy();
});
