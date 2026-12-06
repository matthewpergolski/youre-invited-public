"""The daily job's cleanup after an event: it measures the space and works out today's plan. Past a line, it removes
what no one needs, oldest first; 90 days after an event, it forgets the event's personal details. It never removes an
event's record. It warns first: an email to the admin, with copies, 7 days before anything goes. No copy, no delete.

One planner serves both modes. `watch` only reports the plan; `on` warns and removes. The settings are the developer's
(`config/env.py`, `cleanup`); the hand-run command is `manage.py cleanup`.
"""

import csv
import datetime
import enum
import io
import sys
from collections.abc import Callable
from dataclasses import dataclass

from django.conf import settings
from django.db import DatabaseError, connection, transaction
from django.db.models import Count, F, Func, IntegerField, Max, Sum
from django.utils import timezone

from . import mail, mail_limits, towns, zones
from .mail import Attachment
from .models import (
    BUILT_IN_KEYS,
    Answer,
    CleanupNotice,
    Event,
    EventPicture,
    Feedback,
    Question,
    Reply,
    TownPicture,
)

MB = 1024 * 1024
# An event is due when its last day is 90 or more days ago, in its own zone (as `Event.still_on` counts its day). Long
# after the dinner, a food note (health data) serves no one.
DUE_DAYS = 90
# An item goes only on a run on or after the 7th calendar day after its notice: the admin has a week to keep the copy.
NOTICE_DAYS = 7
# The most attachment bytes in one email. The admin's mail goes through Gmail (25 MB of attachments) to iCloud (20 MB a
# message), and an attachment grows by about a third in an email. More goes in a second email.
ATTACHED_MB = 10
ATTACHED_BYTES = ATTACHED_MB * MB
STILL_OVER = "Still over the line after the last step. The rest of the space is used by what the job may not delete: the other site's schema, the earlier schemas, and Umami."


class Step(enum.StrEnum):
    TOWNS = CleanupNotice.TOWNS
    DETAILS = CleanupNotice.DETAILS
    PICTURES = CleanupNotice.PICTURES


class Why(enum.StrEnum):
    # 90 days after the event, whatever the size (the details, in `after-90-days`).
    DUE = "due"
    # The database is over the line. A `full` notice lapses on a day the size is under it.
    FULL = "full"


@dataclass(frozen=True)
class Rules:
    """The settings, as `config/env.py` read them. `wrong` names each setting of a form it did not know."""

    mode: str
    forget: str
    at_percent: int
    limit_mb: int
    keep: frozenset[int]
    wrong: tuple[str, ...]

    @property
    def line(self) -> int:
        return self.limit_mb * MB * self.at_percent // 100

    def keeps(self, event_id: int) -> bool:
        """Whether a delete by hand must leave this invitation (`hidden.delete`). A wrong `CLEANUP_KEEP` keeps every one:
        the job then keeps none, but a delete cannot wait for the setting to be put right."""
        return "CLEANUP_KEEP" in self.wrong or event_id in self.keep


@dataclass(frozen=True)
class Measured:
    """The whole database's size (what the quota counts), this site's schema's size (for the reports), and its name."""

    database: int
    schema: int
    name: str


@dataclass(frozen=True)
class Candidate:
    """One thing the job may remove: one town's pictures, or one event's details, or one event's own picture."""

    step: Step
    event: int | None
    town: str
    last_day: datetime.date | None
    size: int
    # What it holds, in words for the admin, with no name in it: "2 replies, 1 feedback note".
    holds: str
    # The last moment its content changed. A notice from before it no longer holds. None: it does not change.
    changed: datetime.datetime | None
    # A town's pictures, for the count of them.
    count: int = 0

    @property
    def key(self) -> tuple[str, int | None, str]:
        return (self.step.value, self.event, self.town)


@dataclass(frozen=True)
class Item:
    what: Candidate
    why: Why


