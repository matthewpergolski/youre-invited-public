import { Fragment, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type EventChange, type EventForm, type EventRecord, NOT_SAVED } from "../api/client";
import { GATHERING_HELP, GATHERINGS, type Gathering, gatheringName, WHO_IS_INVITED, wordsAt } from "../gathering";
import { hostSeat, MEALS, mealName } from "../meal";
import { photoAt, type Reframed, type Trial } from "../picture";
import { themeOf } from "../themes";
import { movedAsFar, sayDay, sayMonthDay, sayWhen } from "../when";
import { EventPicture } from "./EventPicture";
import { LookPicker } from "./LookPicker";
import { TownPicker } from "./TownPicker";

type Field = keyof EventForm;
// The fields of the form, as the server names them.
export const FIELDS: Field[] = [
  "name",
  "day",
  "time",
  "time_zone",
  "place_line",
  "town",
  "host_name",
  "host_household",
  "reply_by",
  "last_day",
  "theme",
  "meal",
  "gathering",
];
// What each box is called.
export const NAMES: Record<Field, string> = {
  name: "Name",
  day: "Day",
  time: "Time",
  time_zone: "Time zone",
  place_line: "Where",
  town: "Place on the map",
  host_name: "Host",
  host_household: "Host's family name",
  reply_by: "Reply by",
  last_day: "Last day of the invitation",
  theme: "Look",
  meal: "Food",
  gathering: WHO_IS_INVITED,
};
// A box's name for whom the event is for. Friends and one person have no family name: the host's row is the name
// the table shows for the host's place.
export const nameOf = (field: Field, gathering: Gathering) =>
  field === "host_household" && gathering !== "families" ? "Your name at the table" : NAMES[field];
// A row of the panel: a field with a box of its own, or the three boxes of When, or the picture.
type Row = Exclude<Field, "day" | "time" | "time_zone"> | "when" | "picture";
const formOf = (event: EventRecord) => Object.fromEntries(FIELDS.map((field) => [field, event[field]])) as EventForm;

// The row that a field's box is in. One person is one host: the name at the table is in the Host row.
const rowOf = (field: Field, gathering: Gathering): Row =>
  field === "day" || field === "time" || field === "time_zone"
    ? "when"
    : field === "host_household" && gathering === "one"
      ? "host_name"
      : field;
// A row of several boxes: When, and for one person the Host row. Each box shows its own label, and they are a named group.
const several = (row: Row, gathering: Gathering) => row === "when" || (row === "host_name" && gathering === "one");

// What a change to the draft gets: the event as it would be, as the form holds it; or a refusal, with the field
// that the words are about.
export type DraftAnswer = { record: EventRecord } | { refused: string; field: string };
// The draft's picture: one the host chose, the built-in one again, or none when the picture does not change.
export type DraftPicture = Trial | Reframed | "built-in" | null;

