import type { Event, Seat } from "./api/client";

// Whom an event is for (backend `Event.GATHERINGS`; GLOSSARY.md, Gathering): what the host picks in the Event panel,
// and the words a guest reads. The families row holds the words of a family Thanksgiving. For one person, the server
// asks no number and no names (`questions.is_asked`), and the table is a table for two.
export type Gathering = Event["gathering"];

export const GATHERINGS: { key: Gathering; name: string }[] = [
  { key: "families", name: "Families" },
  { key: "friends", name: "Friends" },
  { key: "one", name: "Just one person" },
];

// The pick, as the Event panel and the Practice bar show it: its name and its help.
export const WHO_IS_INVITED = "Who's invited";
export const GATHERING_HELP =
  "Families: guests reply by last name, for their whole family. Friends: guests reply by their own name. Just one person: a date or a one-on-one; the table shows just the two of you.";

const gatheringOf = (key: string) => GATHERINGS.find((gathering) => gathering.key === key) ?? GATHERINGS[0];
// Whom the invitation is for until the page knows it, from the root beside its theme (backend/events/shell.py), so that
// the first walk already says the right words. A root with none (no invitation behind the page, or a page from before)
// gives families: the look's own words for a group.
export const drawnGathering = (): Gathering => gatheringOf(document.documentElement.dataset.gathering ?? "").key;
export const gatheringName = (key: string) => gatheringOf(key).name;

type Words = {
  // The reply form. `name` and `bringing` stand in for the built-in questions' starting words (backend `BUILT_IN`).
  name: string;
  bringing: string;
  namePlaceholder: string;
  nameAutofill: string;
  missingName: string;
  missingDish: string;
  // A name that has a reply from another phone or computer: is that this guest? `who`: the name, with the names the
  // table shows for it.
  sameName: (household: string, who: string) => string;
  thatsMe: string;
  notMe: (household: string) => string;
  apart: (host: string) => string;
  missingApart: string;
  tooLongApart: string;
  // The host's form, for the same.
  hostSameName: (household: string, who: string) => string;
  hostNotThem: (household: string) => string;
  hostApart: string;
  // A dish another household has, as a screen reader says it.
  takenBy: (dish: string, household: string) => string;

  // The table.
  title: string | null;
  help: (food: boolean) => string;
  tap: (food: boolean) => string;
  host: (household: string) => string;
  guest: (seat: Seat) => string;
  place: (household: string, what: string | null) => string;

  // After a reply.
  reveal: (eventName: string, reply: { coming: boolean; household: string; headcount?: number | null }) => [string, string];
  missYou: string;
  // A return visit after a Yes. The "Your reply" lines under it say who and how many.
  downFor: string;
  // The household as a line names it: "The Rowan family", or a guest's own name. Empty for no name.
  called: (household: string) => string;

  // Host mode.
  welcome: (guests: Seat[]) => string;
  // The reminder the host sends: the line that goes with its picture, and one household as its buttons name it.
  almostHere: (eventName: string) => string;
  them: (household: string) => string;
  replyFor: string;
  viewAs: string;
  noneYet: string;
  seeing: (household: string) => string;
  onlyThem: (household: string) => string;
  notReplied: (household: string) => string;
  replyForThem: (household: string) => string;
  replied: (count: number) => string;
  seeWhat: (household: string) => string;
  listLabel: string;
  listPlaceholder: string;
  listNote: string;
  listEmpty: string;
  // Replies: the host's own household as its mark, its number's box, and the line after the guests ("2 guests");
  // and the email about a reply. A table for two shows none of the three (`HouseholdsPanel.tsx`, `solo`).
  ownMark: string;
  ownBox: string;
  ownLine: (headcount: number | null) => string;
  emailWhen: string;
  // The replies coming that gave no number of people, on the Replies panel and the admin's tile. Null: say nothing.
  noNumber: (count: number) => string | null;
  // The host's next step when invited guests are still to reply near the reply-by day (`standing.ts`).
  nudge: (count: number) => string;
};

// A reply with no name shows as "Guest": that is not a name, so a line leaves it out.
const named = (household: string) => (household && household !== "Guest" ? household : "");
const theFamily = (household: string) => named(household) && `The ${household} family`;

