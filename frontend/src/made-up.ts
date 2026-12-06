// A made-up invitation, in the shape the API gives. The tests and the stories use it; the page never does.
import type { Calendar, Dish, Event, Host, HostQuestion, Household, Invite, Question, Reply, Seat } from "./api/client";

export const supper: Event = {
  name: "Harvest Supper",
  when_line: "Friday, October 3, 2031, at 6 pm Central",
  place_line: "At the Alder home in Maple Grove.",
  reply_line: "Kindly reply by September 20.",
  reply_by: "2031-09-20",
  starts_at: "2031-10-03T23:00:00Z",
  time_zone: "America/Chicago",
  picture: "",
  framing: { phone: { x: 0.5, y: 0.5, zoom: 1 }, computer: { x: 0.5, y: 0.5, zoom: 1 } },
  theme: "thanksgiving",
  meal: "dinner",
  gathering: "families",
  // The built-in town of the flight, with its large pictures.
  town: { says: "Decatur, Alabama", lat: 34.57, lon: -86.99, large: true },
  // 6 pm in Decatur on that day is after the lights come on, at 5:59 pm (the server's `sun.time_of_day`).
  time_of_day: "evening",
};

export const builtIn: Question[] = [
  { key: "coming", words: "Can you make it?", kind: "built_in", required: true, choices: [] },
  { key: "household", words: "Last name", kind: "built_in", required: true, choices: [] },
  { key: "headcount", words: "How many people, including you?", kind: "built_in", required: true, choices: [] },
  { key: "names", words: "Who's coming?", kind: "built_in", required: true, choices: [] },
  { key: "dishes", words: "What is your family bringing?", kind: "built_in", required: true, choices: [] },
  { key: "food_note", words: "Allergies, or anything the cook should know?", kind: "built_in", required: false, choices: [] },
];

// Two questions of the host's own: one yes or no, one short answer.
export const stayOver: Question = { key: "q-stay", words: "Will you stay over?", kind: "yes_no", required: false, choices: [] };
export const drink: Question = { key: "q-drink", words: "What do you drink", kind: "text", required: false, choices: [] };
// And one where a guest picks one of the host's choices.
export const meal: Question = { key: "q-meal", words: "Which meal?", kind: "choice", required: false, choices: ["Fish", "Beef", "Beans"] };

// A question as the host's Questions panel has it.
export function hosts(question: Question, change: Partial<HostQuestion> = {}): HostQuestion {
  return { ...question, asked: true, answered: 0, locked: null, note: null, ...change };
}

// The form's list: the whole menu in the host's order. The first two are the host's own.
export const dishes: Dish[] = [
  { key: "roast chicken", label: "Roast chicken", shared: false, host: true },
  { key: "gravy", label: "Gravy", shared: false, host: true },
  { key: "mashed potatoes", label: "Mashed potatoes", shared: false, host: false },
  { key: "salad", label: "Salad", shared: false, host: false },
  { key: "rolls", label: "Rolls and butter", shared: false, host: false },
  { key: "pumpkin pie", label: "Pumpkin pie", shared: false, host: false },
  { key: "dessert", label: "Another dessert", shared: true, host: false },
  { key: "drinks", label: "Drinks", shared: true, host: false },
  { key: "other", label: "Other", shared: true, host: false },
];

export const hostSeat: Seat = {
  household: "Alder",
  host: true,
  yours: false,
  number: null,
  names: null,
  dishes: [
    { key: "roast chicken", label: "Roast chicken", drawing: "covered dish" },
    { key: "gravy", label: "Gravy", drawing: "covered dish" },
  ],
};

export const calendar: Calendar = {
  file: "/api/calendar/1/calendar.ics",
  google: "https://calendar.google.com/calendar/render?action=TEMPLATE",
};

// `number`: the household's place among the replies, which picks its mark when it brings no dish.
export function seat(household: string, names: string, brings: [string, string][], yours = false, number = 0): Seat {
  // In this made-up menu a dish's picture has its key's name, and "Other" is the covered dish.
  return {
    household,
    host: false,
    yours,
    number,
    names,
    dishes: brings.map(([key, label]) => ({ key, label, drawing: key === "other" ? "covered dish" : key })),
  };
}

export function aReply(change: Partial<Reply> = {}): Reply {
  return {
    household: "Birch",
    coming: true,
    headcount: 2,
    names: "Karl and Ute",
    dishes: ["salad"],
    other_detail: null,
    food_note: null,
    answers: {},
    ...change,
  };
}

export function anInvite(change: Partial<Invite> = {}): Invite {
  return {
    hosting: change.host ? 1 : null,
    invitation: 1,
    event: supper,
    questions: builtIn,
    dishes,
    table: [hostSeat],
    calendar,
    stamp: "made-up-mark",
    reply: null,
    host: false,
    counting: null,
    opened: 1,
    ...change,
  };
}

// One household in the host's list.
export function aHousehold(household: string, change: Partial<Household> & { coming?: boolean } = {}): Household {
  const { coming, ...rest } = change;
  const reply =
    coming === undefined
      ? null
      : {
          ...aReply({ household, coming, ...(coming ? {} : { headcount: 0, names: null, dishes: [] }) }),
          brings: coming ? ["Salad"] : [],
          replied: "2026-10-12",
        };
  return { key: household.toLowerCase(), household, invited: true, reply, ...rest };
}