@dataclass(frozen=True)
class Plan:
    rules: Rules
    measured: Measured
    now: datetime.datetime
    items: tuple[Item, ...]

    @property
    def over(self) -> bool:
        return self.measured.database >= self.rules.line

    def under_after(self, freed: int) -> bool:
        return self.measured.database - freed < self.rules.line


@dataclass(frozen=True)
class Standing:
    """An item of the plan, and the notice that holds for it: when it went, or None when no notice holds."""

    item: Item
    sent: datetime.datetime | None

    def ready(self, now: datetime.datetime) -> bool:
        return self.sent is not None and _day(now) >= goes_on(self.sent)


# ---- The candidates of each step, oldest event first ----


def _octets() -> Func:
    return Func(F("picture"), function="octet_length", output_field=IntegerField())


def is_due(event: Event, now: datetime.datetime) -> bool:
    return (now.astimezone(zones.of(event.time_zone)).date() - event.last_day).days >= DUE_DAYS


def due_events(rules: Rules, now: datetime.datetime) -> list[Event]:
    return [event for event in Event.objects.exclude(pk__in=rules.keep).order_by("last_day", "id") if is_due(event, now)]


def _plural(count: int, one: str, many: str) -> str:
    return f"{count} {one if count == 1 else many}"


def _unused_towns(events: list[Event]) -> list[Candidate]:
    rows = (
        TownPicture.objects.exclude(town__in=Event.objects.values("town"))
        .exclude(town=towns.BUILT_IN)
        .values("town")
        .annotate(size=Sum(_octets()), count=Count("id"))
        .order_by("town")
    )
    return [Candidate(Step.TOWNS, None, row["town"], None, row["size"] or 0, _plural(row["count"], "picture", "pictures"), None, row["count"]) for row in rows]


def _details(events: list[Event]) -> list[Candidate]:
    found = []
    for event in events:
        replies = Reply.objects.filter(event=event)
        texts = [text for row in replies.values_list("names", "food_note", "other_detail") for text in row if text]
        answers = list(Answer.objects.filter(reply__event=event).values_list("value", flat=True))
        notes = list(Feedback.objects.filter(event=event).values_list("body", flat=True))
        address = event.reply_to or event.reply_to_code or event.reply_to_confirmed
        if not (texts or answers or notes or address):
            continue
        parts = [_plural(replies.count(), "reply", "replies")]
        parts += [_plural(len(kept), one, many) for kept, one, many in ((answers, "answer", "answers"), (notes, "feedback note", "feedback notes")) if kept]
        parts += ["the reply address"] if address else []
        holds = ", ".join(parts[:-1]) + ", and " + parts[-1] if len(parts) > 2 else " and ".join(parts)
        changed = [moment for moment in (replies.aggregate(last=Max("updated_at"))["last"], Feedback.objects.filter(event=event).aggregate(last=Max("created_at"))["last"]) if moment]
        size = sum(len(text.encode()) for text in [*texts, *answers, *notes, event.reply_to or ""])
        found.append(Candidate(Step.DETAILS, event.pk, "", event.last_day, size, holds, max(changed, default=None)))
    return found


def _pictures(events: list[Event]) -> list[Candidate]:
    pictures = {row["event_id"]: row for row in EventPicture.objects.filter(event__in=events).annotate(size=_octets()).values("event_id", "size", "changed_at")}
    return [Candidate(Step.PICTURES, event.pk, "", event.last_day, pictures[event.pk]["size"], "its own picture", pictures[event.pk]["changed_at"]) for event in events if event.pk in pictures]


# ---- The copy of one item, for the notice ----


def _safe(value) -> str:
    """A cell that a spreadsheet shows as text: one that starts like a formula gets a quote in front."""
    text = str(value)
    return f"'{text}" if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


