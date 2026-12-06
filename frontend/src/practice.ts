// The practice invitation: made-up data that the page holds, and the answers the server would give, made in the page.
// The admin plays the guest's whole path with it. Nothing leaves the page: the client sends each request to save here
// (`answerInThePage`, api/client.ts), and this answers it. A reload starts it fresh.
import type { Answered, Answerer, Dish, Event, Invite, Question, Reply, ReplyToSend, Seat } from "./api/client";
import type { Gathering } from "./gathering";
import { hasFood, type Meal } from "./meal";

export const PRACTICE_NAME = "Practice Party";
export const NOTHING_SAVED = "This is the practice invitation. Nothing is saved.";
export const NOTHING_SENT = "This is the practice invitation. Feedback goes from a real one.";

// The day of the practice party: three weeks from the day the page opened, where the admin is. Its countdown and the
// days to reply then show.
const DAYS_TO_GO = 21;
const DAYS_TO_REPLY = 14;

// The hours the practice party may start at, and the time of day the server would give each. The page computes no sun,
// and nothing leaves it. A look that draws its corner by the time of day gets a Time field in the bar: the party in the
// day is at 1 pm, and in the evening at 9 pm. 1 pm is day all year in the four zones a host can pick, and 9 pm is
// evening there nearly all year. Every other look keeps the 6 pm party, which it draws the same at any time.
const PARTY_HOURS = { 13: "day", 18: "evening", 21: "evening" } as const satisfies Record<number, Event["time_of_day"]>;
export type PartyHour = keyof typeof PARTY_HOURS;
export const AT_TIME_OF_DAY = { day: 13, evening: 21 } as const satisfies Record<Event["time_of_day"], PartyHour>;
// `time`: null for a look that draws the same at any time.
export const partyHour = (time: Event["time_of_day"] | null): PartyHour => (time ? AT_TIME_OF_DAY[time] : 18);

function partyDay(today: Date, hour: PartyHour): Event {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const starts = new Date(today.getFullYear(), today.getMonth(), today.getDate() + DAYS_TO_GO, hour);
  const replyBy = new Date(today.getFullYear(), today.getMonth(), today.getDate() + DAYS_TO_REPLY);
  const day = starts.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const iso = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return {
    name: PRACTICE_NAME,
    when_line: `${day}, at ${hour - 12} pm`,
    // A town and a made-up household: never an address. Not the browser tests' made-up event either: the app's code is
    // checked to hold none of that event's words (e2e/invitation.spec.ts).
    place_line: "At the Linden home in Willow Creek.",
    reply_line: `Kindly reply by ${replyBy.toLocaleDateString("en-US", { month: "long", day: "numeric" })}.`,
    reply_by: iso(replyBy),
    starts_at: starts.toISOString(),
    time_zone: zone,
    picture: "",
    framing: { phone: { x: 0.5, y: 0.5, zoom: 1 }, computer: { x: 0.5, y: 0.5, zoom: 1 } },
    theme: "thanksgiving",
    meal: "dinner",
    gathering: "families",
    // The practice flight lands on no town (PracticePage gives it none): this one is never drawn.
    town: { says: "Willow Creek", lat: 39.83, lon: -98.58, large: false },
    time_of_day: PARTY_HOURS[hour],
  };
}

// The questions the event holds back whatever their setting (backend `questions.held`): with no food, the two about
// food; for one person, how many and who.
const FOOD = ["dishes", "food_note"];
const PARTY = ["headcount", "names"];
const held = (key: string, meal: Meal, gathering: Gathering) =>
  (!hasFood(meal) && FOOD.includes(key)) || (gathering === "one" && PARTY.includes(key));
