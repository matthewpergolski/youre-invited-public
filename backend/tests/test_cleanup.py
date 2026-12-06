"""The daily job's cleanup: it measures the space, warns the admin by email with copies, and removes 7 days later what
no one needs, oldest first. It never removes an event's record. `watch` only says what it would do.

The sizes are made up (a `Measured` passed in), so a small test database can stand over the line."""

import contextlib
import csv
import datetime
import email
import email.policy
import io
import os
import tempfile
import threading
import time
from pathlib import Path
from unittest import mock

from django.core.management import CommandError, call_command
from django.db import DatabaseError, connection, transaction
from django.test import Client, SimpleTestCase, TransactionTestCase, override_settings

from config import env
from events import cleanup, mail_limits
from events.cleanup import MB, Measured
from events.models import (
    Answer,
    CleanupNotice,
    Dish,
    Event,
    EventPicture,
    Feedback,
    Question,
    Reply,
    SiteMail,
    TownPicture,
)

from .test_access import CODE, NOW, AtAKnownTime, a_supper
from .test_host import HOST, a_host
from .test_mail import ACCOUNT
from .test_your_invitations import listed, opens

LINE = 375 * MB
OVER = Measured(database=400 * MB, schema=16 * MB, name="invites_test")
UNDER = Measured(database=30 * MB, schema=16 * MB, name="invites_test")
# The made-up event's last day is 2031-10-04, in Chicago. Noon there on 2032-01-02 is 90 days on: it is due.
DUE = datetime.datetime(2032, 1, 2, 18, 0, tzinfo=datetime.UTC)
A_DAY = datetime.timedelta(days=1)
UNUSED_TOWN = "1234567"
NAMED_TOWN = "7654321"
# What a guest or the host typed in the made-up event: none of it may be in the body of an email.
# The job's own clock reads Postgres. The tests set it, as they set `invitation.now`; one test reads the real one.
DATABASE_CLOCK = cleanup.clock
RECLAIM = cleanup.reclaim
PRIVATE = ("Birch", "Cedar", "Karl and Ute", "no nuts", "Lemonade", "yes please", "Lovely evening", "alder@example.com", "Harvest Supper", CODE)


def rules(**change) -> dict:
    return {"mode": "on", "forget": "after-90-days", "at_percent": 75, "limit_mb": 500, "keep": frozenset(), "wrong": (), **change}


def a_picture(size: int, seed: int) -> bytes:
    """Bytes that stand for a JPEG. A real one is not needed: the job copies and removes it, and never reads it."""
    return b"\xff\xd8" + bytes((seed * 31 + n * 7) % 256 for n in range(size - 2))


def a_dinner(**change) -> Event:
    """The made-up event, with replies, an answer to the host's own question, a feedback note, the host's reply address,
    its own picture, and a town of its own."""
    event = a_supper(town=NAMED_TOWN, town_says="Maple Grove, Minnesota", email_replies=True, reply_to="alder@example.com", reply_to_confirmed=NOW, **change)
    salad, pie = Dish.objects.get(event=event, key="salad"), Dish.objects.get(event=event, key="pumpkin pie")
    birch = Reply.objects.create(event=event, household="Birch", household_key="birch", coming=True, headcount=2, names="Karl and Ute", food_note="no nuts", other=True, other_detail="Lemonade")
    birch.dishes.set([salad, pie])
    Reply.objects.create(event=event, household="Cedar", household_key="cedar", coming=False)
    ride = Question.objects.create(event=event, key="q-ride", words="Need a ride?", kind=Question.TEXT, place=6)
    Answer.objects.create(reply=birch, question=ride, value="yes please")
    Feedback.objects.create(event=event, body="Lovely evening", from_host=False, household="Birch", version="1", size="phone", browser="made-up")
    EventPicture.objects.create(event=event, picture=a_picture(1000, event.pk), mark="m", width=10, height=10)
    return event


def town_pictures(town: str, size: int = 1000, count: int = 2):
    TownPicture.objects.bulk_create(TownPicture(town=town, size="s", level=level, picture=a_picture(size, level)) for level in range(count))


def record(event: Event) -> dict:
    """What always stays: the event, its menu and form, and each household's name, answer, headcount, and dishes."""
    event = Event.objects.get(pk=event.pk)
    return {
        "event": (event.name, event.last_day, event.place_line, event.host_household),
        "menu": list(Dish.objects.filter(event=event).values_list("key", "label", "place")),
        "form": list(Question.objects.filter(event=event).values_list("key", "words", "asked")),
        "replies": [(reply.household, reply.coming, reply.headcount, sorted(dish.key for dish in reply.dishes.all()), reply.other) for reply in Reply.objects.filter(event=event)],
    }


def details(event: Event) -> dict:
    event = Event.objects.get(pk=event.pk)
    return {
        "replies": list(Reply.objects.filter(event=event).values_list("names", "food_note", "other_detail")),
        "answers": Answer.objects.filter(reply__event=event).count(),
        "feedback": Feedback.objects.filter(event=event).count(),
        "address": (event.reply_to, event.reply_to_confirmed is not None, event.email_replies),
    }


FORGOTTEN = {"replies": [("", "", ""), ("", "", "")], "answers": 0, "feedback": 0, "address": (None, False, False)}


def vacuumed(spy: mock.Mock) -> list[str]:
    """The tables a `vacuum` spy rewrote, in order, however its calls split them."""
    return [table for call in spy.call_args_list for table in call.args[0]]


class Mailbox:
    """The mail stand-in's folder: each email the site sends lands here as a file."""

    def __init__(self, test):
        folder = tempfile.TemporaryDirectory()
        test.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)

    def emails(self) -> list[email.message.EmailMessage]:
        return [email.message_from_bytes(path.read_bytes(), policy=email.policy.default) for path in sorted(self.folder.glob("*.eml"))]

    def refuse(self, refuses: bool = True):
        flag = self.folder / "refuses"
        flag.touch() if refuses else flag.unlink(missing_ok=True)


def body(message) -> str:
    return message.get_body(("plain",)).get_content()


def attached(message) -> dict[str, bytes]:
    return {part.get_filename(): part.get_payload(decode=True) for part in message.iter_attachments()}


class CleanupTest(AtAKnownTime):
    def setUp(self):
        super().setUp()
        self.mailbox = Mailbox(self)
        settings = override_settings(INVITE_CODE=CODE, HOST_CODE=HOST, MAIL=ACCOUNT, SITE="next", MAIL_STAND_IN=str(self.mailbox.folder), CLEANUP=rules())
        settings.enable()
        self.addCleanup(settings.disable)
        errors = contextlib.redirect_stderr(io.StringIO())
        self.log = errors.__enter__()
        self.addCleanup(errors.__exit__, None, None, None)
        # These sizes are made up, and VACUUM cannot run inside a test's transaction: `HeldBackVacuumTest` runs the real one.
        reclaim = mock.patch("events.cleanup.reclaim", side_effect=lambda measured: measured)
        self.reclaim = reclaim.start()
        self.addCleanup(reclaim.stop)
        # The tables' files still hold the rows of the tests rolled back before this one: `SpaceHeldTest` reads the real space.
        held = mock.patch("events.cleanup.space_held", return_value=False)
        self.space_held = held.start()
        self.addCleanup(held.stop)

    def at(self, moment):
        super().at(moment)
        patch = mock.patch("events.cleanup.clock", return_value=moment)
        patch.start()
        self.addCleanup(patch.stop)

    def run_at(self, moment, measured=OVER, **change):
        self.at(moment)
        with override_settings(CLEANUP=rules(**change)):
            return cleanup.run(measured=measured)

    def notices(self) -> set[tuple]:
        return set(CleanupNotice.objects.values_list("step", "event_id", "town", "why"))