def details_csv(event_id: int) -> bytes:
    """One row for each reply, then one for each feedback note, then one with the host's reply address. The first
    column says which kind each row is."""
    event = Event.objects.get(pk=event_id)
    own = list(Question.objects.filter(event=event).exclude(key__in=BUILT_IN_KEYS).order_by("place", "id"))
    blank = [""] * len(own)
    rows = [["kind", "household", "coming", "headcount", "names", "dishes", "other", "food note", *(question.words for question in own), "note", "address"]]
    for reply in Reply.objects.filter(event=event).prefetch_related("dishes", "answers"):
        said = {answer.question_id: answer.value for answer in reply.answers.all()}
        dishes = ", ".join(sorted(dish.label for dish in reply.dishes.all()))
        rows.append(["reply", reply.household, "yes" if reply.coming else "no", reply.headcount, reply.names, dishes, reply.other_detail, reply.food_note, *(said.get(question.pk, "") for question in own), "", ""])
    for note in Feedback.objects.filter(event=event).order_by("created_at", "id"):
        rows.append(["feedback", note.household, "", "", "", "", "", "", *blank, note.body, ""])
    if event.reply_to:
        rows.append(["reply address", "", "", "", "", "", "", "", *blank, "", event.reply_to])
    out = io.StringIO()
    csv.writer(out).writerows([_safe(cell) for cell in row] for row in rows)
    return out.getvalue().encode("utf-8-sig")


def details_copy(event_id: int) -> Attachment:
    return Attachment(f"event-{event_id}-details.csv", "text/csv", details_csv(event_id))


def picture_copy(event_id: int) -> Attachment:
    picture = EventPicture.objects.filter(event_id=event_id).values_list("picture", flat=True).get()
    return Attachment(f"event-{event_id}-picture.jpg", "image/jpeg", bytes(picture))


# ---- The removal of one item, inside its event's transaction. False: it changed since its notice, and stays ----


def _remove_town(item: Candidate, sent: datetime.datetime) -> bool:
    if Event.objects.filter(town=item.town).exists():
        return False
    TownPicture.objects.filter(town=item.town).delete()
    return True


def _forget_address(event_id: int) -> None:
    Event.objects.filter(pk=event_id).update(reply_to=None, reply_to_confirmed=None, reply_to_code=None, email_replies=False)


def _forget_details(item: Candidate, sent: datetime.datetime) -> bool:
    if Reply.objects.filter(event_id=item.event, updated_at__gt=sent).exists() or Feedback.objects.filter(event_id=item.event, created_at__gt=sent).exists():
        return False
    # An update, not a save: the reply's date stays the day the household last changed it.
    Reply.objects.filter(event_id=item.event).update(names="", food_note="", other_detail="")
    Answer.objects.filter(reply__event_id=item.event).delete()
    Feedback.objects.filter(event_id=item.event).delete()
    _forget_address(item.event)
    return True


def _remove_picture(item: Candidate, sent: datetime.datetime) -> bool:
    removed, _ = EventPicture.objects.filter(event_id=item.event, changed_at__lte=sent).delete()
    return bool(removed)


@dataclass(frozen=True)
class StepRule:
    step: Step
    find: Callable[[list[Event]], list[Candidate]]
    # The copy that goes in the notice. None for town pictures: they are public map tiles from NASA and the USGS, not
    # the host's, and `/host/map` fetches them again when a host saves the town.
    copy: Callable[[Candidate], Attachment] | None
    remove: Callable[[Candidate, datetime.datetime], bool]
    # The table to rewrite after a removal (`VACUUM FULL`): Postgres does not give the space back at a delete.
    table: str | None


# The steps, in their order: what goes first when the database is over the line.
STEPS = (
    StepRule(Step.TOWNS, _unused_towns, None, _remove_town, TownPicture._meta.db_table),
    StepRule(Step.DETAILS, _details, lambda item: details_copy(item.event), _forget_details, None),
    StepRule(Step.PICTURES, _pictures, lambda item: picture_copy(item.event), _remove_picture, EventPicture._meta.db_table),
)
RULE = {rule.step: rule for rule in STEPS}


