import { expect, test } from "bun:test";
import { asked, forTwo, GATHERINGS, gatheringName, WORDS, wordsAt } from "./gathering";
import { seat } from "./made-up";

const birch = seat("Birch", "Karl and Ute", []);

// Every word a families event says, as the page said it before there was a choice (dev at 93fce6f). The examples in the
// name's box and in the guest list's box are shorter now: the longer ones were cut on a phone with large text.
test("the families words are the words of a family Thanksgiving, letter for letter", () => {
  const w = WORDS.families;
  expect([w.name, w.bringing, w.namePlaceholder, w.nameAutofill, w.missingName, w.missingDish]).toEqual([
    "Last name",
    "What is your family bringing?",
    "Last name",
    "family-name",
    "Please type your last name.",
    "Please pick what your family is bringing.",
  ]);
  expect([
    w.sameName("Birch", "Birch family (Karl)"),
    w.thatsMe,
    w.notMe("Birch"),
    w.apart("Ann Alder"),
    w.missingApart,
    w.tooLongApart,
  ]).toEqual([
    "A Birch family (Karl) has already replied from another phone or computer. Is that you?",
    "Yes, that's us",
    "No, we're another Birch family",
    "Your first names, so Ann Alder can tell you apart",
    "Please type your first names.",
    "Together, the last name and the first names can have at most 60 characters. Shorten one of them.",
  ]);
  expect([w.hostSameName("Birch", "Birch family"), w.hostNotThem("Birch"), w.hostApart, w.takenBy("Salad", "Birch")]).toEqual([
    "The Birch family has a reply already. Is this that family?",
    "No, another Birch family",
    "Their first names, to tell them apart",
    "Salad, taken by the Birch family",
  ]);
  expect([
    w.title,
    w.help(true),
    w.help(false),
    w.tap(true),
    w.tap(false),
    w.host("Alder"),
    w.guest(birch),
    w.guest(seat("Elm", "", [])),
  ]).toEqual([
    null,
    "Each plate is a dish, with the family bringing it. Yours glow blue.",
    "Each place is a family that is coming. Yours glows blue.",
    "Tap a dish to see who is coming.",
    "Tap a family to see who is coming.",
    "Alder: your hosts",
    "Birch: Karl and Ute",
    "Elm: names to come",
  ]);
  expect([w.place("Birch", null), w.place("Birch", "Salad")]).toEqual([
    "The Birch family. Show who is coming.",
    "Salad, the Birch family. Show who is coming.",
  ]);
  expect([
    w.reveal("Harvest Supper", { coming: true, household: "Birch", headcount: 2 }),
    w.reveal("Harvest Supper", { coming: false, household: "Birch", headcount: 0 }),
    w.reveal("Harvest Supper", { coming: true, household: "Guest", headcount: 3 }),
    w.reveal("Harvest Supper", { coming: true, household: "Birch", headcount: null }),
    w.reveal("Harvest Supper", { coming: false, household: "Guest" }),
  ]).toEqual([
    ["See you at Harvest Supper!", "The Birch family · 2 coming"],
    ["We'll miss you", "The Birch family"],
    ["See you at Harvest Supper!", "3 coming"],
    ["See you at Harvest Supper!", "The Birch family"],
    ["We'll miss you", ""],
  ]);
  expect([w.missYou, w.welcome([]), w.welcome([birch]), w.welcome([birch, birch])]).toEqual([
    "We'll miss you this year.",
    "No replies yet",
    "1 family coming",
    "2 families coming",
  ]);
  expect([w.replyFor, w.viewAs, w.noneYet, w.seeing("Birch"), w.onlyThem("Birch"), w.notReplied("Cedar"), w.replyForThem("Cedar")]).toEqual(
    [
      "Reply for a family",
      "View as a family",
      "No family has replied or been invited yet.",
      "You are seeing what the Birch family sees.",
      'Only the family can answer here. To answer for it, use "Change your reply".',
      "The Cedar family has not replied yet. This is the form they get. Nothing you do here is saved.",
      "Reply for the Cedar family",
    ],
  );
  expect([w.replied(1), w.replied(3), w.seeWhat("Birch"), w.listLabel, w.listPlaceholder, w.listNote, w.listEmpty]).toEqual([
    "1 family has replied.",
    "3 families have replied.",
    "See what the Birch family sees",
    "Last names of the families you invited",
    "Smith, Lee",
    "The list is for you. Any family with the link can reply, on the list or not.",
    "No family is on your list, and none has replied yet. Edit adds the families you invite.",
  ]);
});

test("the host picks from three, by these names", () => {
  expect(GATHERINGS.map((one) => [one.key, gatheringName(one.key)])).toEqual([
    ["families", "Families"],
    ["friends", "Friends"],
    ["one", "Just one person"],
  ]);
});

test("friends and one person are never a family: no word of theirs says family", () => {
  for (const gathering of ["friends", "one"] as const) {
    const w = WORDS[gathering];
    const said = [
      w.name,
      w.bringing,
      w.missingName,
      w.missingDish,
      w.sameName("Birch", "Birch family"),
      w.thatsMe,
      w.notMe("Birch"),
      w.hostSameName("Birch", "Birch family"),
      w.hostNotThem("Birch"),
      w.takenBy("Salad", "Birch"),
      w.help(true),
      w.help(false),
      w.tap(true),
      w.tap(false),
      w.place("Birch", null),
      w.place("Birch", "Salad"),
      ...w.reveal("Supper", { coming: true, household: "Birch", headcount: 2 }),
      ...w.reveal("Supper", { coming: false, household: "Birch" }),
      w.missYou,
      w.welcome([birch]),
      w.replyFor,
      w.viewAs,
      w.noneYet,
      w.seeing("Birch"),
      w.onlyThem("Birch"),
      w.notReplied("Birch"),
      w.replyForThem("Birch"),
      w.replied(2),
      w.seeWhat("Birch"),
      w.listLabel,
      w.listNote,
      w.listEmpty,
    ];
    expect(said.filter((line) => /famil/i.test(line))).toEqual([]);
  }
});