class WatchTest(CleanupTest):
    def test_watch_changes_nothing_writes_no_notice_and_emails_its_counts_over_the_line(self):
        dinner = a_dinner()
        town_pictures(UNUSED_TOWN)
        before = (record(dinner), details(dinner), TownPicture.objects.count(), EventPicture.objects.count())
        for day in range(10):
            self.run_at(DUE + day * A_DAY, mode="watch")
        self.assertEqual((record(dinner), details(dinner), TownPicture.objects.count(), EventPicture.objects.count()), before)
        self.assertFalse(CleanupNotice.objects.exists())
        sent = self.mailbox.emails()
        self.assertEqual(len(sent), 10)
        self.assertEqual(attached(sent[0]), {})
        said = body(sent[0])
        self.assertIn("Mode: watch.", said)
        self.assertIn("Town pictures that no event names: 1 town, 2 pictures", said)
        self.assertIn(f"Event {dinner.pk}, last day 2031-10-04: the details of 2 replies, 1 answer, 1 feedback note, and the reply address (due).", said)
        self.assertIn(f"Event {dinner.pk}, last day 2031-10-04: its own picture", said)
        for words in PRIVATE:
            self.assertNotIn(words, said)
        self.assertIn("cleanup: watch: database 400.0 MB, line 375.0 MB, schema 16.0 MB; plan: towns 1, details 1, pictures 1; noticed 0, removed 0", self.log.getvalue())

    def test_watch_under_the_line_logs_its_plan_and_sends_no_email(self):
        dinner = a_dinner()
        self.run_at(DUE, measured=UNDER, mode="watch")
        self.assertEqual(self.mailbox.emails(), [])
        self.assertFalse(CleanupNotice.objects.exists())
        self.assertNotEqual(details(dinner), FORGOTTEN)
        self.assertIn("cleanup: watch: database 30.0 MB, line 375.0 MB, schema 16.0 MB; plan: towns 0, details 1, pictures 0; noticed 0, removed 0", self.log.getvalue())

    def test_watch_runs_no_vacuum(self):
        a_dinner()
        with mock.patch("events.cleanup.vacuum") as vacuum:
            for day in (0, 7, 14):
                self.run_at(DUE + day * A_DAY, mode="watch")
        vacuum.assert_not_called()