# ---- The plan ----


def clock() -> datetime.datetime:
    """The database's clock: the job's one clock for the plan, a notice's date, and its 7 days, wherever it runs (the
    daily call, or `--apply` on a developer's machine whose clock may be off)."""
    with connection.cursor() as cursor:
        cursor.execute("SELECT now()")
        return cursor.fetchone()[0]


def measure() -> Measured:
    """The whole database, as the quota counts it, and the tables of the schema this connection uses."""
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT current_schema(), pg_database_size(current_database()), "
            "(SELECT coalesce(sum(pg_total_relation_size(c.oid)), 0) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace "
            "WHERE n.nspname = current_schema() AND c.relkind IN ('r', 'm'))"
        )
        name, database, schema = cursor.fetchone()
    return Measured(int(database), int(schema), name)


def choose(candidates: list[Candidate], rules: Rules, measured: Measured, now: datetime.datetime) -> Plan:
    """Today's plan. Under the line: the details of due events, in `after-90-days` only. Over it: the steps in order,
    item by item, until the bytes of the items bring the size under the line."""
    items, freed = [], 0
    for rule in STEPS:
        for one in (candidate for candidate in candidates if candidate.step is rule.step):
            if rule.step is Step.DETAILS and rules.forget == "after-90-days":
                why = Why.DUE
            elif measured.database - freed >= rules.line:
                why = Why.FULL
            else:
                continue
            items.append(Item(one, why))
            freed += one.size
    return Plan(rules, measured, now, tuple(items))


def plan(rules: Rules, measured: Measured, now: datetime.datetime) -> Plan:
    events = due_events(rules, now)
    return choose([candidate for rule in STEPS for candidate in rule.find(events)], rules, measured, now)


def standings(today: Plan) -> list[Standing]:
    sent = {(row.step, row.event_id, row.town): row.sent_at for row in CleanupNotice.objects.all()}

    def holding(item: Item) -> datetime.datetime | None:
        moment = sent.get(item.what.key)
        return moment if moment and (item.what.changed is None or item.what.changed <= moment) else None

    return [Standing(item, holding(item)) for item in today.items]


# ---- Words for the admin: never a name, a note, an answer, an address, or a code ----


def size_words(size: int) -> str:
    return f"{size / MB:.1f} MB" if size >= MB else f"{-(-size // 1024)} KB"


def sizes(today: Plan, mode: str) -> list[str]:
    rules, measured = today.rules, today.measured
    return [
        f"Schema: {measured.name}.",
        f"Database: {measured.database / MB:.1f} MB of {rules.limit_mb} MB ({measured.database * 100 // (rules.limit_mb * MB)}%). The line: {rules.line / MB:.1f} MB ({rules.at_percent}%).",
        f"This site's schema: {measured.schema / MB:.1f} MB.",
        f"Mode: {mode}. Forget details: {rules.forget}.",
    ]


def item_lines(items: list[Item]) -> list[str]:
    lines = []
    town_items = [item for item in items if item.what.step is Step.TOWNS]
    if town_items:
        count, size = sum(item.what.count for item in town_items), sum(item.what.size for item in town_items)
        lines.append(f"Town pictures that no event names: {_plural(len(town_items), 'town', 'towns')}, {_plural(count, 'picture', 'pictures')}, {size_words(size)} (full). No copy: they are public map tiles, fetched again when a host saves the town.")
    for item in items:
        what = item.what
        if what.step is Step.DETAILS:
            lines.append(f"Event {what.event}, last day {what.last_day}: the details of {what.holds} ({item.why}).")
        elif what.step is Step.PICTURES:
            lines.append(f"Event {what.event}, last day {what.last_day}: its own picture, {size_words(what.size)} ({item.why}).")
    return lines


def plan_counts(today: Plan) -> str:
    return ", ".join(f"{rule.step} {sum(1 for item in today.items if item.what.step is rule.step)}" for rule in STEPS)


