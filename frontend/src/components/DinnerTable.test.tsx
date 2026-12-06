import { expect, test } from "bun:test";
import { fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Seat } from "../api/client";
import { hostSeat, seat } from "../made-up";
import { loadTheme, marksOf, ThemeContext } from "../themes";
import { DinnerTable } from "./DinnerTable";

const table = [
  hostSeat,
  seat("Birch", "Karl and Ute", [["salad", "Salad"]]),
  seat(
    "Maple",
    "",
    [
      ["rolls", "Rolls and butter"],
      ["other", "Glazed ham"],
    ],
    true,
  ),
];
const plates = () => screen.getAllByRole("button");
const who = () => document.getElementById("table-who")?.textContent;

test("each dish is a plate: the host's first, then this household's own, then the others", () => {
  render(<DinnerTable gathering="families" table={table} meal="dinner" />);
  expect(plates().map((plate) => plate.textContent)).toEqual([
    "Roast chickenAlder",
    "GravyAlder",
    "Rolls and butterMaple",
    "Glazed hamMaple",
    "SaladBirch",
  ]);
  expect(plates().map((plate) => plate.className)).toEqual(["plate host", "plate host", "plate mine", "plate mine", "plate"]);
  expect(plates()[4].getAttribute("aria-label")).toBe("Salad, the Birch family. Show who is coming.");
  // The help line over the table ends with the tap hint. The line under the table says nothing until a tap.
  expect(document.querySelector(".table-head .help")?.textContent).toBe(
    "Each plate is a dish, with the family bringing it. Yours glow blue. Tap a dish to see who is coming.",
  );
  expect(who()).toBe("");
});

test("a tap on a plate says who is coming, and marks every plate of that household", () => {
  render(<DinnerTable gathering="families" table={table} meal="dinner" />);
  fireEvent.click(plates()[4]);
  expect(who()).toBe("Birch: Karl and Ute");
  fireEvent.click(plates()[0]);
  expect(who()).toBe("Alder: your hosts");
  expect(plates().map((plate) => plate.classList.contains("picked"))).toEqual([true, true, false, false, false]);
  fireEvent.click(plates()[2]);
  expect(who()).toBe("Maple: names to come");
});

test("just after a reply, this household's own plates drop into place, one after the other", () => {
  render(<DinnerTable gathering="families" table={table} meal="dinner" landing />);
  expect(plates().map((plate) => [plate.classList.contains("landing"), plate.style.animationDelay])).toEqual([
    [false, ""],
    [false, ""],
    [true, "0.3s"],
    [true, "0.6s"],
    [false, ""],
  ]);
});

test("for the host, the host's own plates are in the ring, once", () => {
  render(
    <DinnerTable gathering="families" table={[{ ...hostSeat, yours: true }, seat("Birch", "Karl", [["salad", "Salad"]])]} meal="dinner" />,
  );
  expect(plates().map((plate) => plate.className)).toEqual(["plate host mine", "plate host mine", "plate"]);
});

test("a table with no dish says so", () => {
  render(<DinnerTable gathering="families" table={[]} meal="dinner" />);
  expect(screen.queryAllByRole("button")).toEqual([]);
  expect(who()).toBe("No dishes yet.");
  // With no place to tap, the help line has no tap hint.
  expect(document.querySelector(".table-head .help")?.textContent).toBe(
    "Each plate is a dish, with the family bringing it. Yours glow blue.",
  );
});

test("the table's title follows the food", () => {
  const titles = (["dinner", "lunch", "brunch", "snacks", "none"] as const).map((meal) => {
    const { unmount } = render(<DinnerTable gathering="families" table={table} meal={meal} />);
    const title = screen.getByRole("heading").textContent;
    unmount();
    return title;
  });
  expect(titles).toEqual([
    "The dinner table so far",
    "The lunch table so far",
    "The brunch table so far",
    "The snack table so far",
    "Who's coming so far",
  ]);
  // The list is named by it.
  render(<DinnerTable gathering="families" table={table} meal="brunch" />);
  expect(screen.getByRole("list", { name: "The brunch table so far" })).toBeTruthy();
});

const wedding = await loadTheme("wedding");
const inWedding = (seats: Seat[], meal: "dinner" | "none" = "none", landing = false) =>
  render(
    <ThemeContext.Provider value={wedding}>
      <DinnerTable gathering="families" table={seats} meal={meal} landing={landing} />
    </ThemeContext.Provider>,
  );
const marked = (button: HTMLElement) => button.querySelector("svg")?.innerHTML ?? "";
const markArt = (nth: number) =>
  renderToStaticMarkup(<svg aria-hidden="true">{marksOf(wedding)[nth]}</svg>).replace(/^<svg[^>]*>|<\/svg>$/g, "");

test("a household with no dish has one place: the look's mark of its number, hidden from a screen reader, and its name", () => {
  inWedding([seat("Birch", "Karl and Ute", [], false, 0), seat("Cedar", "Ann", [], true, 1), seat("Dogwood", "Dee", [], false, 2)]);
  // Its own first, then the others.
  expect(plates().map((place) => place.textContent)).toEqual(["Cedar", "Birch", "Dogwood"]);
  expect(plates().map((place) => place.getAttribute("aria-label"))).toEqual([
    "The Cedar family. Show who is coming.",
    "The Birch family. Show who is coming.",
    "The Dogwood family. Show who is coming.",
  ]);
  expect(plates().map((place) => place.querySelector("svg")?.getAttribute("aria-hidden"))).toEqual(["true", "true", "true"]);
  // The mark of each number, from the look's marks, and no two side by side the same.
  expect(plates().map(marked)).toEqual([markArt(1), markArt(0), markArt(2)]);
  expect(new Set(plates().map(marked)).size).toBe(3);
  expect(screen.getByText("Each place is a family that is coming. Yours glows blue. Tap a family to see who is coming.")).toBeTruthy();
  expect(who()).toBe("");
  fireEvent.click(plates()[1]);
  expect(who()).toBe("Birch: Karl and Ute");
});