class WarnThenRemoveTest(CleanupTest):
    def test_the_first_run_over_the_line_sends_a_notice_with_the_copies_and_removes_nothing(self):
        dinner = a_dinner()
        town_pictures(UNUSED_TOWN)
        before = (details(dinner), TownPicture.objects.count(), EventPicture.objects.count())
        self.run_at(DUE)
        self.assertEqual((details(dinner), TownPicture.objects.count(), EventPicture.objects.count()), before)
        self.assertEqual(self.notices(), {("towns", None, UNUSED_TOWN, "full"), ("details", dinner.pk, "", "due"), ("pictures", dinner.pk, "", "full")})
        (notice,) = self.mailbox.emails()
        said = body(notice)
        for words in PRIVATE:
            self.assertNotIn(words, said)
            self.assertNotIn(words, notice["Subject"])
        self.assertIn("invites_test", said)
        self.assertIn("on or after 2032-01-09", said)
        copies = attached(notice)
        self.assertEqual(set(copies), {f"event-{dinner.pk}-details.csv", f"event-{dinner.pk}-picture.jpg"})
        self.assertEqual(copies[f"event-{dinner.pk}-picture.jpg"], a_picture(1000, dinner.pk))
        rows = list(csv.reader(io.StringIO(copies[f"event-{dinner.pk}-details.csv"].decode("utf-8-sig"))))
        self.assertEqual(rows[0], ["kind", "household", "coming", "headcount", "names", "dishes", "other", "food note", "Need a ride?", "note", "address"])
        self.assertEqual(rows[1], ["reply", "Birch", "yes", "2", "Karl and Ute", "Pumpkin pie, Salad", "Lemonade", "no nuts", "yes please", "", ""])
        self.assertEqual(rows[2][:4], ["reply", "Cedar", "no", "0"])
        self.assertEqual(rows[3], ["feedback", "Birch", "", "", "", "", "", "", "", "Lovely evening", ""])
        self.assertEqual(rows[4], ["reply address", "", "", "", "", "", "", "", "", "", "alder@example.com"])

    def test_a_cell_that_starts_like_a_formula_comes_back_as_text_in_the_copy(self):
        dinner = a_dinner()
        Reply.objects.filter(household="Birch").update(names='=HYPERLINK("x")', food_note="+1", other_detail="@here")
        Feedback.objects.filter(event=dinner).update(body="-2+3")
        self.run_at(DUE, measured=UNDER)
        (notice,) = self.mailbox.emails()
        rows = list(csv.reader(io.StringIO(attached(notice)[f"event-{dinner.pk}-details.csv"].decode("utf-8-sig"))))
        self.assertEqual(rows[1][:8], ["reply", "Birch", "yes", "2", "'=HYPERLINK(\"x\")", "Pumpkin pie, Salad", "'@here", "'+1"])
        self.assertEqual(rows[3][9], "'-2+3")

    def test_with_no_food_the_copy_still_holds_the_stored_food_note_and_other_because_the_job_erases_them_after(self):
        dinner = a_dinner(meal=Event.NO_FOOD)
        self.run_at(DUE, measured=UNDER)
        (notice,) = self.mailbox.emails()
        rows = list(csv.reader(io.StringIO(attached(notice)[f"event-{dinner.pk}-details.csv"].decode("utf-8-sig"))))
        self.assertEqual(rows[1][5:8], ["Pumpkin pie, Salad", "Lemonade", "no nuts"])

    def test_day_6_removes_nothing_and_day_7_removes_in_order_then_reports_once(self):
        dinner = a_dinner()
        town_pictures(UNUSED_TOWN)
        town_pictures(NAMED_TOWN)
        kept = record(dinner)
        self.run_at(DUE)
        self.run_at(DUE + 6 * A_DAY)
        self.assertEqual(TownPicture.objects.filter(town=UNUSED_TOWN).count(), 2)
        self.assertEqual(len(self.mailbox.emails()), 1)
        with mock.patch("events.cleanup.vacuum") as vacuum:
            self.run_at(DUE + 7 * A_DAY)
        self.assertEqual(details(dinner), FORGOTTEN)
        self.assertFalse(TownPicture.objects.filter(town=UNUSED_TOWN).exists())
        self.assertEqual(TownPicture.objects.filter(town=NAMED_TOWN).count(), 2)
        self.assertFalse(EventPicture.objects.exists())
        self.assertEqual(record(dinner), kept)
        self.assertFalse(CleanupNotice.objects.exists())
        self.assertEqual(vacuumed(vacuum), ["events_townpicture", "events_eventpicture"])
        report = self.mailbox.emails()[-1]
        self.assertEqual(len(self.mailbox.emails()), 2)
        self.assertEqual(attached(report), {})
        said = body(report)
        self.assertLess(said.index("Town pictures"), said.index("the details of"))
        self.assertLess(said.index("the details of"), said.index("its own picture"))
        self.assertIn("Removed today", said)
        for words in PRIVATE:
            self.assertNotIn(words, said)

    def test_a_run_a_few_seconds_early_on_the_day_the_notice_names_still_removes(self):
        dinner = a_dinner()
        self.run_at(DUE, measured=UNDER)
        self.assertIn("on or after 2032-01-09", body(self.mailbox.emails()[0]))
        self.run_at(datetime.datetime(2032, 1, 8, 23, 59, 59, tzinfo=datetime.UTC), measured=UNDER)
        self.assertNotEqual(details(dinner), FORGOTTEN)
        self.run_at(DUE + 7 * A_DAY - datetime.timedelta(seconds=5), measured=UNDER)
        self.assertEqual(details(dinner), FORGOTTEN)

    def test_under_the_line_before_day_7_the_full_notices_lapse_and_nothing_is_removed(self):
        dinner = a_dinner()
        town_pictures(UNUSED_TOWN)
        self.run_at(DUE)
        self.run_at(DUE + 3 * A_DAY, measured=UNDER)
        self.assertEqual(self.notices(), {("details", dinner.pk, "", "due")})
        self.run_at(DUE + 8 * A_DAY, measured=UNDER)
        self.assertEqual(TownPicture.objects.count(), 2)
        self.assertEqual(EventPicture.objects.count(), 1)
        self.assertEqual(details(dinner), FORGOTTEN)

    def test_a_watch_day_under_the_line_lapses_the_full_notices_so_a_later_on_day_warns_again(self):
        dinner = a_dinner()
        town_pictures(UNUSED_TOWN)
        self.run_at(DUE, forget="when-full")
        self.assertEqual({why for *_, why in self.notices()}, {"full"})
        self.run_at(DUE + 3 * A_DAY, measured=UNDER, mode="watch", forget="when-full")
        before = (details(dinner), TownPicture.objects.count(), EventPicture.objects.count())
        with mock.patch("events.cleanup.vacuum"):
            self.run_at(DUE + 8 * A_DAY, forget="when-full")
        self.assertEqual((details(dinner), TownPicture.objects.count(), EventPicture.objects.count()), before)
        sent = self.mailbox.emails()
        self.assertEqual(len(sent), 2)
        self.assertIn("on or after 2032-01-17", sent[-1]["Subject"])
        self.assertEqual(set(CleanupNotice.objects.values_list("sent_at", flat=True)), {DUE + 8 * A_DAY})

    def test_over_the_line_it_stops_at_the_first_item_that_brings_the_size_under(self):
        a_dinner(last_day=datetime.date(2031, 10, 4))
        town_pictures(UNUSED_TOWN, size=1000)
        town_pictures("2345678", size=1000)
        # 1,000 bytes over the line: the first town's 2,000 bytes bring it under, and the second town is not needed.
        just_over = Measured(database=LINE + 1000, schema=MB, name="invites_test")
        self.run_at(DUE, measured=just_over, forget="when-full")
        self.assertEqual(self.notices(), {("towns", None, UNUSED_TOWN, "full")})
        with mock.patch("events.cleanup.vacuum"):
            self.run_at(DUE + 7 * A_DAY, measured=just_over, forget="when-full")
        self.assertEqual(set(TownPicture.objects.values_list("town", flat=True)), {"2345678"})
        self.assertEqual(EventPicture.objects.count(), 1)

    def test_only_an_on_day_over_the_line_vacuums_before_it_plans(self):
        a_dinner()
        self.run_at(DUE, measured=UNDER)
        self.run_at(DUE, mode="watch")
        self.reclaim.assert_not_called()
        self.run_at(DUE)
        self.reclaim.assert_called_once_with(OVER)

    def test_over_the_line_with_no_full_item_and_no_space_held_it_does_not_vacuum(self):
        # `VACUUM FULL` locks the picture tables, and so the guest page. Here it can give nothing: the plan removes no
        # item for the space, as on each day the size stays over the line because of what the job may not delete.
        dinner = a_dinner()
        EventPicture.objects.all().delete()
        self.run_at(DUE)
        self.reclaim.assert_not_called()
        self.assertEqual(self.notices(), {("details", dinner.pk, "", "due")})

    def test_space_held_in_the_picture_tables_brings_the_vacuum_only_on_an_on_day_over_the_line(self):
        # As after a vacuum that an open snapshot held back: the plan has no full item, and the tables hold space.
        a_dinner()
        EventPicture.objects.all().delete()
        self.space_held.return_value = True
        self.run_at(DUE, measured=UNDER)
        self.run_at(DUE, mode="watch")
        self.reclaim.assert_not_called()
        self.run_at(DUE)
        self.reclaim.assert_called_once_with(OVER)

    def test_a_full_item_for_the_details_alone_brings_the_vacuum(self):
        dinner = a_dinner()
        EventPicture.objects.all().delete()
        self.run_at(DUE, forget="when-full")
        self.reclaim.assert_called_once_with(OVER)
        self.assertEqual(self.notices(), {("details", dinner.pk, "", "full")})

    def test_after_the_vacuum_it_plans_again_from_the_size_the_vacuum_left(self):
        dinner = a_dinner()
        self.reclaim.side_effect = lambda measured: UNDER
        self.run_at(DUE)
        self.reclaim.assert_called_once_with(OVER)
        self.assertEqual(self.notices(), {("details", dinner.pk, "", "due")})

    def test_the_vacuum_before_the_plan_rewrites_both_picture_tables(self):
        a_dinner()
        with mock.patch("events.cleanup.reclaim", RECLAIM), mock.patch("events.cleanup.vacuum") as vacuum:
            self.run_at(DUE)
        self.assertEqual(vacuumed(vacuum), [TownPicture._meta.db_table, EventPicture._meta.db_table])

    def test_when_the_vacuum_before_the_plan_fails_the_day_goes_on_with_its_first_measure(self):
        dinner = a_dinner()
        with mock.patch("events.cleanup.reclaim", RECLAIM), mock.patch("events.cleanup.vacuum", side_effect=DatabaseError):
            self.run_at(DUE)
        self.assertIn("cleanup: no vacuum: DatabaseError", self.log.getvalue())
        self.assertIn(("pictures", dinner.pk, "", "full"), self.notices())

    def test_a_vacuum_that_fails_after_a_removal_is_logged_and_the_day_goes_on(self):
        a_dinner()
        self.run_at(DUE)
        with mock.patch("events.cleanup.vacuum", side_effect=DatabaseError):
            self.run_at(DUE + 7 * A_DAY)
        self.assertFalse(EventPicture.objects.exists())
        self.assertIn("cleanup: no vacuum: DatabaseError", self.log.getvalue())
        self.assertIn("Removed today", body(self.mailbox.emails()[-1]))

    def test_a_warning_before_a_failed_vacuum_is_logged_too(self):
        towns, pictures = TownPicture._meta.db_table, EventPicture._meta.db_table

        def warn_then_fail(tables: list[str]) -> None:
            if tables != [towns]:
                raise DatabaseError
            with connection.cursor() as cursor:
                cursor.execute("DO $$ BEGIN RAISE WARNING 'skipping the town pictures'; END $$")

        with mock.patch("events.cleanup.vacuum", side_effect=warn_then_fail):
            self.assertEqual(cleanup.vacuum_or_log([towns, pictures]), [])
        self.assertIn("cleanup: no vacuum: skipping the town pictures", self.log.getvalue())
        self.assertIn("cleanup: no vacuum: DatabaseError", self.log.getvalue())

    def test_still_over_after_the_last_step_it_stops_and_says_so(self):
        a_dinner()
        self.run_at(DUE)
        with mock.patch("events.cleanup.vacuum"):
            self.run_at(DUE + 7 * A_DAY)
        said = body(self.mailbox.emails()[-1])
        self.assertIn("Still over the line after the last step.", said)
        self.assertIn("the other site's schema, the earlier schemas, and Umami", said)
        self.assertIn("This site's schema: 16.0 MB.", said)

    def test_a_second_run_changes_nothing_and_sends_nothing(self):
        dinner = a_dinner()
        self.run_at(DUE, measured=UNDER)
        self.run_at(DUE + A_DAY, measured=UNDER)
        self.assertEqual(len(self.mailbox.emails()), 1)
        self.run_at(DUE + 7 * A_DAY, measured=UNDER)
        after = (details(dinner), self.notices(), len(self.mailbox.emails()))
        self.run_at(DUE + 7 * A_DAY, measured=UNDER)
        self.run_at(DUE + 8 * A_DAY, measured=UNDER)
        self.assertEqual((details(dinner), self.notices(), len(self.mailbox.emails())), after)
        self.assertEqual(details(dinner), FORGOTTEN)