def _log(line: str) -> None:
    sys.stderr.write(line + "\n")


def _day(moment: datetime.datetime) -> datetime.date:
    """The date in the site's zone (`TIME_ZONE`), the one the notice names."""
    return timezone.localdate(moment)


def goes_on(sent: datetime.datetime) -> datetime.date:
    """The first date an item may go: 7 calendar days after its notice, as the notice says."""
    return _day(sent) + datetime.timedelta(days=NOTICE_DAYS)


def _report(subject: str, lines: list[str]) -> None:
    """One email to the admin, with no attachment. A full day, or no mail, leaves the log line only."""
    if not mail.ready():
        return
    if isinstance(mail_limits.count(None, mail_limits.Kind.REPORT), mail_limits.Full):
        return
    mail.send(subject, "\n\n".join(lines) + "\n")


# ---- The two parts of a day's work in `on`: warn, then remove ----


def in_parts(copies: list[Attachment]) -> list[list[Attachment]]:
    parts: list[list[Attachment]] = [[]]
    for copy in copies:
        if parts[-1] and sum(len(one.data) for one in parts[-1]) + len(copy.data) > ATTACHED_BYTES:
            parts.append([])
        parts[-1].append(copy)
    return parts


def warn(today: Plan, items: list[Item], mode: str) -> list[Item]:
    """Send one notice, with the copies, for the items that have none. Its rows are written only when every email of it
    went. Returns the items noticed. One too large to attach is named in the email, gets no notice, and is never
    removed."""
    if not items:
        return []
    if not mail.ready():
        _log("cleanup: no notice: the site has no mail account")
        return []
    copies = [(item, RULE[item.what.step].copy(item.what) if RULE[item.what.step].copy else None) for item in items]
    too_large = [item for item, copy in copies if copy and len(copy.data) > ATTACHED_BYTES]
    going = [(item, copy) for item, copy in copies if item not in too_large]
    parts = in_parts([copy for _, copy in going if copy])
    if isinstance(mail_limits.count(None, mail_limits.Kind.NOTICE, emails=len(parts)), mail_limits.Full):
        _log("cleanup: no notice: the site's mail of the day is full")
        return []
    day = goes_on(today.now)
    # With only items too large to attach, the email still goes: it is how the admin learns what blocks the cleanup.
    subject = f"Cleanup on or after {day}" if going else "Cleanup: too large to attach"
    lines = ["\n".join(sizes(today, mode))]
    if going:
        lines = [
            f"The daily cleanup removes what is listed below, on its first run on or after {day}. The copies are attached: keep them if you want them.",
            *lines,
            "What goes:\n" + "\n".join(item_lines([item for item, _ in going])),
        ]
    if too_large:
        lines.append("Too large to attach, so it is not removed:\n" + "\n".join(item_lines(too_large)))
    if not today.under_after(sum(item.what.size for item, _ in going)):
        lines.append(STILL_OVER)
    for number, part in enumerate(parts, 1):
        of = f", part {number} of {len(parts)}" if len(parts) > 1 else ""
        holds = f"This email holds: {', '.join(copy.name for copy in part)}." if part else "This email holds no copy."
        if mail.send(f"{subject}{of}","\n\n".join([*lines, holds]) + "\n", attachments=tuple(part)):
            _log("cleanup: no notice: an email of it did not go")
            return []
    with transaction.atomic():
        for item, _ in going:
            CleanupNotice.objects.update_or_create(step=item.what.step.value, event_id=item.what.event, town=item.what.town, defaults={"why": item.why.value, "sent_at": today.now})
    return [item for item, _ in going]