// The pictures the server names, and why two made-up dishes cannot be removed.
export const DRAWINGS = [
  "turkey",
  "cranberries",
  "sweet potatoes",
  "mashed potatoes",
  "green bean casserole",
  "corn",
  "salad",
  "rolls",
  "pumpkin pie",
  "dessert",
  "appetizer",
  "drinks",
  "covered dish",
];
const HELD = {
  salad: "The Birch family is bringing Salad. Change or delete their reply first.",
  drinks: "The Birch family is bringing Drinks. Change or delete their reply first.",
};

// What the host's panels show, for a made-up event with three households.
export function aHost(change: Partial<Host> = {}): Host {
  return {
    id: 1,
    event: {
      name: "Harvest Supper",
      day: "2031-10-03",
      time: "18:00",
      time_zone: "America/Chicago",
      zones: [
        { name: "America/New_York", says: "Eastern" },
        { name: "America/Chicago", says: "Central" },
        { name: "America/Denver", says: "Mountain" },
        { name: "America/Los_Angeles", says: "Pacific" },
      ],
      place_line: "At the Alder home in Maple Grove.",
      town: "0120104",
      town_says: "Decatur, Alabama",
      map: "ready",
      host_name: "Ann Alder",
      host_household: "Alder",
      reply_by: "2031-09-20",
      last_day: "2031-10-04",
      when_line: "Friday, October 3, 2031, at 6 pm Central",
      picture: "",
      framing: { phone: { x: 0.5, y: 0.5, zoom: 1 }, computer: { x: 0.5, y: 0.5, zoom: 1 } },
      theme: "thanksgiving",
      meal: "dinner",
      gathering: "families",
    },
    admin: true,
    invitations: 4,
    households: [aHousehold("Cedar"), aHousehold("Birch", { coming: true }), aHousehold("Rowan", { coming: false, invited: false })],
    own: { household: "Alder", headcount: null, twice: null },
    email: { ready: true, on: false, to: "h•••@example.com" },
    reply_to: { ready: true, state: "none", to: "", expired: false },
    totals: { replied: 2, coming: 1, not_coming: 1, people: 2, guests: 2, no_number: 0 },
    // Months before the party, as the tests' server clock is.
    standing: { stage: "replying", missing: [], reply_by_in: 97, starts_in: 110 },
    listed: 2,
    waiting: ["Cedar"],
    open_dishes: ["Rolls and butter"],
    counts: [],
    questions: [
      ...builtIn.map((question) => hosts(question)),
      hosts(stayOver, { answered: 2, locked: "2 families answered this question. Remove it to change its kind." }),
      hosts(meal),
      hosts(drink, { asked: false }),
    ],
    asked: [...builtIn, stayOver, meal],
    stamp: "made-up-mark",
    links: {
      guest: "https://supper.example/?k=made-up-guest-code",
      host: "https://supper.example/?host=made-up-invitation-host-code",
      admin: "https://supper.example/?host=made-up-host-code",
      numbers: null,
      other: null,
      dates_set: true,
      share_hold: null,
      reminder_hold: null,
    },
    message: {
      subject: "Harvest Supper",
      text: "You're invited to Harvest Supper at the Alder home in Maple Grove on Friday, October 3, 2031, at 6 pm Central. Kindly reply here by September 20:",
    },
    site: "local",
    version: "v0.1.0 \u00b7 local",
    feedback: [],
    table: [{ ...hostSeat, yours: true }, seat("Birch", "Karl and Ute", [["salad", "Salad"]])],
    menu: [
      {
        key: "roast chicken",
        label: "Roast chicken",
        shared: false,
        host: true,
        on_menu: true,
        group: "any",
        group_label: "Any occasion",
        brought_by: [],
        typed: [],
        held: null,
        drawing: "covered dish",
        picked: false,
      },
      {
        key: "gravy",
        label: "Gravy",
        shared: false,
        host: true,
        on_menu: true,
        group: "any",
        group_label: "Any occasion",
        brought_by: [],
        typed: [],
        held: null,
        drawing: "covered dish",
        picked: false,
      },
      {
        key: "salad",
        label: "Salad",
        shared: false,
        host: false,
        on_menu: true,
        group: "any",
        group_label: "Any occasion",
        brought_by: ["Birch"],
        typed: [],
        held: HELD.salad,
        drawing: "salad",
        picked: false,
      },
      {
        key: "rolls",
        label: "Rolls and butter",
        shared: false,
        host: false,
        on_menu: true,
        group: "any",
        group_label: "Any occasion",
        brought_by: [],
        typed: [],
        held: null,
        drawing: "rolls",
        picked: true,
      },
      {
        key: "drinks",
        label: "Drinks",
        shared: true,
        host: false,
        on_menu: true,
        group: "any",
        group_label: "Any occasion",
        brought_by: ["Birch", "Cedar"],
        typed: [],
        held: HELD.drinks,
        drawing: "drinks",
        picked: false,
      },
      {
        key: "other",
        label: "Other",
        shared: true,
        host: false,
        on_menu: true,
        group: null,
        group_label: null,
        brought_by: [],
        typed: [],
        held: null,
        drawing: "covered dish",
        picked: false,
      },
    ],
    drawings: DRAWINGS,
    dishes,
    ...change,
  };
}