class DueTest(CleanupTest):
    def test_after_90_days_under_the_line_a_due_event_is_warned_with_its_copy_and_forgotten_7_days_on(self):
        dinner = a_dinner()
        self.run_at(DUE, measured=UNDER)
        (notice,) = self.mailbox.emails()
        self.assertEqual(set(attached(notice)), {f"event-{dinner.pk}-details.csv"})
        self.assertEqual(self.notices(), {("details", dinner.pk, "", "due")})
        self.run_at(DUE + 7 * A_DAY, measured=UNDER)
        self.assertEqual(details(dinner), FORGOTTEN)
        self.assertEqual(EventPicture.objects.count(), 1)

    def test_an_open_event_one_89_days_over_and_one_the_site_keeps_get_no_notice(self):
        a_dinner(guest_code="open", last_day=datetime.date(2032, 1, 10))
        a_dinner(guest_code="nearly", last_day=datetime.date(2031, 10, 5))
        kept = a_dinner(guest_code="kept", last_day=datetime.date(2031, 1, 1))
        self.run_at(DUE, keep=frozenset({kept.pk}))
        self.assertFalse(CleanupNotice.objects.filter(event__isnull=False).exists())
        self.assertEqual(details(kept)["feedback"], 1)
        self.assertEqual(EventPicture.objects.count(), 3)

    def test_a_kept_event_is_never_touched_even_over_the_line(self):
        kept = a_dinner()
        before = (record(kept), details(kept))
        for day in (0, 7, 14):
            self.run_at(DUE + day * A_DAY, keep=frozenset({kept.pk}))
        self.assertEqual((record(kept), details(kept), EventPicture.objects.count()), (*before, 1))
        self.assertFalse(CleanupNotice.objects.exists())

    def test_where_the_day_has_not_turned_yet_it_counts_as_the_day_before(self):
        dinner = a_dinner()
        # 03:00 UTC on 2032-01-02 is still the evening of 2032-01-01 in Chicago: 89 days.
        self.run_at(datetime.datetime(2032, 1, 2, 3, 0, tzinfo=datetime.UTC), measured=UNDER)
        self.assertFalse(CleanupNotice.objects.exists())
        self.run_at(datetime.datetime(2032, 1, 2, 7, 0, tzinfo=datetime.UTC), measured=UNDER)
        self.assertEqual(self.notices(), {("details", dinner.pk, "", "due")})

    def test_a_reply_saved_after_its_notice_keeps_the_details_and_a_new_notice_goes(self):
        dinner = a_dinner()
        self.run_at(DUE, measured=UNDER)
        self.at(DUE + 3 * A_DAY)
        with mock.patch("django.utils.timezone.now", return_value=DUE + 3 * A_DAY):
            Reply.objects.get(household="Cedar").save()
        self.run_at(DUE + 7 * A_DAY, measured=UNDER)
        self.assertNotEqual(details(dinner), FORGOTTEN)
        self.assertEqual(len(self.mailbox.emails()), 2)
        self.run_at(DUE + 13 * A_DAY, measured=UNDER)
        self.assertNotEqual(details(dinner), FORGOTTEN)
        self.run_at(DUE + 14 * A_DAY, measured=UNDER)
        self.assertEqual(details(dinner), FORGOTTEN)

    def test_when_full_keeps_the_details_while_the_space_is_fine(self):
        dinner = a_dinner()
        for day in (0, 7, 14):
            self.run_at(DUE + day * A_DAY, measured=UNDER, forget="when-full")
        self.assertNotEqual(details(dinner), FORGOTTEN)
        self.assertEqual(self.mailbox.emails(), [])