test("friends reply by their own names, and the words name each guest", () => {
  const w = WORDS.friends;
  expect([w.name, w.bringing, w.sameName("Birch", "Birch family (Karl)"), w.thatsMe, w.notMe("Birch")]).toEqual([
    "Your name",
    "What are you bringing?",
    "Someone named Birch has already replied from another phone or computer. Is that you?",
    "Yes, that's me",
    "No, I'm someone else",
  ]);
  expect([w.help(false), w.help(true), w.tap(false), w.host("Alder"), w.guest(birch), w.place("Birch", null)]).toEqual([
    "Each place is a guest who is coming. Yours glows blue.",
    "Each plate is a dish, with the guest bringing it. Yours glow blue.",
    "Tap a place to see who is coming.",
    "Alder: your hosts",
    "Birch: Karl and Ute",
    "Birch. Show who is coming.",
  ]);
  expect([
    w.reveal("Supper", { coming: true, household: "Birch", headcount: 2 }),
    w.reveal("Supper", { coming: false, household: "Birch" }),
  ]).toEqual([
    ["See you at Supper!", "Birch · 2 coming"],
    ["We'll miss you", "Birch"],
  ]);
  expect([w.missYou, w.welcome([birch, birch]), w.replyFor, w.viewAs, w.seeing("Birch"), w.onlyThem("Birch")]).toEqual([
    "Maybe another time.",
    "2 coming",
    "Reply for a guest",
    "View as a guest",
    "You are seeing what Birch sees.",
    'Only Birch can answer here. To answer for them, use "Change your reply".',
  ]);
  expect([w.notReplied("Cedar"), w.replied(1), w.replied(2), w.seeWhat("Birch"), w.listLabel, w.listNote]).toEqual([
    "Cedar has not replied yet. This is the form they get. Nothing you do here is saved.",
    "1 guest has replied.",
    "2 guests have replied.",
    "See what Birch sees",
    "Names of the guests you invited",
    "The list is for you. Any guest with the link can reply, on the list or not.",
  ]);
});

test("one person: just the two of us, the host and the guest", () => {
  const w = WORDS.one;
  const rowan = seat("Rowan", "", [], true);
  expect([w.name, w.title, w.help(false), w.help(true), w.tap(false), w.tap(true)]).toEqual([
    "Your name",
    "Just the two of us",
    "Yours glows blue.",
    "Yours glows blue.",
    "Tap a place to see who it is.",
    "Tap a place to see who it is.",
  ]);
  expect([w.host("Alder"), w.guest(rowan), w.guest({ ...rowan, yours: false }), w.place("Rowan", null)]).toEqual([
    "Alder: your host",
    "Rowan: you",
    "Rowan: your guest",
    "Rowan. Show who it is.",
  ]);
  expect([
    w.reveal("Supper", { coming: true, household: "Rowan", headcount: 1 }),
    w.reveal("Supper", { coming: false, household: "Rowan" }),
  ]).toEqual([
    ["See you at Supper!", "Rowan"],
    // Two people, not a group: a No to one person is not told it will be missed by many.
    ["Maybe another time", "Rowan"],
  ]);
  expect([w.missYou, w.welcome([]), w.welcome([rowan]), w.replyFor, w.viewAs, w.onlyThem("Rowan"), w.replied(1)]).toEqual([
    "Maybe another time.",
    "No reply yet",
    "Rowan is coming",
    "Reply for your guest",
    "View as your guest",
    'Only your guest can answer here. To answer for them, use "Change your reply".',
    "Your guest has replied.",
  ]);
});

test("a second household at a table for one person brings the friends' words back", () => {
  expect([forTwo("one", 0), forTwo("one", 1), forTwo("one", 2), forTwo("friends", 1), forTwo("families", 1)]).toEqual([
    true,
    true,
    false,
    false,
    false,
  ]);
  expect([wordsAt("one", 1), wordsAt("one", 2), wordsAt("friends", 5), wordsAt("families", 1)]).toEqual([
    WORDS.one,
    WORDS.friends,
    WORDS.friends,
    WORDS.families,
  ]);
});

test("a built-in question reads the gathering's words only while the host kept its starting words", () => {
  expect([asked("friends", "household", "Last name"), asked("one", "dishes", "What is your family bringing?")]).toEqual([
    "Your name",
    "What are you bringing?",
  ]);
  expect([asked("families", "household", "Last name"), asked("families", "dishes", "What is your family bringing?")]).toEqual([
    "Last name",
    "What is your family bringing?",
  ]);
  // The host's own words stay the host's.
  expect([asked("friends", "household", "Your full name"), asked("one", "dishes", "Bring a dish?")]).toEqual([
    "Your full name",
    "Bring a dish?",
  ]);
  expect(asked("friends", "coming", "Can you make it?")).toBe("Can you make it?");
});
