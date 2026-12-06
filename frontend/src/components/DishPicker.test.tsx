import { expect, mock, test } from "bun:test";
import { fireEvent, render, screen } from "@testing-library/react";
import { WORDS } from "../gathering";
import { dishes, hostSeat, seat } from "../made-up";
import { DishPicker, whoHasWhat } from "./DishPicker";

const table = [
  hostSeat,
  seat("Birch", "Karl", [
    ["salad", "Salad"],
    ["dessert", "Another dessert"],
    ["other", "Glazed ham"],
  ]),
  seat("Cedar", "Ann", [
    ["dessert", "Another dessert"],
    ["other", "Other"],
  ]),
  seat(
    "Maple",
    "Tom",
    [
      ["rolls", "Rolls and butter"],
      ["dessert", "Another dessert"],
    ],
    true,
  ),
];

function picker(picked: string[] = [], onPick = mock((_picked: string[]) => {})) {
  render(
    <DishPicker
      words="What is your family bringing?"
      takenBy={WORDS.families.takenBy}
      dishes={dishes}
      table={table}
      picked={picked}
      onPick={onPick}
      otherDetail=""
      onOtherDetail={() => {}}
    />,
  );
  return onPick;
}
const under = (label: RegExp) => screen.getByLabelText(label).closest("label")?.querySelector(".taken-by")?.textContent;

test("a dish for one household is taken by the first that picked it, the host's own are the host's, and this household's own is not taken", () => {
  expect(whoHasWhat(dishes, table).taken).toEqual({ "roast chicken": "Alder", gravy: "Alder", salad: "Birch" });
  // The host's household is not at the table yet: its dishes are the host's all the same.
  expect(whoHasWhat(dishes, []).taken).toEqual({ "roast chicken": "the host", gravy: "the host" });
});

test("a dish several may bring, and Other, list who has one so far, with what each typed for Other", () => {
  expect(whoHasWhat(dishes, table).soFar).toEqual({ dessert: ["Birch", "Cedar", "you"], other: ["Glazed ham (Birch)", "Cedar"] });
});

test("the host's dishes are in the list where the host put them, crossed out with the host's name, and cannot be picked", () => {
  const onPick = picker();
  // The whole menu in the host's order, with no line of words above it.
  expect([...document.querySelectorAll("#dishes .dish-name")].map((name) => name.textContent)).toEqual([
    "Roast chicken",
    "Gravy",
    "Mashed potatoes",
    "Salad",
    "Rolls and butter",
    "Pumpkin pie",
    "Another dessert",
    "Drinks",
    "Other",
  ]);
  expect(document.getElementById("host-line")).toBeNull();
  expect(document.body.textContent).not.toContain("family has:");
  // A host's dish reads as a dish that a household has taken: its name, then who has it.
  for (const name of [/Roast chicken/, /Gravy/]) {
    const box = screen.getByLabelText(name) as HTMLInputElement;
    expect([box.disabled, box.checked, box.closest("label")?.className, under(name)]).toEqual([true, false, "taken", "Alder"]);
    fireEvent.click(box);
  }
  expect(onPick).not.toHaveBeenCalled();
});

test("a host's dish that was picked before it became the host's is not shown as picked", () => {
  // The page still holds an older pick: the host took the gravy as their own after this household chose it.
  // (That the form does not send it is the form's own test.)
  picker(["gravy", "rolls"]);
  expect((screen.getByLabelText(/Gravy/) as HTMLInputElement).checked).toBe(false);
  expect((screen.getByLabelText(/Rolls and butter/) as HTMLInputElement).checked).toBe(true);
});

test("a crossed-out dish says to a screen reader that it is taken, and by whom; an open dish has its plain name", () => {
  picker();
  expect(screen.getByRole("checkbox", { name: "Gravy, taken by the Alder family" })).toBeTruthy();
  expect(screen.getByRole("checkbox", { name: "Salad, taken by the Birch family" })).toBeTruthy();
  expect(screen.getByRole("checkbox", { name: /^Pumpkin pie/ }).getAttribute("aria-label")).toBeNull();
});

test("a taken dish is crossed out with the household's name, and cannot be picked", () => {
  const onPick = picker();
  const salad = screen.getByLabelText(/Salad/) as HTMLInputElement;
  expect([salad.disabled, salad.closest("label")?.className, under(/Salad/)]).toEqual([true, "taken", "Birch"]);
  fireEvent.click(salad);
  expect(onPick).not.toHaveBeenCalled();
});

test("under a dish that stays open, the one who is looking comes last, as you", () => {
  picker();
  expect(under(/Another dessert/)).toBe("so far: Birch, Cedar and you");
  expect(under(/Other/)).toBe("so far: Glazed ham (Birch), Cedar");
  expect(under(/Pumpkin pie/)).toBe("");
});

test("a tap picks a dish, and a second tap lets it go", () => {
  const onPick = picker(["rolls"]);
  fireEvent.click(screen.getByLabelText(/Pumpkin pie/));
  expect(onPick.mock.calls[0][0]).toEqual(["rolls", "pumpkin pie"]);
  fireEvent.click(screen.getByLabelText(/Rolls and butter/));
  expect(onPick.mock.calls[1][0]).toEqual([]);
});

test("the box for what Other is shows only when Other is picked", () => {
  picker(["other"]);
  expect(screen.getByLabelText("What are you bringing?")).toBeTruthy();
});

test("the last button fills what is left of its row, two across and three across", () => {
  picker();
  const grid = document.getElementById("dishes") as HTMLElement;
  // Nine buttons: eight before the last. Two across, the last takes two cells; three across, one.
  expect([grid.style.getPropertyValue("--last-span-2"), grid.style.getPropertyValue("--last-span-3")]).toEqual(["2", "1"]);
});

// The room around the grid is what styles.css measures, to put one dish to a row when two do not fit (large text on a
// phone). The grid itself cannot be measured: its columns are what the measure changes.
test("the grid of dishes is in a box of its own, the room that sets how many dishes fit a row", () => {
  picker();
  expect(document.getElementById("dishes")?.parentElement?.className).toBe("dish-room");
});

test("the help over the dishes says that a guest picks one and can add more", () => {
  picker();
  expect(document.querySelector(".help")?.textContent).toBe(
    "Pick a dish. You can add more. A crossed-out dish is taken. A name under a dish shows who has it.",
  );
});