class NoCopyNoDeleteTest(CleanupTest):
    def assert_nothing_happened(self, dinner, before):
        self.assertEqual((details(dinner), EventPicture.objects.count(), TownPicture.objects.count()), before)
        self.assertFalse(CleanupNotice.objects.exists())

    def then_the_next_run_sends_the_notice(self, dinner):
        self.run_at(DUE + 9 * A_DAY)
        self.assertEqual(len(self.mailbox.emails()), 1)
        self.assertEqual(len(self.notices()), 3)

    def test_with_no_mail_account_nothing_is_removed_and_no_notice_is_written(self):
        dinner = a_dinner()
        town_pictures(UNUSED_TOWN)
        before = (details(dinner), 1, 2)
        with override_settings(MAIL=None):
            for day in (0, 7, 8):
                self.run_at(DUE + day * A_DAY)
        self.assert_nothing_happened(dinner, before)
        self.assertIn("cleanup: no notice: the site has no mail account", self.log.getvalue())
        self.then_the_next_run_sends_the_notice(dinner)

    def test_when_the_mail_server_refuses_nothing_is_removed_and_no_notice_is_written(self):
        dinner = a_dinner()
        town_pictures(UNUSED_TOWN)
        before = (details(dinner), 1, 2)
        self.mailbox.refuse()
        for day in (0, 7, 8):
            self.run_at(DUE + day * A_DAY)
        self.assert_nothing_happened(dinner, before)
        self.mailbox.refuse(False)
        self.then_the_next_run_sends_the_notice(dinner)

    def test_when_the_second_email_of_a_notice_fails_no_notice_is_written(self):
        dinner = a_dinner()
        second = a_dinner(guest_code="second")
        sent = []

        def first_only(account, message):
            if sent:
                raise OSError("the line dropped")
            sent.append(message)

        with mock.patch("events.cleanup.ATTACHED_BYTES", 1500), mock.patch("events.mail.deliver", first_only):
            self.run_at(DUE)
        self.assertEqual(len(sent), 1)
        self.assertFalse(CleanupNotice.objects.exists())
        self.run_at(DUE + 7 * A_DAY)
        self.assertNotEqual(details(dinner), FORGOTTEN)
        self.assertNotEqual(details(second), FORGOTTEN)

    def test_when_the_sites_day_is_full_nothing_is_removed_and_no_notice_is_written(self):
        dinner = a_dinner()
        town_pictures(UNUSED_TOWN)
        before = (details(dinner), 1, 2)
        SiteMail.objects.create(mail_day=DUE, mail_day_count=mail_limits.SITE_MAIL_A_DAY)
        self.run_at(DUE)
        self.assert_nothing_happened(dinner, before)
        self.assertEqual(self.mailbox.emails(), [])
        self.assertIn("cleanup: no notice: the site's mail of the day is full", self.log.getvalue())
        self.then_the_next_run_sends_the_notice(dinner)

    def test_copies_over_the_limit_go_in_two_emails_and_both_count_in_the_sites_day(self):
        dinner = a_dinner()
        second = a_dinner(guest_code="second")
        with mock.patch("events.cleanup.ATTACHED_BYTES", 1500):
            self.run_at(DUE)
        sent = self.mailbox.emails()
        self.assertGreater(len(sent), 1)
        for number, message in enumerate(sent, 1):
            self.assertIn(f"part {number} of {len(sent)}", message["Subject"])
            self.assertLessEqual(sum(map(len, attached(message).values())), 1500)
        self.assertEqual(sorted(name for message in sent for name in attached(message)), sorted(f"event-{pk}-{what}" for pk in (dinner.pk, second.pk) for what in ("details.csv", "picture.jpg")))
        self.assertEqual(SiteMail.objects.get().mail_day_count, len(sent))
        self.assertEqual(len(self.notices()), 4)

    def test_an_item_too_large_to_attach_gets_no_notice_and_is_never_removed(self):
        dinner = a_dinner()
        EventPicture.objects.filter(event=dinner).update(picture=a_picture(3000, 1))
        with mock.patch("events.cleanup.ATTACHED_BYTES", 2000), mock.patch("events.cleanup.vacuum"):
            for day in (0, 7, 14):
                self.run_at(DUE + day * A_DAY)
        self.assertEqual(EventPicture.objects.count(), 1)
        self.assertIn("Too large to attach, so it is not removed", body(self.mailbox.emails()[0]))
        self.assertEqual(details(dinner), FORGOTTEN)


    def test_when_every_item_of_the_day_is_too_large_an_email_still_goes_and_names_it(self):
        supper = a_supper(town=NAMED_TOWN)
        EventPicture.objects.create(event=supper, picture=a_picture(3000, 1), mark="m", width=10, height=10)
        with mock.patch("events.cleanup.ATTACHED_BYTES", 2000):
            self.run_at(DUE)
        (sent,) = self.mailbox.emails()
        self.assertEqual(attached(sent), {})
        said = body(sent)
        self.assertIn(f"Too large to attach, so it is not removed:\nEvent {supper.pk}, last day 2031-10-04: its own picture", said)
        self.assertNotIn("What goes", said)
        self.assertFalse(CleanupNotice.objects.exists())
        self.assertEqual(SiteMail.objects.get().mail_day_count, 1)


class ChangedAfterThePlanTest(CleanupTest):
    """A save that lands after today's plan was read, and before its removal: the removal checks again, and keeps it."""

    def after_the_plan(self, change):
        read = cleanup.standings

        def standings(today):
            found = read(today)
            change()
            return found

        return mock.patch("events.cleanup.standings", standings)

    def test_a_reply_saved_after_the_plan_keeps_the_details(self):
        dinner = a_dinner()
        self.run_at(DUE, measured=UNDER)

        def a_reply():
            with mock.patch("django.utils.timezone.now", return_value=DUE + 7 * A_DAY):
                Reply.objects.get(household="Cedar").save()

        with self.after_the_plan(a_reply):
            self.run_at(DUE + 7 * A_DAY, measured=UNDER)
        self.assertNotEqual(details(dinner), FORGOTTEN)
        self.assertTrue(CleanupNotice.objects.filter(step="details").exists())

    def test_a_feedback_note_saved_after_the_plan_keeps_the_details(self):
        dinner = a_dinner()
        self.run_at(DUE, measured=UNDER)

        def a_note():
            with mock.patch("django.utils.timezone.now", return_value=DUE + 7 * A_DAY):
                Feedback.objects.create(event=dinner, body="Thanks again", from_host=False, household="Cedar", version="1", size="phone", browser="made-up")

        with self.after_the_plan(a_note):
            self.run_at(DUE + 7 * A_DAY, measured=UNDER)
        self.assertNotEqual(details(dinner), FORGOTTEN)
        self.assertEqual(set(Feedback.objects.filter(event=dinner).values_list("body", flat=True)), {"Lovely evening", "Thanks again"})
        self.assertTrue(CleanupNotice.objects.filter(step="details").exists())

    def test_a_new_picture_after_the_plan_stays(self):
        dinner = a_dinner()
        self.run_at(DUE, forget="when-full")
        new = a_picture(1000, 99)

        def a_new_picture():
            EventPicture.objects.filter(event=dinner).update(picture=new, changed_at=DUE + 7 * A_DAY)

        with self.after_the_plan(a_new_picture), mock.patch("events.cleanup.vacuum"):
            self.run_at(DUE + 7 * A_DAY, forget="when-full")
        self.assertEqual(bytes(EventPicture.objects.get(event=dinner).picture), new)

    def test_a_town_an_event_names_after_the_plan_keeps_its_pictures(self):
        a_dinner()
        town_pictures(UNUSED_TOWN)
        self.run_at(DUE)

        def an_event_names_it():
            a_supper(guest_code="other", town=UNUSED_TOWN)

        with self.after_the_plan(an_event_names_it), mock.patch("events.cleanup.vacuum"):
            self.run_at(DUE + 7 * A_DAY)
        self.assertEqual(TownPicture.objects.filter(town=UNUSED_TOWN).count(), 2)


class WhatStaysTest(CleanupTest):
    def test_a_town_that_any_event_names_stays_and_the_built_in_town_is_never_listed(self):
        a_dinner()
        a_supper(guest_code="other", town="2345678")
        town_pictures("2345678")
        town_pictures(NAMED_TOWN)
        town_pictures("0120104")
        with mock.patch("events.cleanup.vacuum"):
            for day in (0, 7, 14):
                self.run_at(DUE + day * A_DAY)
        self.assertEqual(TownPicture.objects.count(), 6)
        self.assertFalse(CleanupNotice.objects.filter(step="towns").exists())

    def test_the_counts_are_the_same_before_and_after(self):
        dinner = a_dinner()
        host = a_host()
        self.at(DUE)
        before = host.get("/api/host").json()["totals"]
        self.run_at(DUE)
        with mock.patch("events.cleanup.vacuum"):
            self.run_at(DUE + 7 * A_DAY)
        self.assertEqual(details(dinner), FORGOTTEN)
        self.assertEqual(host.get("/api/host").json()["totals"], before)

    def test_a_crash_inside_an_event_leaves_that_event_as_it_was(self):
        dinner = a_dinner()
        self.run_at(DUE, measured=UNDER)
        before = (details(dinner), self.notices())
        with mock.patch("events.cleanup._forget_address", side_effect=RuntimeError):
            self.run_at(DUE + 7 * A_DAY, measured=UNDER)
        self.assertEqual((details(dinner), self.notices()), before)
        self.assertIn("cleanup: not removed: RuntimeError", self.log.getvalue())


class SettingsTest(CleanupTest):
    def test_a_wrong_setting_changes_nothing_and_the_report_names_it(self):
        dinner = a_dinner()
        for day in (0, 7, 14):
            self.run_at(DUE + day * A_DAY, wrong=("CLEANUP_AT_PERCENT",))
        self.assertNotEqual(details(dinner), FORGOTTEN)
        self.assertFalse(CleanupNotice.objects.exists())
        self.assertIn("CLEANUP_AT_PERCENT", body(self.mailbox.emails()[0]))
        self.assertIn("cleanup: a setting is wrong: CLEANUP_AT_PERCENT; nothing changes today", self.log.getvalue())