const QUESTIONS: Question[] = [
  { key: "coming", words: "Can you make it?", kind: "built_in", required: true, choices: [] },
  { key: "household", words: "Last name", kind: "built_in", required: true, choices: [] },
  { key: "headcount", words: "How many people, including you?", kind: "built_in", required: true, choices: [] },
  { key: "names", words: "Who's coming?", kind: "built_in", required: true, choices: [] },
  { key: "dishes", words: "What is your family bringing?", kind: "built_in", required: true, choices: [] },
  { key: "food_note", words: "Allergies, or anything the cook should know?", kind: "built_in", required: false, choices: [] },
  { key: "q-dessert", words: "Will you stay for dessert?", kind: "yes_no", required: false, choices: [] },
];

// The menu, with the picture of each dish. The longest name a dish can have is 40 letters: one is near it.
const MENU: (Dish & { drawing: string })[] = [
  { key: "turkey", label: "Roast turkey", shared: false, host: true, drawing: "turkey" },
  { key: "gravy", label: "Gravy", shared: false, host: true, drawing: "covered dish" },
  { key: "sweet potatoes", label: "Grandma's maple sweet potato casserole", shared: false, host: false, drawing: "sweet potatoes" },
  { key: "mashed potatoes", label: "Mashed potatoes", shared: false, host: false, drawing: "mashed potatoes" },
  { key: "salad", label: "Salad", shared: false, host: false, drawing: "salad" },
  { key: "rolls", label: "Rolls and butter", shared: false, host: false, drawing: "rolls" },
  { key: "pumpkin pie", label: "Pumpkin pie", shared: false, host: false, drawing: "pumpkin pie" },
  { key: "dessert", label: "Another dessert", shared: true, host: false, drawing: "dessert" },
  { key: "drinks", label: "Drinks", shared: true, host: false, drawing: "drinks" },
  { key: "other", label: "Other", shared: true, host: false, drawing: "covered dish" },
];
const dishes: Dish[] = MENU.map(({ drawing: _, ...dish }) => dish);
const brought = (keys: string[], other: string | null) =>
  keys.flatMap((key) => {
    const dish = MENU.find((one) => one.key === key);
    if (!dish) return [];
    return [{ key, label: key === "other" && other ? other : dish.label, drawing: dish.drawing }];
  });

// The host, and the made-up households that have replied, in reply order. A seat's number is given at the table. The
// longest last name a reply can have is 60 letters: one is long.
const HOST: Seat = { household: "Linden", host: true, yours: false, number: null, names: null, dishes: brought(["turkey", "gravy"], null) };
const HOUSEHOLDS: Seat[] = [
  { household: "Birch", host: false, yours: false, number: null, names: "Karl and Ute", dishes: brought(["salad"], null) },
  {
    household: "Featherstonehaugh-Montgomery-Abernathy",
    host: false,
    yours: false,
    number: null,
    names: "Penelope, Bartholomew, Cordelia, and little Augustin",
    dishes: brought(["sweet potatoes", "drinks"], null),
  },
];

