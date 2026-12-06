import { expect, test } from "bun:test";
import type { Question } from "./api/client";
import { aReply, builtIn, dishes } from "./made-up";
import { replyLines } from "./reply-lines";

// The questions the server asks for each case (backend `questions.held`): one person is asked no number and no names,
// and an event with no food asks nothing about food.
const without = (...keys: string[]): Question[] => builtIn.filter((question) => !keys.includes(question.key));
const forOne = without("headcount", "names");
const noFood = without("dishes", "food_note");

test("a family that is coming reads back who, how many, the names, the dishes and the note for the cook", () => {
  const reply = aReply({ household: "Rowan", headcount: 3, names: "Ada, Ben and Cy", dishes: ["salad", "rolls"], food_note: "no nuts" });
  expect(replyLines(reply, dishes, builtIn, "families")).toEqual([
    "The Rowan family · 3 coming",
    "Ada, Ben and Cy",
    "Bringing: Salad, Rolls and butter",
    "For the cook: no nuts",
  ]);
});

test("the dishes keep the reply's order, and Other shows its own words", () => {
  const reply = aReply({ dishes: ["rolls", "salad", "other"], other_detail: "cheese plate" });
  expect(replyLines(reply, dishes, builtIn, "families")[2]).toBe("Bringing: Rolls and butter, Salad, Other: cheese plate");
  expect(replyLines(aReply({ dishes: ["other"] }), dishes, builtIn, "families")[2]).toBe("Bringing: Other");
});

test("a friend is named by the name they gave", () => {
  const reply = aReply({ household: "Anna Lee", headcount: 2, names: "Anna and Tom", dishes: ["drinks"] });
  expect(replyLines(reply, dishes, builtIn, "friends")).toEqual(["Anna Lee · 2 coming", "Anna and Tom", "Bringing: Drinks"]);
});

test("for one person, the line is the name alone", () => {
  const reply = aReply({ household: "Anna", headcount: 1, names: "kept from before", dishes: ["salad"] });
  expect(replyLines(reply, dishes, forOne, "one")).toEqual(["Anna", "Bringing: Salad"]);
});

test("a household that is not coming reads back one line", () => {
  const not = aReply({ household: "Rowan", coming: false, headcount: 0, names: null, dishes: [] });
  expect(replyLines(not, dishes, builtIn, "families")).toEqual(["The Rowan family · Not coming"]);
  expect(replyLines({ ...not, household: "Anna" }, dishes, forOne, "one")).toEqual(["Anna · Not coming"]);
});

test("a question the form does not ask has no line, whatever the reply kept", () => {
  const reply = aReply({ names: "Karl and Ute", dishes: ["salad"], food_note: "no nuts" });
  expect(replyLines(reply, dishes, without("names"), "families")).toEqual([
    "The Birch family · 2 coming",
    "Bringing: Salad",
    "For the cook: no nuts",
  ]);
  expect(replyLines(reply, dishes, noFood, "families")).toEqual(["The Birch family · 2 coming", "Karl and Ute"]);
});

test("an answer left empty has no line, and no number means no count", () => {
  const reply = aReply({ headcount: 0, names: null, dishes: [], food_note: null });
  expect(replyLines(reply, dishes, builtIn, "families")).toEqual(["The Birch family"]);
});
