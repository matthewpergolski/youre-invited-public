import { expect, test } from "bun:test";
import type { ReplyToSend, Seat } from "./api/client";
import type { Gathering } from "./gathering";
import type { Meal } from "./meal";
import { aPractice } from "./practice";

// A practice with this food and this gathering, as the bar sets them.
function practiceOf(meal: Meal, gathering: Gathering) {
  const practice = aPractice(new Date(2026, 10, 1));
  practice.serve(meal);
  practice.gather(gathering);
  return practice;
}

const keys = (practice: ReturnType<typeof aPractice>) => practice.invite().questions.map((question) => question.key);
// A seat as the table draws it: whose, whether it is the host's or the household's own, its mark's number, its dishes.
const drawn = (seat: Seat) => [
  seat.household,
  seat.host ? "host" : seat.yours ? "yours" : "guest",
  seat.number,
  seat.dishes.map((dish) => dish.key),
];

async function send(practice: ReturnType<typeof aPractice>, reply: ReplyToSend) {
  const answered = await practice.answer("/api/reply", reply);
  return answered.body as { reply: { headcount: number; names: string | null }; table: Seat[] };
}
const aYes: ReplyToSend = {
  stamp: "practice",
  coming: true,
  household: "Rowan",
  headcount: 3,
  names: "Ash, Bo, and Cy",
  dishes: ["salad"],
  answers: {},
};

test("the practice invitation carries the gathering the bar picked", () => {
  expect(aPractice().invite().event.gathering).toBe("families");
  for (const gathering of ["families", "friends", "one"] as const)
    expect(practiceOf("dinner", gathering).invite().event.gathering).toBe(gathering);
});

test("the questions follow the server's rule: no food holds back the food questions, one person holds back how many and who", () => {
  const all = ["coming", "household", "headcount", "names", "dishes", "food_note", "q-dessert"];
  expect(keys(practiceOf("dinner", "families"))).toEqual(all);
  expect(keys(practiceOf("dinner", "friends"))).toEqual(all);
  expect(keys(practiceOf("dinner", "one"))).toEqual(["coming", "household", "dishes", "food_note", "q-dessert"]);
  expect(keys(practiceOf("none", "families"))).toEqual(["coming", "household", "headcount", "names", "q-dessert"]);
  expect(keys(practiceOf("none", "one"))).toEqual(["coming", "household", "q-dessert"]);
});

test("the host has a place at every table: with food, the host's dishes; with none, the mark 0, and households from 1", () => {
  expect(practiceOf("dinner", "families").invite().table.map(drawn)).toEqual([
    ["Linden", "host", null, ["turkey", "gravy"]],
    ["Birch", "guest", 0, ["salad"]],
    ["Featherstonehaugh-Montgomery-Abernathy", "guest", 1, ["sweet potatoes", "drinks"]],
  ]);
  expect(practiceOf("none", "families").invite().table.map(drawn)).toEqual([
    ["Linden", "host", 0, []],
    ["Birch", "guest", 1, []],
    ["Featherstonehaugh-Montgomery-Abernathy", "guest", 2, []],
  ]);
});

test("a household's Yes takes the next place after the made-up households, with its own mark", async () => {
  const { table } = await send(practiceOf("none", "friends"), aYes);
  expect(table.map(drawn)).toEqual([
    ["Linden", "host", 0, []],
    ["Birch", "guest", 1, []],
    ["Featherstonehaugh-Montgomery-Abernathy", "guest", 2, []],
    ["Rowan", "yours", 3, []],
  ]);
});

test("for one person, the table is the host's alone before a reply, and the host and the guest after a Yes", async () => {
  const practice = practiceOf("none", "one");
  expect(practice.invite().table.map(drawn)).toEqual([["Linden", "host", 0, []]]);
  const { table } = await send(practice, aYes);
  expect(table.map(drawn)).toEqual([
    ["Linden", "host", 0, []],
    ["Rowan", "yours", 1, []],
  ]);
  expect(practice.invite().table).toEqual(table);
});

test("for one person with food, the guest's dish is on the table for two beside the host's dishes", async () => {
  const { table } = await send(practiceOf("dinner", "one"), aYes);
  expect(table.map(drawn)).toEqual([
    ["Linden", "host", null, ["turkey", "gravy"]],
    ["Rowan", "yours", 0, ["salad"]],
  ]);
});

test("for one person, a Yes is kept as one person with no names, as the server keeps it; a No as no one", async () => {
  const practice = practiceOf("none", "one");
  expect((await send(practice, aYes)).reply).toMatchObject({ headcount: 1, names: null });
  expect((await send(practice, { stamp: "practice", coming: false, household: "Rowan" })).reply).toMatchObject({
    headcount: 0,
    names: null,
  });
  expect((await send(practiceOf("none", "friends"), aYes)).reply).toMatchObject({ headcount: 3, names: "Ash, Bo, and Cy" });
});

test("a change of gathering after a reply keeps the reply, and the table follows the new gathering", async () => {
  const practice = practiceOf("none", "friends");
  await send(practice, aYes);
  practice.gather("one");
  expect(practice.invite().reply?.household).toBe("Rowan");
  expect(practice.invite().table.map(drawn)).toEqual([
    ["Linden", "host", 0, []],
    ["Rowan", "yours", 1, []],
  ]);
  practice.gather("families");
  expect(practice.invite().table.map((seat) => seat.household)).toEqual([
    "Linden",
    "Birch",
    "Featherstonehaugh-Montgomery-Abernathy",
    "Rowan",
  ]);
});

test("a reply's answer holds the made-up event and its calendar as the page has them, with the bar's food and gathering", async () => {
  const practice = practiceOf("none", "friends");
  const answered = (await practice.answer("/api/reply", aYes)).body as Record<string, unknown>;
  expect(answered.event).toEqual(practice.invite().event);
  expect(answered.calendar).toEqual(practice.invite().calendar);
  expect(answered.event).toMatchObject({ meal: "none", gathering: "friends" });
});