const FAMILIES: Words = {
  name: "Last name",
  bringing: "What is your family bringing?",
  namePlaceholder: "Last name",
  nameAutofill: "family-name",
  missingName: "Please type your last name.",
  missingDish: "Please pick what your family is bringing.",
  sameName: (_household, who) => `A ${who} has already replied from another phone or computer. Is that you?`,
  thatsMe: "Yes, that's us",
  notMe: (household) => `No, we're another ${household} family`,
  apart: (host) => `Your first names, so ${host} can tell you apart`,
  missingApart: "Please type your first names.",
  tooLongApart: "Together, the last name and the first names can have at most 60 characters. Shorten one of them.",
  hostSameName: (_household, who) => `The ${who} has a reply already. Is this that family?`,
  hostNotThem: (household) => `No, another ${household} family`,
  hostApart: "Their first names, to tell them apart",
  takenBy: (dish, household) => `${dish}, taken by the ${household} family`,

  title: null,
  help: (food) =>
    food
      ? "Each plate is a dish, with the family bringing it. Yours glow blue."
      : "Each place is a family that is coming. Yours glows blue.",
  tap: (food) => (food ? "Tap a dish to see who is coming." : "Tap a family to see who is coming."),
  host: (household) => `${household}: your hosts`,
  guest: (seat) => `${seat.household}: ${seat.names || "names to come"}`,
  place: (household, what) =>
    what === null ? `The ${household} family. Show who is coming.` : `${what}, the ${household} family. Show who is coming.`,

  reveal: (eventName, reply) => {
    const family = theFamily(reply.household);
    if (!reply.coming) return ["We'll miss you", family];
    return [`See you at ${eventName}!`, [family, reply.headcount ? `${reply.headcount} coming` : ""].filter(Boolean).join(" · ")];
  },
  missYou: "We'll miss you this year.",
  downFor: "We have you down. ",
  called: theFamily,

  welcome: (guests) => (guests.length ? `${guests.length} ${guests.length === 1 ? "family" : "families"} coming` : "No replies yet"),
  almostHere: (eventName) => `${eventName} is almost here! We can't wait to see you.`,
  them: (household) => `the ${household} family`,
  replyFor: "Reply for a family",
  viewAs: "View as a family",
  noneYet: "No family has replied or been invited yet.",
  seeing: (household) => `You are seeing what the ${household} family sees.`,
  onlyThem: () => 'Only the family can answer here. To answer for it, use "Change your reply".',
  notReplied: (household) => `The ${household} family has not replied yet. This is the form they get. Nothing you do here is saved.`,
  replyForThem: (household) => `Reply for the ${household} family`,
  replied: (count) => (count === 1 ? "1 family has replied." : `${count} families have replied.`),
  seeWhat: (household) => `See what the ${household} family sees`,
  listLabel: "Last names of the families you invited",
  listPlaceholder: "Smith, Lee",
  listNote: "The list is for you. Any family with the link can reply, on the list or not.",
  listEmpty: "No family is on your list, and none has replied yet. Edit adds the families you invite.",
  ownMark: "your own household",
  ownBox: "How many people your own household is",
  ownLine: (headcount) =>
    headcount === null
      ? ". Your own household is not counted yet: Edit the guest list to set it."
      : `, and ${headcount} of your own household.`,
  emailWhen: "Email me when a family replies",
  noNumber: (count) => `${count === 1 ? "1 family" : `${count} families`} gave no number`,
  nudge: (count) => `Nudge ${count === 1 ? "1 family" : `${count} families`}`,
};