def remove(ready: list[Standing]) -> list[Item]:
    """Remove the items whose day has come, in the order of the plan. The plan already stops at the item that brings the
    size under the line, and a notice for an item outside it has lapsed. One event (or one town) at a time, all or
    nothing."""
    groups: dict[tuple, list[Standing]] = {}
    for standing in ready:
        groups.setdefault((standing.item.what.event, standing.item.what.town if standing.item.what.event is None else ""), []).append(standing)
    removed = []
    for (event, _), group in groups.items():
        try:
            with transaction.atomic():
                if event is not None:
                    # The lock that a reply's save takes too: no reply changes while its event's details go.
                    Event.objects.select_for_update().filter(pk=event).first()
                done = [standing.item for standing in group if RULE[standing.item.what.step].remove(standing.item.what, standing.sent)]
                for item in done:
                    CleanupNotice.objects.filter(step=item.what.step.value, event_id=item.what.event, town=item.what.town).delete()
        except Exception as err:  # noqa: BLE001 (one event that fails stays as it was, and the next one goes on)
            _log(f"cleanup: not removed: {type(err).__name__}")
            continue
        removed += done
    return removed


def vacuum(tables: list[str]) -> None:
    with connection.cursor() as cursor:
        for table in tables:
            cursor.execute(f"VACUUM FULL {connection.ops.quote_name(table)}")


def vacuum_or_log(tables: list[str]) -> list[str]:
    """`VACUUM FULL` each table, and log each one Postgres skips, or a failure. Postgres skips a table that this login
    may not vacuum with only a warning, not an error, so without this the log would say nothing. Returns the tables it
    vacuumed."""
    warnings: list[str] = []

    def hear(notice) -> None:
        if notice.severity_nonlocalized == "WARNING":
            warnings.append(notice.message_primary)

    done = []
    connection.ensure_connection()
    connection.connection.add_notice_handler(hear)
    try:
        for table in tables:
            heard = len(warnings)
            vacuum([table])
            if len(warnings) == heard:
                done.append(table)
    except DatabaseError as err:
        _log(f"cleanup: no vacuum: {type(err).__name__}")
        return []
    finally:
        connection.connection.remove_notice_handler(hear)
        for warning in warnings:
            _log(f"cleanup: no vacuum: {warning}")
    return done


