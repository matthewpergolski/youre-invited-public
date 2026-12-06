import { beforeEach, expect, mock, test } from "bun:test";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { THEMES } from "../themes";
import { LOOK_GROUPS } from "../themes/theme";
import { LookPicker } from "./LookPicker";

// The window's width, as a browser's: under 720 pixels, every look fills the screen.
const sized = (width: number) =>
  (window as unknown as { happyDOM: { setViewport: (size: { width: number; height: number }) => void } }).happyDOM.setViewport({
    width,
    height: 800,
  });
beforeEach(() => sized(1280));

// The nine looks a host picks most, in the order the specs give: the eight of 2026-11-12-look-picker.md, then the
// friends' get-together (2026-11-23-date-and-get-together-looks.md).
const COMMON = [
  "Thanksgiving",
  "Christmas: Santa's sleigh",
  "Christmas: the angel",
  "New Year's Eve",
  "Easter: spring bunnies",
  "Independence Day",
  "Halloween",
  "Birthday",
  "Friends' get\u2011together",
];

// A place that holds the look, as the Practice bar and the Event panel do, and hears each pick.
function Held({ first = "thanksgiving", onPick = () => {} }: { first?: string; onPick?: (key: string) => void }) {
  const [look, setLook] = useState(first);
  return (
    <LookPicker
      value={look}
      label="Look"
      onChange={(key) => {
        onPick(key);
        setLook(key);
      }}
    />
  );
}

const button = (name: string) => screen.getByRole("button", { name: `Look: ${name}` });
// What a row or a card says: its name. Its chip and its marks are pictures, hidden from a screen reader.
const words = (element: Element | null) => element?.querySelector(".look-row-name, .look-card-name")?.textContent;
const rows = () => [...screen.getByRole("menu").querySelectorAll(`[role="menuitemradio"], [role="menuitem"]`)].map(words);
const focused = () => words(document.activeElement);
const key = (name: string) => fireEvent.keyDown(document.activeElement as Element, { key: name });
const everyLook = () => screen.getByRole("dialog", { name: "Choose a look" });
const openEveryLook = (name = "Thanksgiving") => {
  fireEvent.click(button(name));
  fireEvent.click(screen.getByRole("menuitem", { name: `All looks (${THEMES.length})` }));
  return everyLook();
};

