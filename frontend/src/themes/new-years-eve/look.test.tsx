import { expect, test } from "bun:test";
import newYearsEve from "./index";

const [look] = newYearsEve.themes;

test("a host can pick New Year's Eve: it has its key, its name, and its tab", () => {
  expect([look.key, look.name, look.tab]).toEqual(["new-years-eve", "New Year's Eve", "🥂"]);
});

test("the penguin flies over the clock on its cork, so a pass leaves the clock in its corner", () => {
  expect(look.crosser.flies).toBe(true);
  expect(look.corner.pass).toBe("flown-over");
});