def space_held() -> bool:
    """True when the picture tables hold clearly more than their pictures: rows that a removal's vacuum kept while an
    open snapshot held them, or the room a replaced picture left. It only reads, so it takes no lock that blocks the
    guest page."""
    live = sum(model.objects.aggregate(size=Sum(_octets()))["size"] or 0 for model in (TownPicture, EventPicture))
    with connection.cursor() as cursor:
        cursor.execute("SELECT sum(pg_total_relation_size(name::regclass)) FROM unnest(%s::text[]) AS name", [[TownPicture._meta.db_table, EventPicture._meta.db_table]])
        (total,) = cursor.fetchone()
    # A table holds about 4 to 5% more than its pictures' bytes for storage alone (measured on Postgres 17 with ten
    # pictures of 4 MB, and with 160 of 60 KB), so less than a tenth, or less than 1 MB, is not worth the lock.
    return int(total) - live >= max(MB, live // 10)


def reclaim(measured: Measured) -> Measured:
    """The size to plan from again, on an `on` day over the line whose plan removes items for the space, or whose
    picture tables hold space: vacuum the picture tables, then measure again. A removal's own vacuum keeps the removed
    rows while a snapshot from before the removal is still open, and both sites' daily calls run at the same minute on
    one database. It assumes that a day later such a snapshot is closed. If one is still open, the plan holds more than it needs, and still nothing goes without its
    notice and its 7 days."""
    return measure() if vacuum_or_log([rule.table for rule in STEPS if rule.table]) else measured


@dataclass(frozen=True)
class Outcome:
    noticed: tuple[Item, ...] = ()
    removed: tuple[Item, ...] = ()
    summary: str = ""


def rules() -> Rules:
    return Rules(**settings.CLEANUP)


def run(*, act: bool | None = None, measured: Measured | None = None) -> Outcome:
    """Today's work. `act`: True does it as `on` does, whatever the setting (the hand-run command's `--apply`)."""
    chosen = rules()
    now = clock()
    measured = measured or measure()
    if chosen.wrong:
        summary = f"cleanup: a setting is wrong: {', '.join(chosen.wrong)}; nothing changes today"
        _log(summary)
        _report("Cleanup: a setting is wrong", [f"A setting of the daily cleanup is wrong: {', '.join(chosen.wrong)}. Nothing changes until it is set right, or unset."])
        return Outcome(summary=summary)
    acting = chosen.mode == "on" if act is None else act
    today = plan(chosen, measured, now)
    # `VACUUM FULL` locks the picture tables, and so the guest page: only when the plan removes items for the space, or
    # the tables hold space that a vacuum gives back (one that an open snapshot held back after yesterday's removal).
    if acting and (any(item.why is Why.FULL for item in today.items) or (today.over and space_held())):
        measured = reclaim(measured)
        today = plan(chosen, measured, now)
    mode = "on" if acting else "watch"
    if mode != chosen.mode:
        mode += f" (run by hand; CLEANUP is {chosen.mode})"

    def summary(noticed: list[Item], removed: list[Item]) -> str:
        line = f"cleanup: {mode}: database {measured.database / MB:.1f} MB, line {chosen.line / MB:.1f} MB, schema {measured.schema / MB:.1f} MB; plan: {plan_counts(today)}; noticed {len(noticed)}, removed {len(removed)}"
        _log(line)
        return line

    planned = {item.what.key for item in today.items}
    # A notice for an item that is not in today's plan lapses, in both modes: under the line, every `full` one. A new
    # one goes with a new copy if the item comes back. Only a row goes, and a missing row can never cause a removal.
    for row in CleanupNotice.objects.all():
        if (row.step, row.event_id, row.town) not in planned:
            row.delete()
    if not acting:
        line = summary([], [])
        if today.over:
            lines = ["\n".join(sizes(today, mode)), "Watch only lists what the job would do: it sends no notice and removes nothing.", "The plan:\n" + ("\n".join(item_lines(list(today.items))) or "Nothing.")]
            if not today.under_after(sum(item.what.size for item in today.items)):
                lines.append(STILL_OVER)
            _report("Cleanup: the database is over the line", lines)
        return Outcome(summary=line)
    standing = standings(today)
    removed = remove([one for one in standing if one.ready(now)])
    tables = [rule.table for rule in STEPS if rule.table and any(item.what.step is rule.step for item in removed)]
    if tables:
        vacuum_or_log(tables)
    noticed = warn(today, [one.item for one in standing if one.sent is None], mode)
    line = summary(noticed, removed)
    if removed:
        lines = ["\n".join(sizes(today, mode)), "Removed today:\n" + "\n".join(item_lines(removed))]
        if not today.under_after(sum(item.what.size for item in removed)):
            lines.append(STILL_OVER)
        _report("Cleanup: what went today", lines)
    return Outcome(tuple(noticed), tuple(removed), line)


def preview(measured: Measured) -> list[str]:
    """Today's plan, with each item's notice and its day, for the hand-run command. It changes nothing."""
    chosen = rules()
    if chosen.wrong:
        return [f"A setting is wrong: {', '.join(chosen.wrong)}. The job changes nothing until it is set right."]
    today = plan(chosen, measured, clock())
    lines = sizes(today, chosen.mode)[1:]
    for one in standings(today):
        what = one.item.what
        where = f"town {what.town}" if what.step is Step.TOWNS else f"event {what.event}  last day {what.last_day}"
        if one.sent:
            notice = f"notice sent {_day(one.sent)}, goes on or after {goes_on(one.sent)}"
        else:
            notice = "no notice yet"
        lines.append(f"{what.step.value:<10}{where}  {one.item.why}  {what.holds}, {size_words(what.size)}  {notice}")
    return lines if today.items else [*lines, "The plan is empty."]