// The Event panel: the event's words and dates, as rows. It is edited as Questions is: with Edit, a tap on a
// row opens what changes it under it, one row at a time. A change goes into a draft that guests do not see
// (a box when the host leaves it or its row closes, the zone when it is picked): the server checks it as a
// saved change, and saves nothing (`HostMode.tsx` holds the draft, and saves it with "Save changes"). A change
// names its own field alone. One that is refused says why beside its box. The rules are the server's
// (`backend/events/record.py`); this panel holds none.
export function EventPanel({
  event,
  inUse,
  replied,
  change,
  onLost,
  draft,
  canEdit = true,
  onEdit,
  onTry,
  onBuiltIn,
  onNotThis,
  onSending = () => {},
  onDiscard,
  onClose,
  refusedBefore = null,
  startAt = null,
  onKeepDates = null,
  map = null,
}: {
  // The event as the draft has it; and as it is in use, which guests see.
  event: EventRecord;
  inUse: EventRecord;
  // How many households have replied: they are not told of a change by the site.
  replied: number;
  // A change to the draft: the server checks it, with the draft's changes before it, and saves nothing.
  change: (change: EventChange) => Promise<DraftAnswer>;
  // A change was refused after the panel went away for another tab: the words say which box and why. The
  // panel cannot show them any more; host mode does.
  onLost: (said: string) => void;
  // The draft, while the host edits the event: its picture. None before Edit.
  draft: { picture: DraftPicture } | null;
  // No while a kept draft has not come back and the host cannot change the cause here: a new draft has no use yet.
  canEdit?: boolean;
  // Edit: a draft begins.
  onEdit: () => void;
  // A chosen picture goes into the draft; the built-in picture does; the draft's chosen picture leaves it.
  onTry: (trial: Trial | Reframed) => void;
  onBuiltIn: () => void;
  onNotThis: () => void;
  // The changes on their way, as one line: "Save changes" waits for their answers.
  onSending?: (all: Promise<void>) => void;
  // "Discard changes": the draft ends, and nothing is saved.
  onDiscard: () => void;
  // Done: the panel closes, and the card shows the event as the draft has it, with "Save changes".
  onClose: () => void;
  // A change of a draft that came back after a reload, and that the server now refuses: its row opens with
  // the words and why.
  refusedBefore?: { field: Field; value: string; why: string } | null;
  // The row the panel opens at, in edit, with the cursor in its first box: the host's Standing step "Finish it".
  startAt?: Row | null;
  // While the host has not set the dates (a new invitation starts with dates the host did not pick): keep them as they
  // are, so that the guest link can open. The words when they were not kept; else nothing. None once the dates are set.
  onKeepDates?: (() => Promise<string | null>) | null;
  // Under the place on the map: whether guests' flight has the saved town's pictures (host mode fetches them).
  map?: ReactNode;
}) {
  // A draft opens the panel with Edit on.
  const [editing, setEditing] = useState(draft !== null);
  // The row whose boxes are open.
  const [opened, setOpened] = useState<Row | null>(startAt);
  // What the host typed in a box and the server does not hold: that box shows it. Any other box shows the event.
  const [typed, setTyped] = useState<Partial<EventForm>>({});
  // Why the last change of a box was refused, by the box.
  const [wrong, setWrong] = useState<Partial<Record<Field, string>>>({});
  // "Changed." after a change goes into the draft. It has no words while a change is on its way, so that a
  // screen reader says it again for the next one.
  const [said, setSaid] = useState("");
  // Under the Day box, after a new day went into the draft: the days that reply by and the last day moved to.
  const [followed, setFollowed] = useState("");
  // Why the dates as they are were not kept, under When's Day box.
  const [notKept, setNotKept] = useState("");
  // The dates were kept by "Use these dates": the line under the Day box says so, and takes the cursor from the button
  // that went. Its focus brings it into view: with large text on a phone, the ask it replaces began above the screen.
  const [kept, setKept] = useState(false);
  const keptLine = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (kept) keptLine.current?.focus();
  }, [kept]);
  // What the server holds, by its last answer: a box that holds the same has nothing to send.
  const held = useRef(formOf(event));
  // The changes on their way: each goes after the one before it, in the order the host made them.
  const sending = useRef(Promise.resolve());
  // The boxes that the host typed in and that were not sent since.
  const unsent = useRef(new Set<Field>());
  // The last words of each box that wait in that line or are on their way. The same words do not go twice
  // (Enter, and then the box is left), and only the answer to a box's last words says how the box is now.
  const waiting = useRef(new Map<Field, { value: string }>());
  const button = useRef<HTMLButtonElement>(null);
  // A chosen picture is open in its editor, not used yet; and how many times Done was tapped while it was.
  const picking = useRef(false);
  const [undecided, setUndecided] = useState(0);
  // Whether the panel is on the page. After it went away, a change that is on its way still gets its answer.
  const there = useRef(true);
  // The boxes that say why, each with the number of its refusal. The way out of a row reads them, to learn of
  // a refusal that came while it waited.
  const refused = useRef(new Map<Field, number>());
  const refusals = useRef(0);
  const zone = (name: string) => event.zones.find((one) => one.name === name)?.says ?? name;

  useEffect(() => {
    held.current = formOf(event);
  }, [event]);

  // Opened at a row: the cursor goes to its first box, once.
  const rowsList = useRef<HTMLUListElement>(null);
  const startedAt = useRef(startAt);
  useEffect(() => {
    if (startedAt.current) rowsList.current?.querySelector<HTMLElement>(".menu-controls input, .menu-controls select")?.focus();
  }, []);

  // A kept change that the server now refuses: at the panel's start, or while the panel is open on the page that waited.
  useEffect(() => {
    if (!refusedBefore) return;
    setEditing(true);
    setOpened(rowOf(refusedBefore.field, held.current.gathering as Gathering));
    setTyped({ [refusedBefore.field]: refusedBefore.value });
    setWrong({ [refusedBefore.field]: refusedBefore.why });
  }, [refusedBefore]);

  // The box has nothing of its own any more, unless the host typed on in it since.
  function settle(field: Field, value: string) {
    setTyped((now) => {
      if (now[field] !== value) return now;
      const { [field]: _, ...rest } = now;
      return rest;
    });
    refused.current.delete(field);
    setWrong(({ [field]: _, ...rest }) => rest);
  }

  // Send what a box holds, after the changes before it, when the server does not hold the same by then.
  function send(field: Field, value: string) {
    unsent.current.delete(field);
    if (waiting.current.get(field)?.value === value) return;
    const mine = { value };
    waiting.current.set(field, mine);
    sending.current = sending.current.then(async () => {
      let why = "";
      if (value !== held.current[field]) {
        setSaid("");
        // A new day brings reply by and the last day with it, as far, from where the draft has them: one change,
        // so that the day never passes them (the host, 2026-10-18). A day that is no day goes by itself.
        const sent: EventChange = { [field]: value };
        const [replyBy, lastDay] =
          field === "day" ? [held.current.reply_by, held.current.last_day].map((day) => movedAsFar(day, held.current.day, value)) : [];
        if (replyBy && lastDay) Object.assign(sent, { reply_by: replyBy, last_day: lastDay });
        if (field === "day") setFollowed("");
        // A request that fails in a way nobody planned for is a refusal as any other: the line goes on.
        const answer = await change(sent).catch((): DraftAnswer => ({ refused: NOT_SAVED, field: "" }));
        if ("record" in answer) {
          held.current = formOf(answer.record);
          setSaid("Changed.");
          if (replyBy && lastDay)
            setFollowed(`Reply by and the last day moved with it: ${sayMonthDay(replyBy)} and ${sayMonthDay(lastDay)}.`);
        } else why = answer.refused;
      }
      // Later words of this box wait behind these: their answer will say how the box is.
      if (waiting.current.get(field) !== mine) return;
      waiting.current.delete(field);
      if (!why) return settle(field, value);
      // The form of the server's last record: its gathering is the record's.
      if (!there.current) return onLost(`${nameOf(field, held.current.gathering as Gathering)} was not changed. ${why}`);
      refusals.current += 1;
      refused.current.set(field, refusals.current);
      setWrong((now) => ({ ...now, [field]: why }));
    });
    onSending(sending.current);
  }

  function type(field: Field, value: string) {
    unsent.current.add(field);
    setTyped((now) => ({ ...now, [field]: value }));
  }

  // The host is done with a box. One that was refused is sent again, so that a lost connection can be tried again.
  const leaveWith = (field: Field, value?: string) => value !== undefined && send(field, value);

  // What a box still holds unsent goes now. Safari keeps the cursor in a box when a button is tapped, so the
  // box is not left: without this, a tap on Done, on a row, or on another tab would lose its words.
  const last = useRef(typed);
  last.current = typed;
  function flush() {
    for (const field of [...unsent.current]) leaveWith(field, last.current[field]);
  }
  const gone = useRef(flush);
  gone.current = flush;
  useEffect(() => {
    there.current = true;
    return () => {
      there.current = false;
      gone.current();
    };
  }, []);

  // Out of the open row: by Done, or by a tap on a row. The row's changes go first, and what comes next waits
  // for their answers.
  async function leave(then: () => void) {
    const before = refusals.current;
    // Until no box holds unsent words and no change is on its way: the host can type on while this waits.
    for (let waited: Promise<void> | undefined; unsent.current.size > 0 || waited !== sending.current; ) {
      flush();
      waited = sending.current;
      await waited;
    }
    // The host went to another tab while this waited. That tab stays open; a refusal since then went to `onLost`.
    if (!there.current) return;
    // A box says why since the tap: the host has not read that. The row stays. A reason that was on the
    // screen before the tap does not keep it: the host has read it, and this is the one way out.
    if ([...refused.current.values()].some((nth) => nth > before)) return;
    // A chosen picture is not saved by leaving its row, as a box is: the host says whether it is used.
    if (picking.current) return setUndecided((times) => times + 1);
    // Words that were refused go with their row.
    refused.current.clear();
    setTyped({});
    setWrong({});
    setFollowed("");
    setKept(false);
    then();
  }

  // Done: the panel closes, on the card as the draft has it.
  const done = () => leave(onClose);

  // "Discard changes": what a box holds goes nowhere, not even when the panel closes later, and the panel is as
  // before Edit. A change on its way gets an answer that says nothing (`HostMode.tsx`), and the same words typed
  // again after it are a change of their own.
  const discarded = useRef(false);
  function discard() {
    unsent.current.clear();
    waiting.current.clear();
    refused.current.clear();
    setTyped({});
    setWrong({});
    setSaid("");
    setFollowed("");
    setOpened(null);
    setEditing(false);
    discarded.current = true;
    onDiscard();
  }

  // A tap on a row opens it, and closes the one that was open; a tap on the open row closes it.
  const tap = (row: Row) => leave(() => setOpened((now) => (now === row ? null : row)));

  const pictureOpen = useCallback((open: boolean) => {
    picking.current = open;
    if (!open) setUndecided(0);
  }, []);

  // The draft's chosen picture, beside the Picture row's words: an address for it while the panel shows it.
  const [chosenAt, setChosenAt] = useState<string | null>(null);
  const chosenPicture = draft?.picture && draft.picture !== "built-in" && "picture" in draft.picture ? draft.picture.picture : null;
  useEffect(() => {
    if (!chosenPicture) return setChosenAt(null);
    const at = URL.createObjectURL(chosenPicture);
    setChosenAt(at);
    return () => URL.revokeObjectURL(at);
  }, [chosenPicture]);

  const value = (name: Field) => typed[name] ?? event[name];
  // Whom the event is for, as the host picked it: the rows follow the pick, not the server's answer to it, so that
  // the answer moves no row under the host's next tap.
  const gathering = value("gathering") as Gathering;
  // The draft as the boxes will make it, before the server answers: a new day takes reply by and the last day with
  // it, as `send` does. The note says there are changes while this differs from the event in use, so that it comes
  // and goes with the host's own tap: when it came or went with the server's answer, it moved the rows under the
  // host's next tap.
  const newDay = typed.day;
  const [replyBy, lastDay] = newDay === undefined ? [] : [event.reply_by, event.last_day].map((day) => movedAsFar(day, event.day, newDay));
  const coming: EventForm = { ...formOf(event), ...(replyBy && lastDay ? { reply_by: replyBy, last_day: lastDay } : {}), ...typed };
  const shown = draft !== null && (draft.picture !== null || FIELDS.some((name) => coming[name] !== inUse[name]));

  // The panel opens on a draft with changes ("Keep editing", or the bar): the button that the host pressed is
  // gone, and the cursor goes to the words that say what this is. The first change made here leaves the cursor
  // where the host is: the move would scroll the page to the words, away from the row under the host's next tap.
  // After "Discard changes" the words go, and the cursor goes to Edit.
  const note = useRef<HTMLParagraphElement>(null);
  const opening = useRef(true);
  useEffect(() => {
    if (shown && opening.current) note.current?.focus();
    else if (!shown && discarded.current) {
      discarded.current = false;
      button.current?.focus();
    }
    opening.current = false;
  }, [shown]);
  // A pick of who is invited adds or takes away a row above the open one, and with the first change the words over the
  // rows come: the page scrolls by as much, so that the open row stays under the host's finger.
  const pickedAt = useRef<{ box: HTMLElement; top: number } | null>(null);
  useLayoutEffect(() => {
    const at = pickedAt.current;
    pickedAt.current = null;
    if (at) window.scrollBy(0, at.box.getBoundingClientRect().top - at.top);
  });
  // How a box says that its last change was refused, and where its help and that reason are.
  const about = (name: Field, help?: string) => ({
    "aria-invalid": wrong[name] ? (true as const) : undefined,
    "aria-describedby": [help && `event-${name}-help`, wrong[name] && `event-${name}-wrong`].filter(Boolean).join(" ") || undefined,
  });
  const words = (name: Field) =>
    wrong[name] && (
      <p className="menu-why" role="alert" id={`event-${name}-wrong`}>
        {wrong[name]}
      </p>
    );
  // A box's name. In a row of one box the row says it just above, so the eye reads it once: the box's label is for a
  // screen reader. The three boxes of When each show their own; so do the two of one person's Host row, whose first box
  // is "Your name", for the row already says "Host". Named by the pick, as the rows are.
  const label = (name: Field) => {
    const seen = several(rowOf(name, gathering), gathering);
    return (
      <label htmlFor={`event-${name}`} className={seen ? undefined : "event-unseen"}>
        {seen && name === "host_name" ? "Your name" : nameOf(name, gathering)}
      </label>
    );
  };
  // One box: its name, the box, the help under it, and the words of a refusal. It is saved when the host
  // leaves it or presses Enter, as a dish's name is: not at each key, because a typed date passes through
  // other dates.
  const box = (name: Field, kind: "text" | "date" | "time", help?: string) => (
    <Fragment key={name}>
      {label(name)}
      <input
        id={`event-${name}`}
        type={kind}
        value={value(name)}
        className={wrong[name] ? "needs" : undefined}
        {...about(name, help)}
        onChange={(input) => type(name, input.target.value)}
        onBlur={() => leaveWith(name, typed[name])}
        onKeyDown={(key) => {
          if (key.key === "Enter") leaveWith(name, typed[name]);
        }}
      />
      {help && (
        <p className="help question-note" id={`event-${name}-help`}>
          {help}
        </p>
      )}
      {words(name)}
    </Fragment>
  );
  // Households that replied are not told of a change by the site.
  const told = replied > 0 && (
    <p className="help question-note">{wordsAt(inUse.gathering, replied).replied(replied)} Tell them of a change of day, time, or place.</p>
  );

  // What the open row holds.
  function controls(row: Row) {
    if (row === "picture")
      return (
        <EventPicture
          mark={inUse.picture}
          name={inUse.name}
          framing={inUse.framing}
          drafted={draft?.picture ?? null}
          undecided={undecided}
          onOpen={pictureOpen}
          onTry={onTry}
          onBuiltIn={onBuiltIn}
          onNotThis={onNotThis}
        />
      );
    if (row === "when") {
      const reads = sayWhen(value("day"), value("time"), zone(value("time_zone")));
      // "Use these dates" keeps the dates in use: it is there only while the boxes hold them. A changed box goes by Save changes.
      const asInUse = (["day", "time", "time_zone"] as const).every((name) => coming[name] === inUse[name]);
      return (
        <>
          {box(
            "day",
            "date",
            onKeepDates && asInUse
              ? "No date is set yet, so guests cannot open the invitation. Change the day, or use these dates as they are."
              : undefined,
          )}
          {kept && asInUse && (
            <p className="help question-note" tabIndex={-1} ref={keptLine}>
              These dates are kept.
            </p>
          )}
          {followed && <p className="help question-note event-followed">{followed}</p>}
          {onKeepDates && asInUse && (
            <button
              type="button"
              className="copy event-keep-dates"
              onClick={async () => {
                const why = await onKeepDates();
                setNotKept(why ?? "");
                setKept(why === null);
              }}
            >
              Use these dates
            </button>
          )}
          {notKept && (
            <p className="menu-why" role="alert">
              {notKept}
            </p>
          )}
          {box("time", "time")}
          {label("time_zone")}
          <select
            id="event-time_zone"
            value={value("time_zone")}
            {...about("time_zone")}
            onChange={(input) => {
              // A pick is a whole change: it is saved now.
              type("time_zone", input.target.value);
              send("time_zone", input.target.value);
            }}
          >
            {event.zones.map((one) => (
              <option key={one.name} value={one.name}>
                {one.says}
              </option>
            ))}
          </select>
          {words("time_zone")}
          {/* The day and the time as a guest will read them, as the host types them. */}
          <p className="help question-note event-reads" role="status">
            {reads && `Guests will read: ${reads}`}
          </p>
          {told}
        </>
      );
    }
    if (row === "place_line")
      return (
        <>
          {box(row, "text", "Guests see this. Do not put a street address here: give that out yourself.")}
          {told}
        </>
      );
    if (row === "last_day") return box(row, "date", "After this day the link opens nothing, for you too.");
    if (row === "host_name")
      return (
        <>
          {box(
            row,
            "text",
            gathering === "one"
              ? "Your guest reads this name, for example when they have a question."
              : "Guests read this name, for example when they have a question.",
          )}
          {gathering === "one" && box("host_household", "text", `Your guest sees this name on your place ${hostSeat(event.meal)}.`)}
        </>
      );
    if (row === "host_household") return box(row, "text", `Guests see this name on your place ${hostSeat(event.meal)}.`);
    if (row === "town")
      return (
        <>
          <TownPicker
            box={about("town")}
            onPick={(town) => {
              // A pick is a whole change: it goes into the draft now.
              type("town", town.town);
              send("town", town.town);
            }}
          />
          {words("town")}
        </>
      );
    if (row === "theme")
      return (
        <>
          {label("theme")}
          <LookPicker
            id="event-theme"
            value={value("theme")}
            label={NAMES.theme}
            describedBy="event-theme-help"
            onChange={(key) => {
              // A pick is a whole change: it goes into the draft now, and the page shows it.
              type("theme", key);
              send("theme", key);
            }}
          />
          <p className="help question-note" id="event-theme-help">
            The look of the whole invitation. Your words, picture, and menu stay as they are.
          </p>
          {words("theme")}
        </>
      );
    if (row === "meal")
      return (
        <>
          {label("meal")}
          <select
            id="event-meal"
            value={value("meal")}
            {...about("meal", "help")}
            onChange={(input) => {
              // A pick is a whole change: it goes into the draft now, and the card shows it.
              type("meal", input.target.value);
              send("meal", input.target.value);
            }}
          >
            {MEALS.map((one) => (
              <option key={one.key} value={one.key}>
                {one.name}
              </option>
            ))}
          </select>
          <p className="help question-note" id="event-meal-help">
            What the table is called. With No food, guests are not asked what they bring.
          </p>
          {words("meal")}
        </>
      );
    if (row === "gathering")
      return (
        <>
          {label("gathering")}
          <select
            id="event-gathering"
            value={value("gathering")}
            {...about("gathering", "help")}
            onChange={(input) => {
              // A pick is a whole change: it goes into the draft now, and the card shows it.
              pickedAt.current = { box: input.target, top: input.target.getBoundingClientRect().top };
              type("gathering", input.target.value);
              send("gathering", input.target.value);
            }}
          >
            {GATHERINGS.map((one) => (
              <option key={one.key} value={one.key}>
                {one.name}
              </option>
            ))}
          </select>
          <p className="help question-note" id="event-gathering-help">
            {GATHERING_HELP}
          </p>
          {words("gathering")}
        </>
      );
    return box(row, row === "reply_by" ? "date" : "text");
  }

  // Each row: its name, and what the event holds, in the words a guest reads.
  const picked = draft?.picture ?? null;
  const one = gathering === "one";
  const rows: [Row, string, ReactNode][] = [
    ["name", NAMES.name, event.name],
    ["when", "When", event.when_line],
    ["place_line", NAMES.place_line, event.place_line],
    ["town", NAMES.town, event.town_says],
    [
      "host_name",
      NAMES.host_name,
      one ? (
        <>
          {event.host_name}
          <span className="event-also">At the table: {event.host_household}</span>
        </>
      ) : (
        event.host_name
      ),
    ],
    ...(one ? [] : [["host_household", nameOf("host_household", gathering), event.host_household] as [Row, string, ReactNode]]),
    ["reply_by", NAMES.reply_by, sayDay(event.reply_by)],
    ["last_day", NAMES.last_day, sayDay(event.last_day)],
    ["theme", NAMES.theme, themeOf(event.theme).name],
    ["meal", NAMES.meal, mealName(event.meal)],
    ["gathering", NAMES.gathering, gatheringName(event.gathering)],
    [
      "picture",
      "Picture",
      picked === "built-in"
        ? "The built-in picture"
        : picked
          ? "picture" in picked
            ? "A picture you chose"
            : "Your own picture, framed anew"
          : inUse.picture
            ? "Your own picture"
            : "The built-in picture",
    ],
  ];
  // A row whose draft differs from the event in use says so.
  const differs = (row: Row) =>
    row === "picture"
      ? picked !== null
      : row === "when"
        ? event.when_line !== inUse.when_line
        : event[row] !== inUse[row] || (row === "host_name" && one && event.host_household !== inUse.host_household);
  const shownPicture = picked === "built-in" ? photoAt("") : (chosenAt ?? photoAt(inUse.picture));
  const open = editing ? opened : null;

  return (
    <section className="hostpanel" aria-label="Event">
      <div className="households-head">
        <p className="links-title">The event</p>
        {canEdit && (
          <button
            type="button"
            className="edit"
            ref={button}
            aria-pressed={editing}
            onClick={
              editing
                ? done
                : () => {
                    onEdit();
                    setEditing(true);
                  }
            }
          >
            {editing ? "Done" : "Edit"}
          </button>
        )}
      </div>
      {!canEdit && <p className="help menu-hint">You can edit once your kept changes are back or discarded.</p>}
      {/* On the page before its words, so that a screen reader says them when the host's change brings them. */}
      <div aria-live="polite">
        {shown && (
          <div className="viewing-as trying trying-note">
            <p tabIndex={-1} ref={note}>
              Guests still see the saved version.
            </p>
            <div className="trying-buttons">
              <button type="button" className="change-reply" onClick={discard}>
                Discard changes
              </button>
            </div>
          </div>
        )}
      </div>
      {editing && (
        <p className="help menu-hint">
          Tap a row to change it. Guests see your changes when you save them. <span role="status">{said}</span>
        </p>
      )}
      {/* The rows are a question's rows: one look for a row, and for what opens under it. */}
      <ul className={editing ? "questions event-rows editing" : "questions event-rows"} ref={rowsList}>
        {rows.map(([row, name, says]) => {
          const line = (
            <>
              <span className="question-words">
                <span className="menu-label">
                  {name}
                  {draft && differs(row) && <span className="event-changed"> · changed</span>}
                </span>{" "}
                {says}
              </span>
              {/* The words beside it say which picture it is. */}
              {row === "picture" && <img className="event-picture-now" src={shownPicture} alt="" />}
              {editing && <span className="question-arrow" aria-hidden="true" />}
            </>
          );
          return (
            <li key={row} className="question">
              {editing ? (
                <button type="button" className="question-line" aria-expanded={open === row} onClick={() => tap(row)}>
                  {line}
                </button>
              ) : (
                <div className="question-line">{line}</div>
              )}
              {row === "town" && map}
              {open === row && (
                // The three boxes of When, and the picture's buttons, belong together: a named group.
                <div
                  className="menu-controls"
                  {...(several(row, gathering) || row === "picture" ? { role: "group", "aria-label": name } : {})}
                >
                  {controls(row)}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
