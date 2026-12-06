// How far away the event is, for the small label beside the date and the large countdown on the thanks.

// The calendar day of a moment in a time zone, as a count of days.
function dayIn(zone: string, moment: Date): number {
  const [year, month, day] = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" })
    .format(moment)
    .split("-")
    .map(Number);
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000);
}

// The small label: whole days between today and the event's day, both in the event's own time zone.
// Nothing once the day is past, or when the zone is not one the browser knows.
export function daysToGo(startsAt: string, zone: string, now: Date = new Date()): string {
  try {
    const days = dayIn(zone, new Date(startsAt)) - dayIn(zone, now);
    return days > 1 ? `${days} days to go` : days === 1 ? "Tomorrow" : days === 0 ? "Today" : "";
  } catch {
    return "";
  }
}

// The days left to reply, beside the day to reply by: whole days from today to that day, both in the event's
// own time zone. `soon` in the last three. Nothing once the day is past, for a day that is no day, or when the
// zone is not one the browser knows.
export function daysToReply(replyBy: string, zone: string, now: Date = new Date()): { words: string; soon: boolean } | null {
  const at = parts(replyBy);
  if (!at) return null;
  try {
    const days = Math.round(Date.UTC(at.year, at.month - 1, at.date) / 86_400_000) - dayIn(zone, now);
    if (days < 0) return null;
    return { words: days === 0 ? "Last day to reply" : `${days} ${days === 1 ? "day" : "days"} left to reply`, soon: days <= 3 };
  } catch {
    return null;
  }
}

export type Left = { days: number; hours: number; minutes: number; seconds: number };

// What is left until the start, or null at the start and after. A part of a second counts as a whole one, so
// the last second shows until the start itself: it is never "time" early.
export function timeLeft(startsAt: string, now: number = Date.now()): Left | null {
  const left = Math.ceil((new Date(startsAt).getTime() - now) / 1000);
  if (!(left > 0)) return null;
  return { days: Math.floor(left / 86400), hours: Math.floor(left / 3600) % 24, minutes: Math.floor(left / 60) % 60, seconds: left % 60 };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// A day as the form holds it ("2031-10-03"), in its parts; or null when it is no real day.
function parts(day: string): { year: number; month: number; date: number; weekday: number } | null {
  const found = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!found) return null;
  const [year, month, date] = found.slice(1).map(Number);
  const at = new Date(Date.UTC(year, month - 1, date));
  // February 30 would roll on into March: that is no day.
  return at.getUTCMonth() === month - 1 && at.getUTCDate() === date ? { year, month, date, weekday: at.getUTCDay() } : null;
}

// "October 3, 2031", from the form's "2031-10-03". The form's own text when that is no day.
export function sayDay(day: string): string {
  const at = parts(day);
  return at ? `${MONTHS[at.month - 1]} ${at.date}, ${at.year}` : day;
}

// `day` moved as many days as the event's day moved, `from` to `to`: reply by and the last day follow the day
// (the host, 2026-10-18). Null when one of the three is no real day.
export function movedAsFar(day: string, from: string, to: string): string | null {
  const [at, before, after] = [parts(day), parts(from), parts(to)];
  if (!at || !before || !after) return null;
  const count = ({ year, month, date }: { year: number; month: number; date: number }) => Date.UTC(year, month - 1, date);
  return new Date(count(at) + count(after) - count(before)).toISOString().slice(0, 10);
}

// "October 3", from "2031-10-03": a day near the event's, where the year goes without saying. The form's own
// text when that is no day.
export function sayMonthDay(day: string): string {
  const at = parts(day);
  return at ? `${MONTHS[at.month - 1]} ${at.date}` : day;
}

// "Oct 3", from "2031-10-03": the day a family last changed its reply, in the guest list. The text itself when
// that is no day.
export function sayShortDay(day: string): string {
  const at = parts(day);
  return at ? `${MONTHS[at.month - 1].slice(0, 3)} ${at.date}` : day;
}

// "Friday, October 3, 2031, at 6 pm Central": the event's day and time as a guest will read them, from what
// the form holds (a day, a time such as "18:00", and what the zone is called). The server says it in the same
// words (`words.when_line`). Nothing while the day or the time is not filled in.
export function sayWhen(day: string, time: string, zone: string): string {
  const [at, said] = [parts(day), sayClock(time)];
  if (!at || !said) return "";
  return `${WEEKDAYS[at.weekday]}, ${sayDay(day)}, at ${said} ${zone}`;
}

// "6 pm", "6:30 pm", "noon": a time as the form holds it ("18:00"). Nothing when that is no time.
export function sayClock(time: string): string {
  const clock = /^(\d{2}):(\d{2})$/.exec(time);
  if (!clock) return "";
  const [hour, minute] = [Number(clock[1]), Number(clock[2])];
  if (hour > 23 || minute > 59) return "";
  if (hour === 12 && minute === 0) return "noon";
  if (hour === 0 && minute === 0) return "midnight";
  return `${hour % 12 || 12}${minute ? `:${clock[2]}` : ""} ${hour < 12 ? "am" : "pm"}`;
}

// "Friday", from "2031-10-03". Nothing when that is no day.
export function sayWeekday(day: string): string {
  const at = parts(day);
  return at ? WEEKDAYS[at.weekday] : "";
}