class ReadSettingsTest(SimpleTestCase):
    def test_with_no_setting_the_job_watches_and_forgets_after_90_days_at_75_percent_of_500_mb(self):
        self.assertEqual(env.cleanup({}), rules(mode="watch"))

    def test_each_setting_is_read(self):
        read = env.cleanup({"CLEANUP": " on ", "FORGET_DETAILS": "when-full", "CLEANUP_AT_PERCENT": "80", "DATABASE_LIMIT_MB": "8000", "CLEANUP_KEEP": "4, 12,"})
        self.assertEqual(read, rules(forget="when-full", at_percent=80, limit_mb=8000, keep=frozenset({4, 12})))

    def test_a_value_it_does_not_know_is_named_and_the_site_still_starts(self):
        wrong = {"CLEANUP": "yes", "FORGET_DETAILS": "never", "CLEANUP_AT_PERCENT": "100", "DATABASE_LIMIT_MB": "0", "CLEANUP_KEEP": "4;5"}
        self.assertEqual(env.cleanup(wrong)["wrong"], ("CLEANUP", "FORGET_DETAILS", "CLEANUP_AT_PERCENT", "DATABASE_LIMIT_MB", "CLEANUP_KEEP"))
        for name, value in (("CLEANUP_AT_PERCENT", "0"), ("CLEANUP_AT_PERCENT", "7.5"), ("DATABASE_LIMIT_MB", "-1"), ("CLEANUP_KEEP", "four")):
            self.assertEqual(env.cleanup({name: value})["wrong"], (name,), value)
        site = {"SECRET_KEY": "k" * 50, "DATABASE_URL": "postgresql://u:p@db.example.com/d", "INVITE_CODE": "a-code-for-guests", **wrong}
        self.assertEqual(env.read(site, local=False)["CLEANUP"]["mode"], "watch")


class AfterItTest(CleanupTest):
    def test_the_guest_page_your_invitations_host_mode_and_the_admin_list_still_work(self):
        dinner = a_dinner(guest_code=CODE)
        guest = Client()
        opens(guest, CODE)
        host = a_host()
        self.run_at(DUE)
        with mock.patch("events.cleanup.vacuum"):
            self.run_at(DUE + 7 * A_DAY)
        self.assertEqual((details(dinner), EventPicture.objects.count()), (FORGOTTEN, 0))
        self.assertContains(guest.get("/"), "Harvest Supper has come and gone", status_code=410)
        self.assertEqual(listed(guest), ["Harvest Supper"])
        tile = guest.get("/api/invitations").json()["invitations"][0]
        self.assertEqual((tile["over"], tile["hosted"]), (True, False))
        view = host.get("/api/host")
        self.assertEqual(view.status_code, 200)
        households = {row["household"]: row["reply"] for row in view.json()["households"]}
        self.assertEqual((households["Birch"]["coming"], households["Birch"]["headcount"]), (True, 2))
        self.assertFalse(households["Birch"]["names"] or households["Birch"]["food_note"])
        self.assertEqual(sorted(households["Birch"]["dishes"]), ["other", "pumpkin pie", "salad"])
        self.assertFalse(households["Cedar"]["coming"])
        self.assertEqual(view.json()["event"]["picture"], "")
        rows = host.get("/api/host/invitations").json()["invitations"]
        self.assertEqual([row["open"] for row in rows if row["id"] == dinner.pk], [False])


class DailyCallTest(CleanupTest):
    @override_settings(DAILY_CALL_SECRET="a-made-up-daily-secret")
    def test_a_crash_in_the_cleanup_still_answers_ok(self):
        with mock.patch("events.cleanup.run", side_effect=RuntimeError):
            answer = Client().get("/api/keepalive", headers={"Authorization": "Bearer a-made-up-daily-secret"})
        self.assertEqual((answer.status_code, answer.json()), (200, {"ok": True}))
        self.assertIn("cleanup: failed: RuntimeError", self.log.getvalue())

    @override_settings(DAILY_CALL_SECRET="a-made-up-daily-secret")
    def test_the_daily_call_runs_the_cleanup_on_the_measured_database(self):
        a_dinner()
        self.at(DUE)
        with override_settings(CLEANUP=rules(mode="watch")):
            answer = Client().get("/api/keepalive", headers={"Authorization": "Bearer a-made-up-daily-secret"})
        self.assertEqual(answer.status_code, 200)
        self.assertIn("plan: towns 0, details 1, pictures 0", self.log.getvalue())
        self.assertFalse(CleanupNotice.objects.exists())


class Terminal(io.StringIO):
    """What a person types at a terminal."""

    def isatty(self) -> bool:
        return True