// Friends reply by their own names, and may bring others.
const FRIENDS: Words = {
  ...FAMILIES,
  name: "Your name",
  bringing: "What are you bringing?",
  namePlaceholder: "Your name",
  nameAutofill: "name",
  missingName: "Please type your name.",
  missingDish: "Please pick what you are bringing.",
  sameName: (household) => `Someone named ${household} has already replied from another phone or computer. Is that you?`,
  thatsMe: "Yes, that's me",
  notMe: () => "No, I'm someone else",
  apart: (host) => `Your last name, so ${host} can tell you apart`,
  missingApart: "Please type your last name.",
  tooLongApart: "Together, the two names can have at most 60 characters. Shorten one of them.",
  hostSameName: (household) => `Someone named ${household} has a reply already. Is this that guest?`,
  hostNotThem: () => "No, someone else",
  hostApart: "Their last name, to tell them apart",
  takenBy: (dish, household) => `${dish}, taken by ${household}`,

  help: (food) =>
    food ? "Each plate is a dish, with the guest bringing it. Yours glow blue." : "Each place is a guest who is coming. Yours glows blue.",
  tap: (food) => (food ? "Tap a dish to see who is coming." : "Tap a place to see who is coming."),
  place: (household, what) => (what === null ? `${household}. Show who is coming.` : `${what}, ${household}. Show who is coming.`),

  reveal: (eventName, reply) => {
    const name = named(reply.household);
    if (!reply.coming) return ["We'll miss you", name];
    return [`See you at ${eventName}!`, [name, reply.headcount ? `${reply.headcount} coming` : ""].filter(Boolean).join(" · ")];
  },
  missYou: "Maybe another time.",
  called: named,

  welcome: (guests) => (guests.length ? `${guests.length} coming` : "No replies yet"),
  them: (household) => household,
  replyFor: "Reply for a guest",
  viewAs: "View as a guest",
  noneYet: "No guest has replied or been invited yet.",
  seeing: (household) => `You are seeing what ${household} sees.`,
  onlyThem: (household) => `Only ${household} can answer here. To answer for them, use "Change your reply".`,
  notReplied: (household) => `${household} has not replied yet. This is the form they get. Nothing you do here is saved.`,
  replyForThem: (household) => `Reply for ${household}`,
  replied: (count) => (count === 1 ? "1 guest has replied." : `${count} guests have replied.`),
  seeWhat: (household) => `See what ${household} sees`,
  listLabel: "Names of the guests you invited",
  listPlaceholder: "Anna, Ben",
  listNote: "The list is for you. Any guest with the link can reply, on the list or not.",
  listEmpty: "No guest is on your list, and none has replied yet. Edit adds the guests you invite.",
  // The host and whoever comes with the host: "you", as a host of one person is.
  ownMark: "you",
  ownBox: "How many of you are coming",
  ownLine: (headcount) =>
    headcount === null
      ? ". You are not counted yet: Edit the guest list to set it."
      : headcount === 1
        ? ", and you."
        : `, and ${headcount} of you.`,
  emailWhen: "Email me when a guest replies",
  noNumber: (count) => `${count === 1 ? "1 guest" : `${count} guests`} gave no number`,
  nudge: (count) => `Nudge ${count === 1 ? "1 guest" : `${count} guests`}`,
};

// One person: a date, or a one-on-one. The form asks no number and no names, and the table is for two.
const ONE: Words = {
  ...FRIENDS,
  title: "Just the two of us",
  help: () => "Yours glows blue.",
  tap: () => "Tap a place to see who it is.",
  host: (household) => `${household}: your host`,
  // At a table for two, the other place is the guest's own, or, to the host, the guest.
  guest: (seat) => `${seat.household}: ${seat.yours ? "you" : "your guest"}`,
  place: (household, what) => (what === null ? `${household}. Show who it is.` : `${what}, ${household}. Show who it is.`),
  // A No reads as it does on a return visit (`missYou`): "We'll miss you" is a group's words, not a date's.
  reveal: (eventName, reply) =>
    reply.coming ? [`See you at ${eventName}!`, named(reply.household)] : ["Maybe another time", named(reply.household)],
  downFor: "It's a date! ",
  welcome: (guests) => (guests.length ? `${guests[0].household} is coming` : "No reply yet"),
  almostHere: (eventName) => `${eventName} is almost here! I can't wait to see you.`,
  replyFor: "Reply for your guest",
  viewAs: "View as your guest",
  onlyThem: () => 'Only your guest can answer here. To answer for them, use "Change your reply".',
  replied: () => "Your guest has replied.",
  listLabel: "Your guest's name",
  listPlaceholder: "Anna",
  listEmpty: "No reply yet, and no name on your list. Edit adds your guest's name.",
  emailWhen: "Email me when they reply",
  // The form asks that guest no number (`questions.is_asked`).
  noNumber: () => null,
  nudge: () => "Nudge your guest",
};

export const WORDS: Record<Gathering, Words> = { families: FAMILIES, friends: FRIENDS, one: ONE };

// The words for an event of this gathering whose table holds these guests: a table for two holds the host and one
// guest household. When a second household replies anyway (no guest gate), the words are the friends' again.
export function wordsAt(gathering: Gathering, guests: number): Words {
  return gathering === "one" && guests > 1 ? FRIENDS : WORDS[gathering];
}

// A built-in question as the form asks it: in the gathering's words while the host kept its starting words.
export function asked(gathering: Gathering, key: string, words: string): string {
  if (key === "household" && words === FAMILIES.name) return WORDS[gathering].name;
  if (key === "dishes" && words === FAMILIES.bringing) return WORDS[gathering].bringing;
  return words;
}

// A table for two: the event is for one person, and at most one guest household is at the table.
export const forTwo = (gathering: Gathering, guests: number) => gathering === "one" && guests <= 1;
