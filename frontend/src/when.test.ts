import { expect, test } from "bun:test";
import { daysToGo, daysToReply, movedAsFar, sayDay, sayMonthDay, sayShortDay, sayWhen, timeLeft } from "./when";

// The made-up supper: Friday, October 3, 2031, at 6 pm Central, which is 23:00 UTC.
const START = "2031-10-03T23:00:00Z";
const ZONE = "America/Chicago";
const at = (text: string) => new Date(text);

test("the small label counts whole days in the event's own time zone", () => {
  expect(daysToGo(START, ZONE, at("2031-09-23T15:00:00Z"))).toBe("10 days to go");
  expect(daysToGo(START, ZONE, at("2031-10-01T15:00:00Z"))).toBe("2 days to go");
  expect(daysToGo(START, ZONE, at("2031-10-02T15:00:00Z"))).toBe("Tomorrow");
  expect(daysToGo(START, ZONE, at("2031-10-03T15:00:00Z"))).toBe("Today");
  // The day is over: no label.
  expect(daysToGo(START, ZONE, at("2031-10-04T15:00:00Z"))).toBe("");
});

test("the day turns at midnight where the event is, not where the clock of the world is", () => {
  // 04:30 UTC on October 3 is still October 2 in Chicago: tomorrow. An hour later it is October 3 there: today.
  expect(daysToGo(START, ZONE, at("2031-10-03T04:30:00Z"))).toBe("Tomorrow");
  expect(daysToGo(START, ZONE, at("2031-10-03T05:30:00Z"))).toBe("Today");
  // The evening of the day itself, after the start, is still "Today".
  expect(daysToGo(START, ZONE, at("2031-10-04T03:00:00Z"))).toBe("Today");
});

test("the days left to reply: whole days to the day to reply by, in the event's own time zone; soon in the last three", () => {
  // The made-up supper's day to reply by: September 20, 2031.
  const left = (now: string) => daysToReply("2031-09-20", ZONE, at(now));
  expect(left("2031-08-31T15:00:00Z")).toEqual({ words: "20 days left to reply", soon: false });
  expect(left("2031-09-16T15:00:00Z")).toEqual({ words: "4 days left to reply", soon: false });
  expect(left("2031-09-17T15:00:00Z")).toEqual({ words: "3 days left to reply", soon: true });
  expect(left("2031-09-19T15:00:00Z")).toEqual({ words: "1 day left to reply", soon: true });
  expect(left("2031-09-20T15:00:00Z")).toEqual({ words: "Last day to reply", soon: true });
  // 04:30 UTC on September 21 is still September 20 in Chicago.
  expect(left("2031-09-21T04:30:00Z")).toEqual({ words: "Last day to reply", soon: true });
  // The day is over: no label.
  expect(left("2031-09-21T05:30:00Z")).toBeNull();
  // A day that is no day, or a zone the browser does not know: no label, and no error.
  expect(daysToReply("2031-02-30", ZONE, at("2031-01-01T15:00:00Z"))).toBeNull();
  expect(daysToReply("2031-09-20", "Not/AZone", at("2031-09-01T15:00:00Z"))).toBeNull();
});

test("a time zone the browser does not know gives no label, and no error", () => {
  expect(daysToGo(START, "Not/AZone", at("2031-10-01T15:00:00Z"))).toBe("");
});

test("what is left until the start, to the second; nothing at the start and after", () => {
  const start = new Date(START).getTime();
  expect(timeLeft(START, start - (3 * 86400 + 4 * 3600 + 5 * 60 + 6) * 1000)).toEqual({ days: 3, hours: 4, minutes: 5, seconds: 6 });
  expect(timeLeft(START, start - 1000)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 1 });
  // A part of a second before the start is still "1 second", not "time".
  expect(timeLeft(START, start - 1)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 1 });
  expect(timeLeft(START, start - 1001)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 2 });
  expect(timeLeft(START, start)).toBeNull();
  expect(timeLeft(START, start + 60_000)).toBeNull();
  expect(timeLeft("not a date", start)).toBeNull();
});

test("a day and a time read as the server says them", () => {
  expect(sayDay("2031-10-03")).toBe("October 3, 2031");
  expect(sayWhen("2031-10-03", "18:00", "Central")).toBe("Friday, October 3, 2031, at 6 pm Central");
  expect(sayWhen("2026-11-26", "13:00", "Central")).toBe("Thursday, November 26, 2026, at 1 pm Central");
  expect(sayWhen("2031-10-10", "13:30", "Eastern")).toBe("Friday, October 10, 2031, at 1:30 pm Eastern");
  expect(sayWhen("2031-10-10", "09:05", "Pacific")).toBe("Friday, October 10, 2031, at 9:05 am Pacific");
  expect(sayWhen("2031-10-10", "12:00", "Mountain")).toBe("Friday, October 10, 2031, at noon Mountain");
  expect(sayWhen("2031-10-10", "00:00", "Mountain")).toBe("Friday, October 10, 2031, at midnight Mountain");
  expect(sayWhen("2031-10-10", "00:30", "Mountain")).toBe("Friday, October 10, 2031, at 12:30 am Mountain");
});

test("a day or a time that is not filled in, or is not real, reads as nothing", () => {
  expect(sayWhen("", "18:00", "Central")).toBe("");
  expect(sayWhen("2031-10-03", "", "Central")).toBe("");
  expect(sayWhen("2031-02-30", "18:00", "Central")).toBe("");
  expect(sayWhen("2031-10-03", "25:00", "Central")).toBe("");
  // An hour and a minute, and nothing after them: the server takes no other time.
  expect(sayWhen("2031-10-03", "18:00:30", "Central")).toBe("");
  expect(sayWhen("2031-10-03", "18:00+02:00", "Central")).toBe("");
  // The form's own text, when it is no day.
  expect(sayDay("soon")).toBe("soon");
  expect(sayMonthDay("2031-12-11")).toBe("December 11");
  expect(sayMonthDay("soon")).toBe("soon");
});

test("a short day is the month's first three letters and the date, and a text that is no day stays as it is", () => {
  expect(sayShortDay("2026-10-03")).toBe("Oct 3");
  expect(sayShortDay("2026-09-30")).toBe("Sep 30");
  expect(sayShortDay("2026-02-30")).toBe("2026-02-30");
});

test("a day moves as far as another day moved: across a month and a year, and back; nothing when a day is no day", () => {
  // The day moves from October 3 to December 24, 82 days on: reply by and the last day move as far.
  expect(movedAsFar("2031-09-20", "2031-10-03", "2031-12-24")).toBe("2031-12-11");
  expect(movedAsFar("2031-10-04", "2031-10-03", "2031-12-31")).toBe("2032-01-01");
  expect(movedAsFar("2031-09-20", "2031-10-03", "2031-10-01")).toBe("2031-09-18");
  expect(movedAsFar("2031-09-20", "2031-10-03", "")).toBe(null);
  expect(movedAsFar("2031-09-20", "2031-02-30", "2031-10-01")).toBe(null);
  expect(movedAsFar("soon", "2031-10-03", "2031-10-01")).toBe(null);
});