// The calendar entry, made in the page: the links open no address of the site.
function calendarOf(event: Event) {
  const stamp = event.starts_at.replace(/[-:]/g, "").replace(/\.\d+/, "");
  const entry = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "BEGIN:VEVENT",
    `DTSTART:${stamp}`,
    `SUMMARY:${event.name}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return {
    file: `data:text/calendar;charset=utf-8,${encodeURIComponent(entry.join("\r\n"))}`,
    google: `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(event.name)}&dates=${stamp}/${stamp}`,
  };
}

// The answers a household gave: a question left empty has none.
const filled = (answers: Record<string, string | null> | null | undefined) =>
  Object.fromEntries(Object.entries(answers ?? {}).filter((pair): pair is [string, string] => Boolean(pair[1])));

// The household's reply, as the server would keep it: what it was asked, and nothing more.
// For one person, a Yes is one person, with no names.
function kept(sent: ReplyToSend, meal: Meal, gathering: Gathering): Reply {
  const coming = sent.coming ?? true;
  const household = (sent.household ?? "").trim() || "Guest";
  if (!coming) return { household, coming, headcount: 0, names: null, dishes: [], other_detail: null, food_note: null, answers: {} };
  const one = gathering === "one";
  return {
    household,
    coming,
    headcount: one ? 1 : (sent.headcount ?? 0),
    names: one ? null : sent.names || null,
    dishes: hasFood(meal) ? (sent.dishes ?? []) : [],
    other_detail: hasFood(meal) ? (sent.other_detail ?? null) : null,
    food_note: hasFood(meal) ? (sent.food_note ?? null) : null,
    answers: filled(sent.answers),
  };
}

// The table as a guest sees it (backend `table.of`): the host first, then each household that is coming, in reply
// order, this one's in the place of a made-up one of the same name, or after them. For one person, no made-up
// household. With food, the host's dishes, and households number from 0; with none, no dish, the host's mark is 0, and
// households number from 1.
function tableWith(reply: Reply | null, meal: Meal, gathering: Gathering): Seat[] {
  const food = hasFood(meal);
  const same = (seat: Seat) => seat.household.toLowerCase() === reply?.household.toLowerCase();
  const made = gathering === "one" ? [] : HOUSEHOLDS;
  const own: Seat | null = reply?.coming
    ? {
        household: reply.household,
        host: false,
        yours: true,
        number: null,
        names: reply.names,
        dishes: brought(reply.dishes, reply.other_detail),
      }
    : null;
  const coming = own && !made.some(same) ? [...made, own] : made.map((seat) => (own && same(seat) ? own : seat));
  return [
    { ...HOST, number: food ? null : 0, dishes: food ? HOST.dishes : [] },
    ...coming.map((seat, at) => ({ ...seat, number: at + (food ? 0 : 1), dishes: food ? seat.dishes : [] })),
  ];
}

const answered = (body: Record<string, unknown>): Answered => ({ ok: true, status: 200, body });
const refused = (error: string): Answered => ({ ok: false, status: 403, body: { error } });

// One practice: the made-up invitation, and the household's reply once it has sent one. `today`: a test gives its own.
export function aPractice(today = new Date()) {
  let event = partyDay(today, 18);
  let calendar = calendarOf(event);
  let reply: Reply | null = null;
  let meal: Meal = "dinner";
  let gathering: Gathering = "families";

  const invite = (): Invite => ({
    hosting: null,
    invitation: 0,
    event: { ...event, meal, gathering },
    questions: QUESTIONS.filter((question) => !held(question.key, meal, gathering)),
    dishes,
    table: tableWith(reply, meal, gathering),
    calendar,
    stamp: "practice",
    reply,
    host: false,
    counting: null,
    opened: 1,
  });

  // The server's answer to each request to save, made here. Anything else is refused, and nothing is sent.
  const answer: Answerer = async (path, body) => {
    const sent = (body ?? {}) as Record<string, unknown>;
    if (path === "/api/reply") {
      reply = kept(sent as ReplyToSend, meal, gathering);
      const { table, event, calendar } = invite();
      return answered({ reply, table, event, calendar });
    }
    if (path === "/api/answers" && reply) {
      reply = { ...reply, answers: filled(sent.answers as Record<string, string | null>) };
      return answered({ reply });
    }
    if (path === "/api/feedback") return refused(NOTHING_SENT);
    return refused(NOTHING_SAVED);
  };

  return {
    invite,
    answer,
    // Start over: the household has sent nothing.
    forget: () => {
      reply = null;
    },
    // The admin's choice of food, from the bar. A reply already sent keeps what it holds, as on a real invitation.
    serve: (now: Meal) => {
      meal = now;
    },
    // The admin's choice of whom the invitation is for, from the bar. A reply already sent keeps what it holds.
    gather: (now: Gathering) => {
      gathering = now;
    },
    // The hour the party starts at, from the bar: the card's words, its calendar, and its time of day move together.
    startAt: (hour: PartyHour) => {
      event = partyDay(today, hour);
      calendar = calendarOf(event);
    },
  };
}

export type Practice = ReturnType<typeof aPractice>;