class CommandTest(CleanupTest):
    def command(self, *args) -> str:
        out = io.StringIO()
        call_command("cleanup", *args, stdout=out)
        return out.getvalue()

    def test_with_no_flag_it_prints_the_plan_with_each_notice_and_its_day_and_changes_nothing(self):
        dinner = a_dinner()
        self.at(DUE)
        with override_settings(CLEANUP=rules(mode="watch")):
            printed = self.command()
        self.assertIn("Schema public.", printed)
        self.assertIn(f"details   event {dinner.pk}", printed)
        self.assertIn("no notice yet", printed)
        self.assertFalse(CleanupNotice.objects.exists())
        self.assertEqual(self.mailbox.emails(), [])
        self.run_at(DUE, measured=UNDER)
        with override_settings(CLEANUP=rules(mode="watch")):
            printed = self.command()
        self.assertIn("notice sent 2032-01-02, goes on or after 2032-01-09", printed)

    def test_apply_with_the_wrong_schema_changes_nothing(self):
        dinner = a_dinner()
        self.at(DUE)
        sent = []
        # The stand-in is off, and --yes is given, so only the schema can refuse.
        with override_settings(MAIL_STAND_IN=None), mock.patch("events.mail.deliver", lambda account, message: sent.append(message)):
            for args in (("--apply", "--schema", "invites_prod_2", "--yes"), ("--apply", "--yes")):
                with self.assertRaises(CommandError):
                    self.command(*args)
        self.assertFalse(CleanupNotice.objects.exists())
        self.assertEqual(sent, [])
        self.assertNotEqual(details(dinner), FORGOTTEN)

    def apply_with_real_mail(self, *args, stdin=None) -> tuple[str, list]:
        """`--apply` with the mail stand-in off: each email the site hands to the mail server lands in `self.sent`, and
        what the command printed in `self.printed`, also when it refuses. With no `stdin`, it has no terminal."""
        self.sent, out = [], io.StringIO()
        try:
            with override_settings(CLEANUP=rules(mode="watch"), MAIL_STAND_IN=None), mock.patch("events.mail.deliver", lambda account, message: self.sent.append(message)):
                call_command("cleanup", "--apply", "--schema", "public", *args, stdout=out, stdin=stdin or io.StringIO())
        finally:
            self.printed = out.getvalue()
        return self.printed, self.sent

    def test_apply_with_its_own_schema_does_the_days_work_as_on_does(self):
        dinner = a_dinner()
        self.at(DUE)
        printed, sent = self.apply_with_real_mail("--yes")
        self.assertIn(("details", dinner.pk, "", "due"), self.notices())
        self.assertEqual(len(sent), 1)
        self.assertIn(f"Database host {connection.settings_dict['HOST'] or 'local socket'}.", printed)
        self.assertIn("Notices go to h•••@example.com.", printed)
        self.assertNotIn(ACCOUNT["to"], printed)

    def test_apply_asks_for_a_typed_yes_after_it_names_the_host_and_the_address(self):
        dinner = a_dinner()
        self.at(DUE)
        for answer in ("no\n", "y\n", ""):
            with self.subTest(answer=answer), self.assertRaises(CommandError):
                self.apply_with_real_mail(stdin=Terminal(answer))
            self.assertIn("Notices go to h•••@example.com.", self.printed)
            self.assertLess(self.printed.index("Database host"), self.printed.index("Type yes"))
            self.assertLess(self.printed.index("Notices go to"), self.printed.index("Type yes"))
            self.assertEqual(self.sent, [])
        self.assertFalse(CleanupNotice.objects.exists())
        self.assertNotEqual(details(dinner), FORGOTTEN)
        self.apply_with_real_mail(stdin=Terminal("yes\n"))
        self.assertIn(("details", dinner.pk, "", "due"), self.notices())
        self.assertEqual(len(self.sent), 1)

    def test_apply_with_no_terminal_refuses_unless_yes_is_given(self):
        dinner = a_dinner()
        self.at(DUE)
        # A pipe that says yes is still not a person at a terminal.
        with self.assertRaises(CommandError) as refused:
            self.apply_with_real_mail(stdin=io.StringIO("yes\n"))
        self.assertIn("--yes", str(refused.exception))
        self.assertEqual(self.sent, [])
        self.assertFalse(CleanupNotice.objects.exists())
        self.apply_with_real_mail("--yes")
        self.assertIn(("details", dinner.pk, "", "due"), self.notices())
        self.assertNotIn("Type yes", self.printed)

    def test_apply_over_the_line_vacuums_before_it_plans_also_when_cleanup_is_watch(self):
        a_dinner()
        self.at(DUE)
        over = Measured(database=OVER.database, schema=OVER.schema, name="public")
        with mock.patch("events.cleanup.measure", return_value=over):
            self.apply_with_real_mail("--yes")
        self.reclaim.assert_called_once_with(over)

    def test_yes_without_apply_is_refused_before_it_measures(self):
        a_dinner()
        self.at(DUE)
        for args in (("--yes",), ("--yes", "--schema", "public")):
            with self.subTest(args=args), mock.patch("events.cleanup.measure") as measure, self.assertRaises(CommandError) as refused:
                self.command(*args)
            self.assertIn("--yes goes only with --apply", str(refused.exception))
            measure.assert_not_called()

    def test_apply_refuses_while_the_mail_goes_to_the_stand_in_folder(self):
        dinner = a_dinner()
        self.at(DUE)
        # With --yes, so only the stand-in can refuse.
        with override_settings(CLEANUP=rules(mode="watch")), self.assertRaises(CommandError):
            self.command("--apply", "--schema", "public", "--yes")
        self.assertFalse(CleanupNotice.objects.exists())
        self.assertEqual(self.mailbox.emails(), [])
        self.assertNotEqual(details(dinner), FORGOTTEN)

    def test_apply_dates_its_notice_by_the_databases_clock_not_this_machines(self):
        # Due by the database's clock, whatever the year this test runs in.
        with connection.cursor() as cursor:
            cursor.execute("SELECT now()")
            (database_now,) = cursor.fetchone()
        a_dinner(last_day=database_now.date() - (cleanup.DUE_DAYS + 10) * A_DAY)
        # This machine's clock is years off; the job must not use it.
        self.at(DUE)
        with mock.patch("events.cleanup.clock", DATABASE_CLOCK):
            self.apply_with_real_mail("--yes")
        self.assertEqual(set(CleanupNotice.objects.values_list("sent_at", flat=True)), {database_now})


class MailLimitsTest(CleanupTest):
    def test_a_notice_asks_room_for_all_its_emails_at_once_in_the_sites_day_only(self):
        dinner = a_dinner()
        self.assertIsInstance(mail_limits.count(None, mail_limits.Kind.NOTICE, emails=3), mail_limits.Go)
        self.assertEqual(SiteMail.objects.get().mail_day_count, 3)
        self.assertEqual(Event.objects.get(pk=dinner.pk).mail_day_count, 0)
        SiteMail.objects.update(mail_day_count=mail_limits.SITE_MAIL_A_DAY - 2)
        self.assertIsInstance(mail_limits.count(None, mail_limits.Kind.NOTICE, emails=3), mail_limits.Full)
        self.assertEqual(SiteMail.objects.get().mail_day_count, mail_limits.SITE_MAIL_A_DAY - 2)
        self.assertIsInstance(mail_limits.count(None, mail_limits.Kind.REPORT), mail_limits.Go)


