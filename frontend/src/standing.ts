import type { Host, InvitationRow } from "./api/client";
import type { Panel } from "./components/HostBar";
import { wordsAt } from "./gathering";
import { sayClock, sayMonthDay, sayWeekday } from "./when";

// Where an invitation stands for its host: the server gives the stage and the days (`backend/events/standing.py`); this
// file holds the words and the one next step of each stage, and the counts line. No panel works out a stage or a
// count of its own.

// The replies so far, as Replies counts them. `people`: at the table, the host's own household with the guests.
export type Counts = { replied: number; coming: number; people: number; still_to_reply: number };

const counted = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

// The parts of the counts line, "4 replied · 3 coming · 11 people · 2 still to reply", each a whole (`CountsLine`). A
// zero is left out, but "0 replied" before the first reply. The people wait for a guest coming: before that, they are
// only the host's own household, which reads as a mistake.
export function countsParts({ replied, coming, people, still_to_reply }: Counts): string[] {
  return [
    `${replied} replied`,
    coming ? `${coming} coming` : "",
    coming && people ? counted(people, "person", "people") : "",
    still_to_reply ? `${still_to_reply} still to reply` : "",
  ].filter(Boolean);
}

export const hostCounts = (host: Host): Counts => ({
  replied: host.totals.replied,
  coming: host.totals.coming,
  people: host.totals.people,
  still_to_reply: host.waiting.length,
});

export const rowCounts = (row: InvitationRow): Counts => ({
  replied: row.replied,
  coming: row.replied - row.not_coming,
  people: row.people,
  // An invitation that is over waits for no one.
  still_to_reply: row.open ? row.still_to_reply : 0,
});

// The next step: the panel it opens, and for Event the row it opens in edit.
export type Step = { label: string; panel: Panel; at?: "name" | "when" };
// What the strip says: its line, the parts of the counts line under it (none on the day and after), and the step.
export type Said = { line: string; counts: string[] | null; step: Step | null };

const SEE_REPLIES: Step = { label: "See replies", panel: "replies" };
const MISSING: Record<string, string> = { "name,dates": "a name and a date", name: "a name", dates: "a date" };
// A nudge only in the last week before the reply-by day: earlier, the guests still have time.
const NUDGE_DAYS = 7;

const STAGES: Record<Host["standing"]["stage"], (host: Host, counts: Counts) => Said> = {
  unfinished: ({ standing }) => ({
    line: `Not ready yet. Give it ${MISSING[standing.missing.join(",")]}.`,
    counts: null,
    step: { label: "Finish it", panel: "event", at: standing.missing[0] === "name" ? "name" : "when" },
  }),
  replying: (host, counts) => {
    const days = host.standing.reply_by_in ?? 0;
    const step: Step =
      counts.replied === 0
        ? { label: "Send it", panel: "links" }
        : counts.still_to_reply && days <= NUDGE_DAYS
          ? // Replies names them: the guests have the link already, and the host has to know whom to nudge.
            { label: wordsAt(host.event.gathering, host.households.length).nudge(counts.still_to_reply), panel: "replies" }
          : SEE_REPLIES;
    const left = days === 0 ? "Today is the last day to reply." : `${counted(days, "day", "days")} left to reply.`;
    return { line: `Replies are open. ${left}`, counts: countsParts(counts), step };
  },
  past_reply_by: ({ event }, counts) => ({
    line: `Replies were due ${sayMonthDay(event.reply_by)}.`,
    counts: countsParts(counts),
    step: SEE_REPLIES,
  }),
  soon: ({ event, standing }, counts) => ({
    line: standing.starts_in === 1 ? `Tomorrow, at ${sayClock(event.time)}.` : `${sayWeekday(event.day)}, in ${standing.starts_in} days.`,
    counts: countsParts(counts),
    step: SEE_REPLIES,
  }),
  party_day: ({ event }, { people }) => ({
    line: [`Today, at ${sayClock(event.time)}.`, people ? `${counted(people, "person is", "people are")} coming.` : ""]
      .filter(Boolean)
      .join(" "),
    counts: null,
    step: SEE_REPLIES,
  }),
  // "How it went" and its step come later (spec 2026-12-03-where-you-stand, out of scope).
  after_party: ({ event }, { people }) => ({
    line: [`${event.name} is over.`, people ? `${counted(people, "person", "people")} came.` : ""].filter(Boolean).join(" "),
    counts: null,
    step: null,
  }),
};

export const standingSays = (host: Host): Said => STAGES[host.standing.stage](host, hostCounts(host));
