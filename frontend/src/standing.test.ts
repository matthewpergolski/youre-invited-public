import { expect, test } from "bun:test";
import type { Host } from "./api/client";
import type { Gathering } from "./gathering";
import { aHost, aHousehold } from "./made-up";
import { countsParts, hostCounts, rowCounts, standingSays } from "./standing";

// The made-up supper: Friday, October 3, 2031, at 6 pm, replies due September 20.
type Standing = Host["standing"];
const REPLYING: Standing = { stage: "replying", missing: [], reply_by_in: 12, starts_in: 25 };
const NO_REPLY = { replied: 0, coming: 0, not_coming: 0, people: 0, guests: 0, no_number: 0 };

// A host of the made-up supper, standing so, with these totals and these households still to reply.
function hostAt(standing: Standing, change: Partial<Host> = {}, gathering: Gathering = "families"): Host {
  const host = aHost(change);
  return { ...host, standing, event: { ...host.event, gathering } };
}

test("the counts line leaves out each zero, but says 0 replied before the first reply", () => {
  expect(countsParts({ replied: 4, coming: 3, people: 11, still_to_reply: 2 })).toEqual([
    "4 replied",
    "3 coming",
    "11 people",
    "2 still to reply",
  ]);
  expect(countsParts({ replied: 0, coming: 0, people: 0, still_to_reply: 0 })).toEqual(["0 replied"]);
  expect(countsParts({ replied: 0, coming: 0, people: 0, still_to_reply: 3 })).toEqual(["0 replied", "3 still to reply"]);
  expect(countsParts({ replied: 2, coming: 0, people: 0, still_to_reply: 0 })).toEqual(["2 replied"]);
  expect(countsParts({ replied: 1, coming: 1, people: 1, still_to_reply: 1 })).toEqual([
    "1 replied",
    "1 coming",
    "1 person",
    "1 still to reply",
  ]);
});

test("the people wait for a guest coming: before that, they are only the host's own household", () => {
  expect(countsParts({ replied: 0, coming: 0, people: 4, still_to_reply: 2 })).toEqual(["0 replied", "2 still to reply"]);
  expect(countsParts({ replied: 1, coming: 0, people: 4, still_to_reply: 0 })).toEqual(["1 replied"]);
  expect(countsParts({ replied: 1, coming: 1, people: 7, still_to_reply: 0 })).toEqual(["1 replied", "1 coming", "7 people"]);
});

test("a tile of an invitation that is over has no one still to reply", () => {
  const row = { replied: 3, not_coming: 1, people: 9, still_to_reply: 2 };
  expect(rowCounts({ ...row, open: true } as Parameters<typeof rowCounts>[0]).still_to_reply).toBe(2);
  expect(rowCounts({ ...row, open: false } as Parameters<typeof rowCounts>[0]).still_to_reply).toBe(0);
});

test("the host's counts are Replies' counts: its totals, with the people at the table, and the invited still to reply", () => {
  const host = aHost({ totals: { replied: 3, coming: 2, not_coming: 1, people: 9, guests: 5, no_number: 0 }, waiting: ["Cedar", "Elm"] });
  expect(hostCounts(host)).toEqual({ replied: 3, coming: 2, people: 9, still_to_reply: 2 });
});

test("an unfinished invitation names what is missing, and its step opens Event at the first missing row", () => {
  expect(standingSays(hostAt({ stage: "unfinished", missing: ["name", "dates"], reply_by_in: 9, starts_in: 14 }))).toEqual({
    line: "Not ready yet. Give it a name and a date.",
    counts: null,
    step: { label: "Finish it", panel: "event", at: "name" },
  });
  expect(standingSays(hostAt({ stage: "unfinished", missing: ["dates"], reply_by_in: 9, starts_in: 14 }))).toEqual({
    line: "Not ready yet. Give it a date.",
    counts: null,
    step: { label: "Finish it", panel: "event", at: "when" },
  });
  expect(standingSays(hostAt({ stage: "unfinished", missing: ["name"], reply_by_in: 9, starts_in: 14 })).line).toBe(
    "Not ready yet. Give it a name.",
  );
});