@override_settings(MAIL=ACCOUNT, SITE="next")
class EventLockTest(TransactionTestCase):
    def test_a_reply_save_that_holds_the_events_lock_lands_before_the_details_are_forgotten_and_keeps_them(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        dinner = a_dinner()
        locked = threading.Event()

        def a_reply_save():
            # What a reply's save does (`replies.py`): it locks the event's row, saves, and commits a moment later.
            try:
                with transaction.atomic():
                    Event.objects.select_for_update().get(pk=dinner.pk)
                    Reply.objects.filter(household="Birch").update(names="Karl, Ute and Jo", updated_at=DUE + 7 * A_DAY)
                    locked.set()
                    time.sleep(1.5)
            finally:
                locked.set()
                connection.close()

        with override_settings(MAIL_STAND_IN=folder.name, CLEANUP=rules()), contextlib.redirect_stderr(io.StringIO()):
            with mock.patch("events.cleanup.clock", return_value=DUE):
                cleanup.run(measured=UNDER)
            save = threading.Thread(target=a_reply_save)
            save.start()
            self.assertTrue(locked.wait(10))
            with mock.patch("events.cleanup.clock", return_value=DUE + 7 * A_DAY):
                cleanup.run(measured=UNDER)
            save.join()
        self.assertEqual(Reply.objects.get(household="Birch").names, "Karl, Ute and Jo")


def after_older_transactions(vacuum):
    """`VACUUM FULL` keeps a deleted row while a transaction that began before the delete still runs, in any database
    of the server, and another checkout's tests share this Postgres. Wait for those, so the test measures the job."""

    def wait_then_vacuum(tables: list[str]) -> None:
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_current_snapshot()::text")
            (removal,) = cursor.fetchone()
            deadline = time.monotonic() + 60
            while True:
                cursor.execute("SELECT pg_snapshot_xmin(pg_current_snapshot()) >= pg_snapshot_xmax(%s::pg_snapshot)", [removal])
                if cursor.fetchone()[0]:
                    break
                if time.monotonic() > deadline:
                    raise AssertionError("a transaction older than the removal stayed open for 60 s")
                time.sleep(0.05)
        vacuum(tables)

    return wait_then_vacuum


@override_settings(MAIL=ACCOUNT, SITE="next")
class VacuumTest(TransactionTestCase):
    def test_after_vacuum_full_the_database_is_smaller_by_about_the_removed_pictures(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        dinner = a_supper()
        # Bytes that do not compress, so the table holds all of them.
        EventPicture.objects.create(event=dinner, picture=os.urandom(4 * MB), mark="m", width=10, height=10)
        line = {"limit_mb": 1, "at_percent": 1, "forget": "when-full"}
        with override_settings(MAIL_STAND_IN=folder.name, CLEANUP=rules(**line)), contextlib.redirect_stderr(io.StringIO()):
            with mock.patch("events.cleanup.clock", return_value=DUE):
                cleanup.run()
            before = cleanup.measure().database
            with mock.patch("events.cleanup.clock", return_value=DUE + 7 * A_DAY), mock.patch("events.cleanup.vacuum", after_older_transactions(cleanup.vacuum)):
                cleanup.run()
        self.assertFalse(EventPicture.objects.exists())
        self.assertGreater(before - cleanup.measure().database, 3 * MB)


class RefusedVacuumTest(TransactionTestCase):
    """Postgres skips a `VACUUM` that the login may not run with only a warning, not an error. The job hears that
    warning and logs it."""

    def setUp(self):
        with connection.cursor() as cursor:
            cursor.execute("SELECT rolsuper FROM pg_roles WHERE rolname = current_user")
            (superuser,) = cursor.fetchone()
        if not superuser:
            self.skipTest("needs a superuser login: it makes a role, gives that role a table, and switches to it")

    def sql(self, statement: str) -> None:
        with connection.cursor() as cursor:
            cursor.execute(statement)

    def test_a_table_postgres_refuses_to_vacuum_is_logged_and_not_counted(self):
        towns, pictures = TownPicture._meta.db_table, EventPicture._meta.db_table
        with connection.cursor() as cursor:
            cursor.execute("SELECT current_user")
            (owner,) = cursor.fetchone()
        owner, login = connection.ops.quote_name(owner), connection.ops.quote_name(f"cleanup_test_login_{os.getpid()}")
        self.sql(f"CREATE ROLE {login}")
        self.addCleanup(self.sql, f"DROP ROLE {login}")
        self.sql(f"ALTER TABLE {towns} OWNER TO {login}")
        self.addCleanup(self.sql, f"ALTER TABLE {towns} OWNER TO {owner}")
        self.sql(f"SET ROLE {login}")
        self.addCleanup(self.sql, "RESET ROLE")
        with contextlib.redirect_stderr(io.StringIO()) as log:
            done = cleanup.vacuum_or_log([towns, pictures])
        self.assertEqual(done, [towns])
        refused = [line for line in log.getvalue().splitlines() if line.startswith("cleanup: no vacuum: ")]
        self.assertEqual(len(refused), 1, log.getvalue())
        self.assertIn(pictures, refused[0])


class SpaceHeldTest(TransactionTestCase):
    def test_a_deleted_pictures_rows_are_space_held_and_the_storage_of_live_ones_is_not(self):
        # Ten pictures of 4 MB take about 1.5 MB more than their bytes in storage alone: over 1 MB, and still not held.
        tables = [TownPicture._meta.db_table, EventPicture._meta.db_table]
        after_older_transactions(cleanup.vacuum)(tables)
        self.assertFalse(cleanup.space_held())
        events = [a_supper(guest_code=f"code{n}") for n in range(10)]
        for event in events:
            EventPicture.objects.create(event=event, picture=os.urandom(4 * MB), mark="m", width=10, height=10)
        TownPicture.objects.bulk_create(TownPicture(town=UNUSED_TOWN, size="s", level=level, picture=os.urandom(60 * 1024)) for level in range(20))
        self.assertFalse(cleanup.space_held(), "a live picture's storage is not space held")
        EventPicture.objects.filter(event=events[4]).delete()
        self.assertTrue(cleanup.space_held())
        after_older_transactions(cleanup.vacuum)(tables)
        self.assertFalse(cleanup.space_held())


@override_settings(MAIL=ACCOUNT, SITE="next")
class HeldBackVacuumTest(TransactionTestCase):
    """Both sites' daily calls run at the same minute on one database. A snapshot that the other one holds open across
    a removal keeps the removed rows through `VACUUM FULL`, and the size stays high until a later vacuum."""

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = folder.name
        errors = contextlib.redirect_stderr(io.StringIO())
        errors.__enter__()
        self.addCleanup(errors.__exit__, None, None, None)

    def picture(self, event: Event) -> None:
        EventPicture.objects.create(event=event, picture=os.urandom(4 * MB), mark="m", width=10, height=10)

    def line_mb(self) -> int:
        """A line 1 to 2 MB under today's size: one picture alone brings the size under it."""
        return (cleanup.measure().database - 2 * MB) // MB + 1

    def run_while_a_snapshot_is_open(self, moment: datetime.datetime) -> None:
        other = connection.copy()
        try:
            with other.cursor() as cursor:
                cursor.execute("BEGIN ISOLATION LEVEL REPEATABLE READ")
                cursor.execute("SELECT pg_current_snapshot()")
                with mock.patch("events.cleanup.clock", return_value=moment):
                    cleanup.run()
                cursor.execute("COMMIT")
        finally:
            other.close()

    def test_the_day_after_a_vacuum_that_an_open_snapshot_held_back_the_job_plans_from_the_true_size(self):
        first, second = a_supper(), a_supper(guest_code="other")
        for event in (first, second):
            self.picture(event)
        line_mb = self.line_mb()
        line = line_mb * MB
        with override_settings(MAIL_STAND_IN=self.folder, CLEANUP=rules(limit_mb=line_mb, at_percent=100, forget="when-full")):
            with mock.patch("events.cleanup.clock", return_value=DUE):
                cleanup.run()
            self.assertEqual(set(CleanupNotice.objects.values_list("event_id", flat=True)), {first.pk})
            self.run_while_a_snapshot_is_open(DUE + 7 * A_DAY)
            self.assertFalse(EventPicture.objects.filter(event=first).exists())
            self.assertGreaterEqual(cleanup.measure().database, line, "the open snapshot kept the removed rows through the vacuum")
            with mock.patch("events.cleanup.clock", return_value=DUE + 8 * A_DAY), mock.patch("events.cleanup.vacuum", after_older_transactions(cleanup.vacuum)):
                cleanup.run()
        self.assertFalse(CleanupNotice.objects.exists(), "a notice went for the second picture, which the true size does not need")
        self.assertTrue(EventPicture.objects.filter(event=second).exists())
        self.assertLess(cleanup.measure().database, line)

    def test_the_day_after_a_held_back_vacuum_took_the_last_picture_the_job_gives_the_space_back(self):
        # Day 8's plan is empty: nothing is left to remove. Only the space that the tables hold says a vacuum helps.
        self.picture(a_supper())
        line_mb = self.line_mb()
        line = line_mb * MB
        with override_settings(MAIL_STAND_IN=self.folder, CLEANUP=rules(limit_mb=line_mb, at_percent=100, forget="when-full")):
            with mock.patch("events.cleanup.clock", return_value=DUE):
                cleanup.run()
            self.run_while_a_snapshot_is_open(DUE + 7 * A_DAY)
            self.assertFalse(EventPicture.objects.exists())
            self.assertGreaterEqual(cleanup.measure().database, line, "the open snapshot kept the removed rows through the vacuum")
            spy = mock.Mock(side_effect=after_older_transactions(cleanup.vacuum))
            with mock.patch("events.cleanup.clock", return_value=DUE + 8 * A_DAY), mock.patch("events.cleanup.vacuum", spy):
                cleanup.run()
        self.assertEqual(vacuumed(spy), [TownPicture._meta.db_table, EventPicture._meta.db_table])
        self.assertLess(cleanup.measure().database, line)