test("the marks go round the look's list again past its end", () => {
  const count = marksOf(wedding).length;
  inWedding([seat("Birch", "", [], false, 0), seat("Cedar", "", [], false, count)]);
  expect(marked(plates()[0])).toBe(marked(plates()[1]));
});

test("just after a reply with no food, this household's own mark drops into place", () => {
  inWedding([seat("Birch", "", [], false, 0), seat("Cedar", "", [], true, 1)], "none", true);
  expect(plates().map((place) => place.classList.contains("landing"))).toEqual([true, false]);
});

test("with food, a household that brings no dish has its mark beside the plates", () => {
  inWedding([hostSeat, seat("Birch", "", [["salad", "Salad"]], false, 0), seat("Cedar", "", [], false, 1)], "dinner");
  expect(plates().map((place) => place.textContent)).toEqual(["Roast chickenAlder", "GravyAlder", "SaladBirch", "Cedar"]);
  expect(plates()[3].className).toBe("plate mark");
});

test("a table with no one, with no food, says so", () => {
  inWedding([]);
  expect(who()).toBe("No one yet.");
});

const hostMark = { ...hostSeat, dishes: [], number: 0 };

test("the host with no dish has a place too: the look's mark of 0, first, with the host's words", () => {
  inWedding([hostMark, seat("Birch", "Karl and Ute", [], false, 1), seat("Cedar", "Ann", [], true, 2)]);
  expect(plates().map((place) => place.textContent)).toEqual(["Alder", "Cedar", "Birch"]);
  expect(plates()[0].className).toBe("plate mark host");
  expect(marked(plates()[0])).toBe(markArt(0));
  expect(plates()[0].getAttribute("aria-label")).toBe("The Alder family. Show who is coming.");
  fireEvent.click(plates()[0]);
  expect(who()).toBe("Alder: your hosts");
});

const at = (gathering: "friends" | "one", seats: Seat[], meal: "dinner" | "none" = "none") =>
  render(
    <ThemeContext.Provider value={wedding}>
      <DinnerTable table={seats} meal={meal} gathering={gathering} />
    </ThemeContext.Provider>,
  );
const help = () => document.querySelector(".table-head .help")?.textContent;
const title = () => screen.getByRole("heading").textContent;
const board = () => screen.getByRole("list").className;

test("friends: each place is a guest, named by the guest's own name", () => {
  at("friends", [hostMark, seat("Birch", "Karl", [], false, 1), seat("Cedar", "Ann", [], true, 2)]);
  expect([title(), help(), who(), board()]).toEqual([
    "Who's coming so far",
    "Each place is a guest who is coming. Yours glows blue. Tap a place to see who is coming.",
    "",
    "table-top",
  ]);
  expect(plates().map((place) => place.getAttribute("aria-label"))).toEqual([
    "Alder. Show who is coming.",
    "Cedar. Show who is coming.",
    "Birch. Show who is coming.",
  ]);
  fireEvent.click(plates()[2]);
  expect(who()).toBe("Birch: Karl");
  fireEvent.click(plates()[0]);
  expect(who()).toBe("Alder: your hosts");
});

test("friends with food: each plate is a dish, with the guest bringing it", () => {
  at("friends", [hostSeat, seat("Birch", "Karl", [["salad", "Salad"]], true, 0)], "dinner");
  expect([title(), help(), who()]).toEqual([
    "The dinner table so far",
    "Each plate is a dish, with the guest bringing it. Yours glow blue. Tap a dish to see who is coming.",
    "",
  ]);
  expect(plates()[2].getAttribute("aria-label")).toBe("Salad, Birch. Show who is coming.");
});

test("one person: just the two of us, at a small round table, the host's place first", () => {
  for (const meal of ["none", "dinner"] as const) {
    const { unmount } = at("one", [hostMark, seat("Rowan", "", [], true, 1)], meal);
    expect([title(), help(), who(), board()]).toEqual([
      "Just the two of us",
      "Yours glows blue. Tap a place to see who it is.",
      "",
      "table-top for-two",
    ]);
    expect(plates().map((place) => [place.textContent, place.getAttribute("aria-label")])).toEqual([
      ["Alder", "Alder. Show who it is."],
      ["Rowan", "Rowan. Show who it is."],
    ]);
    fireEvent.click(plates()[0]);
    expect(who()).toBe("Alder: your host");
    fireEvent.click(plates()[1]);
    expect(who()).toBe("Rowan: you");
    unmount();
  }
  // To the host, the other place is the guest.
  at("one", [{ ...hostMark, yours: true }, seat("Rowan", "", [], false, 1)]);
  fireEvent.click(plates()[1]);
  expect(who()).toBe("Rowan: your guest");
});

test("one person, and a second household replies anyway: the meal's title and the friends' words come back", () => {
  at("one", [hostMark, seat("Rowan", "", [], true, 1), seat("Birch", "", [], false, 2)]);
  expect([title(), help(), board()]).toEqual([
    "Who's coming so far",
    "Each place is a guest who is coming. Yours glows blue. Tap a place to see who is coming.",
    "table-top",
  ]);
  fireEvent.click(plates()[2]);
  expect(who()).toBe("Birch: names to come");
});