test("while replies are open: Send it before the first reply, then See replies, and a nudge in the last week before the reply-by day", () => {
  const before = standingSays(hostAt(REPLYING, { totals: NO_REPLY, waiting: ["Birch", "Cedar"] }));
  expect(before).toEqual({
    line: "Replies are open. 12 days left to reply.",
    counts: ["0 replied", "2 still to reply"],
    step: { label: "Send it", panel: "links" },
  });
  const some = { totals: { ...NO_REPLY, replied: 1, coming: 1, people: 4, guests: 4 }, waiting: ["Cedar", "Elm"] };
  expect(standingSays(hostAt(REPLYING, some)).step).toEqual({ label: "See replies", panel: "replies" });
  const lastWeek = standingSays(hostAt({ ...REPLYING, reply_by_in: 7 }, some));
  // Replies names whom to nudge; Links names no one.
  expect(lastWeek.step).toEqual({ label: "Nudge 2 families", panel: "replies" });
  expect(lastWeek.counts).toEqual(["1 replied", "1 coming", "4 people", "2 still to reply"]);
  // No one left to nudge: See replies.
  expect(standingSays(hostAt({ ...REPLYING, reply_by_in: 3 }, { ...some, waiting: [] })).step).toEqual({
    label: "See replies",
    panel: "replies",
  });
  expect(standingSays(hostAt({ ...REPLYING, reply_by_in: 1 }, some)).line).toBe("Replies are open. 1 day left to reply.");
  expect(standingSays(hostAt({ ...REPLYING, reply_by_in: 0 }, some)).line).toBe("Replies are open. Today is the last day to reply.");
});

test("a nudge names the guests in the gathering's words", () => {
  const lastWeek = { ...REPLYING, reply_by_in: 2 };
  const some = (waiting: string[]) => ({ totals: { ...NO_REPLY, replied: 1, coming: 1, people: 2, guests: 2 }, waiting });
  expect(standingSays(hostAt(lastWeek, some(["Cedar"]))).step?.label).toBe("Nudge 1 family");
  expect(standingSays(hostAt(lastWeek, some(["Ann", "Ben"]), "friends")).step?.label).toBe("Nudge 2 guests");
  const date = { ...some(["Ann"]), households: [aHousehold("Ann")] };
  expect(standingSays(hostAt(lastWeek, date, "one")).step?.label).toBe("Nudge your guest");
});

test("after the reply-by day, replies were due: never closed, since a guest can still reply", () => {
  const said = standingSays(hostAt({ stage: "past_reply_by", missing: [], reply_by_in: null, starts_in: 12 }));
  expect(said).toEqual({
    line: "Replies were due September 20.",
    counts: ["2 replied", "1 coming", "2 people", "1 still to reply"],
    step: { label: "See replies", panel: "replies" },
  });
});

test("in the last week the strip counts down to the party's day", () => {
  expect(standingSays(hostAt({ stage: "soon", missing: [], reply_by_in: null, starts_in: 3 })).line).toBe("Friday, in 3 days.");
  const tomorrow = standingSays(hostAt({ stage: "soon", missing: [], reply_by_in: null, starts_in: 1 }));
  expect(tomorrow.line).toBe("Tomorrow, at 6 pm.");
  expect(tomorrow.step).toEqual({ label: "See replies", panel: "replies" });
});

test("on the day the strip says the hour and the people coming", () => {
  const today: Standing = { stage: "party_day", missing: [], reply_by_in: null, starts_in: 0 };
  const coming = { totals: { ...NO_REPLY, replied: 6, coming: 6, people: 21, guests: 19 } };
  expect(standingSays(hostAt(today, coming))).toEqual({
    line: "Today, at 6 pm. 21 people are coming.",
    counts: null,
    step: { label: "See replies", panel: "replies" },
  });
  expect(standingSays(hostAt(today, { totals: { ...NO_REPLY, replied: 1, coming: 1, people: 1, guests: 1 } })).line).toBe(
    "Today, at 6 pm. 1 person is coming.",
  );
  expect(standingSays(hostAt(today, { totals: NO_REPLY })).line).toBe("Today, at 6 pm.");
});

test("after the party the strip says so, with no next step", () => {
  const after: Standing = { stage: "after_party", missing: [], reply_by_in: null, starts_in: null };
  expect(standingSays(hostAt(after, { totals: { ...NO_REPLY, replied: 6, coming: 6, people: 21, guests: 19 } }))).toEqual({
    line: "Harvest Supper is over. 21 people came.",
    counts: null,
    step: null,
  });
  expect(standingSays(hostAt(after, { totals: NO_REPLY })).line).toBe("Harvest Supper is over.");
});