test("the button names the look, and opens a short list of the nine common looks, then every look", () => {
  render(<Held />);
  const look = button("Thanksgiving");
  expect(look.getAttribute("aria-haspopup")).toBe("menu");
  expect(look.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(look);
  expect(look.getAttribute("aria-expanded")).toBe("true");
  expect(rows()).toEqual([...COMMON, `All looks (${THEMES.length})`]);
  // Each is a real look, by its name.
  for (const name of COMMON) expect(THEMES.map((one) => one.name)).toContain(name);
  expect(screen.getByRole("menuitemradio", { name: "Thanksgiving" }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getByRole("menuitemradio", { name: "Halloween" }).getAttribute("aria-checked")).toBe("false");
});

test("a look that is not a common one sits first in the short list, checked", () => {
  render(<Held first="wedding" />);
  fireEvent.click(button("Wedding"));
  expect(rows()).toEqual(["Wedding", ...COMMON, `All looks (${THEMES.length})`]);
  expect(screen.getByRole("menuitemradio", { name: "Wedding" }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getAllByRole("menuitemradio", { checked: true })).toHaveLength(1);
});

test("the short list moves with Up, Down, Home, and End; Enter picks; Escape closes and the focus goes back", async () => {
  const picked = mock((_key: string) => {});
  render(<Held first="halloween" onPick={picked} />);
  fireEvent.click(button("Halloween"));
  // It opens on the look that shows.
  expect(focused()).toBe("Halloween");
  key("ArrowDown");
  expect(focused()).toBe("Birthday");
  key("ArrowDown");
  expect(focused()).toBe(COMMON[8]);
  key("ArrowDown");
  expect(focused()).toBe(`All looks (${THEMES.length})`);
  key("ArrowDown");
  expect(focused()).toBe("Thanksgiving");
  key("ArrowUp");
  expect(focused()).toBe(`All looks (${THEMES.length})`);
  key("Home");
  expect(focused()).toBe("Thanksgiving");
  key("End");
  expect(focused()).toBe(`All looks (${THEMES.length})`);
  key("Escape");
  expect(screen.queryByRole("menu")).toBeNull();
  await waitFor(() => expect(document.activeElement === button("Halloween")).toBe(true));
  expect(picked).not.toHaveBeenCalled();

  // Down on the button opens it too; a row is a button, so Enter presses it.
  key("ArrowDown");
  key("Home");
  key("ArrowDown");
  fireEvent.click(document.activeElement as Element);
  expect(picked.mock.calls).toEqual([["christmas-santa"]]);
  expect(screen.queryByRole("menu")).toBeNull();
  await waitFor(() => expect(document.activeElement === button("Christmas: Santa's sleigh")).toBe(true));
});

test("a press outside the short list closes it, and picks nothing", () => {
  const picked = mock((_key: string) => {});
  render(
    <>
      <p>Elsewhere</p>
      <Held onPick={picked} />
    </>,
  );
  fireEvent.click(button("Thanksgiving"));
  fireEvent.pointerDown(screen.getByText("Elsewhere"));
  expect(screen.queryByRole("menu")).toBeNull();
  expect(picked).not.toHaveBeenCalled();
});

test("every look is a card in its group, the look that shows is marked, and a card picks its look", async () => {
  const picked = mock((_key: string) => {});
  render(<Held first="christmas-santa" onPick={picked} />);
  const dialog = openEveryLook("Christmas: Santa's sleigh");
  const groups = within(dialog)
    .getAllByRole("heading", { level: 3 })
    .map((heading) => heading.textContent);
  // Counted from the list: a new look edits no test here.
  expect(groups).toEqual(
    Object.entries(LOOK_GROUPS).map(([group, heading]) => `${heading} ${THEMES.filter((look) => look.group === group).length}`),
  );
  expect(dialog.querySelectorAll(".look-card")).toHaveLength(THEMES.length);
  const now = within(dialog).getByRole("button", { current: true });
  expect(now.textContent).toContain("Christmas: Santa's sleigh");
  expect(now.textContent).toContain("Showing");
  // A card's name is the look's alone: its drawing and its marks are hidden from a screen reader.
  expect(within(dialog).getByRole("button", { name: "Christmas: Santa's sleigh" })).toBe(now);
  const football = within(within(dialog).getByRole("region", { name: "Game day 3" })).getByRole("button", { name: "Game day: football" });
  // The search box has the focus on a computer.
  expect(document.activeElement === within(dialog).getByRole("searchbox", { name: "Find a look" })).toBe(true);
  fireEvent.click(football);
  expect(picked.mock.calls).toEqual([["game-day-football"]]);
  expect(screen.queryByRole("dialog")).toBeNull();
  await waitFor(() => expect(document.activeElement === button("Game day: football")).toBe(true));
});

test("the search narrows the cards, says how many match, and says so when none does", () => {
  render(<Held />);
  const dialog = openEveryLook();
  const search = within(dialog).getByRole("searchbox", { name: "Find a look" });
  const cards = () =>
    within(dialog)
      .queryAllByRole("button", { name: /./ })
      .filter((card) => card.classList.contains("look-card"));
  const status = () => within(dialog).getByRole("status").textContent;
  expect(status()).toBe(`${THEMES.length} looks`);
  // Without capitals or marks: "st patrick" finds "St. Patrick's Day".
  fireEvent.change(search, { target: { value: "st patrick" } });
  expect(cards().map(words)).toEqual(["St. Patrick's Day"]);
  expect(status()).toBe("1 look match");
  fireEvent.change(search, { target: { value: "Christmas" } });
  expect(cards().map(words)).toEqual(["Christmas: Santa's sleigh", "Christmas: the angel"]);
  expect(status()).toBe("2 looks match");
  expect(
    within(dialog)
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent),
  ).toEqual(["Holidays 2"]);
  // A hyphen is a space: "get together", "get-together", "together", and "friends" each find "Friends' get-together".
  for (const typed of ["get together", "get-together", "together", "friends", "Friends' get"]) {
    fireEvent.change(search, { target: { value: typed } });
    expect(cards().map(words), typed).toEqual([COMMON[8]]);
  }
  fireEvent.change(search, { target: { value: "pirates" } });
  expect(cards()).toEqual([]);
  expect(status()).toBe("No look matches");
  expect(within(dialog).getByText(`No look has that name. Clear the search to see all ${THEMES.length}.`)).toBeTruthy();
});

test("the arrow keys go through the cards, Tab reaches only one, and Close puts the focus back on the button", async () => {
  render(<Held first="halloween" />);
  const dialog = openEveryLook("Halloween");
  const cards = [...dialog.querySelectorAll<HTMLElement>(".look-card")];
  const reachable = cards.filter((card) => card.tabIndex === 0);
  expect(reachable).toHaveLength(1);
  const [reached] = reachable;
  expect(reached.getAttribute("aria-current")).toBe("true");
  reached.focus();
  key("ArrowRight");
  const next = cards[cards.indexOf(reached) + 1];
  expect(document.activeElement === next).toBe(true);
  expect(next.tabIndex).toBe(0);
  expect(reached.tabIndex).toBe(-1);
  key("ArrowLeft");
  expect(document.activeElement === reached).toBe(true);
  key("End");
  expect(document.activeElement === cards.at(-1)).toBe(true);
  key("Home");
  expect(document.activeElement === cards[0]).toBe(true);
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(document.activeElement === button("Halloween")).toBe(true));
});

test("each card shows its look's emoji until the mascots come, then its mascot, on the look's ground", async () => {
  render(<Held />);
  const dialog = openEveryLook();
  const card = within(dialog).getByRole("button", { name: "Halloween" });
  const art = card.querySelector(".look-card-art") as HTMLElement;
  expect(art.getAttribute("aria-hidden")).toBe("true");
  expect(art.textContent).toContain("🎃");
  await waitFor(() => expect(art.querySelector("svg path, svg g, svg circle, svg ellipse")).toBeTruthy());
  expect(art.style.background).toContain("radial-gradient");
  expect(art.textContent).not.toContain("🎃");
});

test("on a phone, every look opens with the focus on the look that shows, not on the search", () => {
  sized(390);
  render(<Held first="wedding" />);
  const dialog = openEveryLook("Wedding");
  expect(document.activeElement === within(dialog).getByRole("button", { name: "Wedding" })).toBe(true);
});

test("Tab goes round inside every look: past the last card it reaches to the search, and Shift+Tab back", () => {
  render(<Held first="wedding" />);
  const dialog = openEveryLook("Wedding");
  const search = within(dialog).getByRole("searchbox", { name: "Find a look" });
  const wedding = within(dialog).getByRole("button", { name: "Wedding" });
  wedding.focus();
  fireEvent.keyDown(wedding, { key: "Tab" });
  expect(document.activeElement === search).toBe(true);
  fireEvent.keyDown(search, { key: "Tab", shiftKey: true });
  expect(document.activeElement === wedding).toBe(true);
});

test("Escape closes every look at once, also from a search with words in it, and the focus goes back", async () => {
  render(<Held />);
  const dialog = openEveryLook();
  const search = within(dialog).getByRole("searchbox", { name: "Find a look" });
  fireEvent.change(search, { target: { value: "wed" } });
  fireEvent.keyDown(search, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(document.activeElement === button("Thanksgiving")).toBe(true));
});
