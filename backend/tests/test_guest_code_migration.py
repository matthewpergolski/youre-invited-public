"""The real migration 0012, on a row made before it: it stamps the site's code, or stops and changes nothing."""

from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase, override_settings

from events.models import Event

from .test_access import CODE
from .test_menu import AN_OLD_EVENT

BEFORE = [("events", "0011_the_feedbacks_note")]
THE_ONE = ("events", "0012_the_events_guest_code")


class TheGuestCodeMigrationTest(TransactionTestCase):
    def migrate(self, target):
        MigrationExecutor(connection).migrate(target)
        return MigrationExecutor(connection).loader.project_state(target).apps

    def setUp(self):
        self.old = self.migrate(BEFORE)

    def tearDown(self):
        with override_settings(INVITE_CODE=CODE):
            self.migrate(MigrationExecutor(connection).loader.graph.leaf_nodes())

    def columns(self):
        with connection.cursor() as cursor:
            return [column.name for column in connection.introspection.get_table_description(cursor, "events_event")]

    def a_row(self):
        self.old.get_model("events", "Event").objects.create(**AN_OLD_EVENT)

    def test_with_a_row_and_no_code_it_stops_says_why_and_changes_nothing(self):
        self.a_row()
        with override_settings(INVITE_CODE=""), self.assertRaisesMessage(RuntimeError, "Set INVITE_CODE to this site's own guest code"):
            self.migrate([THE_ONE])
        self.assertNotIn("guest_code", self.columns())
        self.assertNotIn(THE_ONE, MigrationExecutor(connection).loader.applied_migrations)
        self.assertEqual(self.old.get_model("events", "Event").objects.count(), 1)

    def test_with_a_row_and_a_code_it_stamps_that_code(self):
        self.a_row()
        with override_settings(INVITE_CODE=CODE):
            self.migrate(MigrationExecutor(connection).loader.graph.leaf_nodes())
        self.assertEqual(Event.objects.get().guest_code, CODE)

    def test_with_no_row_a_new_database_needs_no_code(self):
        with override_settings(INVITE_CODE=""):
            self.migrate([THE_ONE])
        self.assertIn("guest_code", self.columns())
