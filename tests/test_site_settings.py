"""The tool that gives a site of the new stack its settings: what it reads, what it makes, what it writes down."""

import contextlib
import io
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from tools import site_settings as tool


class SitesFileTest(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.file = Path(self.folder.name) / ".env.sites.local"

    def test_the_database_address_is_read_by_the_sites_name(self):
        self.file.write_text("# notes\nPROD_LINK=https://a.example/?k=one\nNEXT_DATABASE_URL=postgresql://u:p=w@db.example:6543/postgres?sslmode=require\n", encoding="utf-8")
        self.assertEqual(tool.read(self.file, "NEXT_DATABASE_URL"), "postgresql://u:p=w@db.example:6543/postgres?sslmode=require")
        self.assertIsNone(tool.read(self.file, "OTHER_DATABASE_URL"))
        self.assertIsNone(tool.read(Path(self.folder.name) / "missing", "NEXT_DATABASE_URL"))

    def test_a_first_run_makes_a_code_and_a_later_run_keeps_it(self):
        first = tool.guest_code(self.file, "NEXT", "https://site.example", new=False)
        self.assertGreaterEqual(len(first), 16)
        tool.write_link(self.file, "NEXT", "https://site.example", first)
        self.assertEqual(tool.guest_code(self.file, "NEXT", "https://site.example", new=False), first)

    def test_a_link_for_another_address_is_not_taken_as_this_sites(self):
        tool.write_link(self.file, "NEXT", "https://old.example", "code-for-the-old-address")
        self.assertNotEqual(tool.guest_code(self.file, "NEXT", "https://site.example", new=False), "code-for-the-old-address")

    def test_the_link_is_written_once_and_the_rest_of_the_file_is_kept(self):
        self.file.write_text("# keep me\nPROD_LINK=https://a.example/?k=one\n", encoding="utf-8")
        tool.write_link(self.file, "NEXT", "https://site.example/", "abc")
        tool.write_link(self.file, "NEXT", "https://site.example", "def")
        text = self.file.read_text(encoding="utf-8")
        self.assertIn("# keep me\nPROD_LINK=https://a.example/?k=one\n", text)
        self.assertEqual([line for line in text.splitlines() if line.startswith("NEXT_LINK=")], ["NEXT_LINK=https://site.example/?k=def"])


    def test_the_host_link_has_a_line_and_a_code_of_its_own(self):
        guest = tool.guest_code(self.file, "NEXT", "https://site.example", new=False)
        tool.write_link(self.file, "NEXT", "https://site.example", guest)
        host = tool.host_code(self.file, "NEXT", "https://site.example", new=False)
        self.assertNotEqual(host, guest)
        tool.write_link(self.file, "NEXT", "https://site.example", host, tool.HOST)
        lines = [line for line in self.file.read_text(encoding="utf-8").splitlines() if not line.startswith("#")]
        self.assertEqual(lines, [f"NEXT_LINK=https://site.example/?k={guest}", f"NEXT_HOST_LINK=https://site.example/?host={host}"])
        # A later run keeps both codes, so both links still work.
        self.assertEqual(tool.host_code(self.file, "NEXT", "https://site.example", new=False), host)
        self.assertEqual(tool.guest_code(self.file, "NEXT", "https://site.example", new=False), guest)
        self.assertNotEqual(tool.host_code(self.file, "NEXT", "https://site.example", new=True), host)

    def test_with_only_the_host_code_asked_for_no_other_setting_is_saved(self):
        # A new key would sign every browser out. A site that has its settings gets the host code alone.
        self.assertEqual(tool.wanted(True), ("HOST_CODE",))
        self.assertEqual(tool.wanted(False), ("DATABASE_URL", "SECRET_KEY", "INVITE_CODE", "HOST_CODE"))

    def test_with_only_the_daily_calls_secret_asked_for_nothing_a_guest_or_the_host_uses_is_saved(self):
        self.assertEqual(tool.wanted(False, daily_call_only=True), ("CRON_SECRET",))

    def test_the_file_with_the_link_can_be_read_by_its_owner_only(self):
        # A new file, and one that was open to every account on the machine before.
        tool.write_link(self.file, "NEXT", "https://site.example", "abc")
        self.assertEqual(self.file.stat().st_mode & 0o777, 0o600)
        self.file.chmod(0o644)
        tool.write_link(self.file, "NEXT", "https://site.example", "def")
        self.assertEqual(self.file.stat().st_mode & 0o777, 0o600)


class MadeValuesTest(unittest.TestCase):
    def test_the_key_is_long_enough_for_the_site_to_start_and_is_new_each_time(self):
        one, two = tool.new_key(), tool.new_key()
        self.assertGreaterEqual(len(one), 50)
        self.assertNotEqual(one, two)

    def run_tool(self, *flags):
        """Run the whole tool with stand-ins for the host's command and the database. What was saved, what else was touched, and what was printed."""
        saved, touched = [], []

        @contextlib.contextmanager
        def linked(project, team):
            yield Path("a-folder")

        def vercel(arguments, cwd=None, text=None):
            saved.append((arguments, text))
            return 0

        argv = ["site_settings.py", "--project", "a-project", "--name", "next", "--site", "https://site.example", *flags]
        with (
            mock.patch.object(tool, "linked", linked),
            mock.patch.object(tool, "vercel", vercel),
            mock.patch.object(tool, "check_database", lambda address: touched.append("database")),
            mock.patch.object(tool, "write_link", lambda *a, **k: touched.append("link")),
            mock.patch.object(tool, "read", lambda *a, **k: touched.append("file")),
            mock.patch.object(sys, "argv", argv),
            contextlib.redirect_stdout(io.StringIO()) as printed,
        ):
            code = tool.main()
        return code, saved, touched, printed.getvalue()

    def test_the_daily_calls_secret_alone_is_saved_through_standard_input_and_nothing_else_is_touched(self):
        code, saved, touched, printed = self.run_tool("--daily-call-only")
        self.assertEqual(code, 0)
        self.assertEqual([arguments for arguments, _ in saved], [["env", "add", "CRON_SECRET", "production", "--sensitive", "--yes", "--force"]])
        secret = saved[0][1]
        self.assertGreaterEqual(len(secret), 40)
        # Not the database, not a link, not the sites file; and the secret is not printed.
        self.assertEqual(touched, [])
        self.assertNotIn(secret, printed)
        self.assertNotIn("link", printed)
        self.assertIn("a-project: CRON_SECRET set", printed)
        # A second run makes another secret.
        self.assertNotEqual(self.run_tool("--daily-call-only")[1][0][1], secret)

    def test_the_daily_calls_secret_goes_alone(self):
        for other in ("--host-code-only", "--new-code", "--new-host-code"):
            code, saved, touched, printed = self.run_tool("--daily-call-only", other)
            self.assertEqual((code, saved, touched), (1, [], []), other)
            self.assertIn("Stopped: --daily-call-only goes alone", printed)

    def test_a_new_guest_code_is_not_this_tools_and_it_names_the_command_that_makes_one(self):
        # Since 0012 a guest link opens by its invitation's own code, in the database. A new INVITE_CODE closes no link.
        code, saved, touched, printed = self.run_tool("--new-code")
        self.assertEqual((code, saved, touched), (1, [], []))
        self.assertIn("Stopped:", printed)
        self.assertIn("manage.py new_guest_code", printed)

    def test_the_tool_never_puts_a_value_on_a_command_line(self):
        # A value on a command line shows in the list of running programs. Values go in on standard input.
        source = Path(tool.__file__).read_text(encoding="utf-8")
        self.assertEqual(source.count('"env", "add"'), 1)
        self.assertIn("text=value", source)


if __name__ == "__main__":
    unittest.main()
