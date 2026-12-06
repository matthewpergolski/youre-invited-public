"""The command that loads the mail settings into Vercel: what it saves, and what it never shows.

No network: the Vercel tool and the mail server are both made up here.
"""

import contextlib
import importlib.util
import io
import json
import smtplib
import unittest
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("mail_settings", HERE / "tools" / "mail_settings.py")
mail_settings = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mail_settings)

PASSWORD = "abcd-efgh-ijkl-mnop"


class MailSettingsTest(unittest.TestCase):
    def setUp(self):
        self.calls = []  # every run of the made-up Vercel tool: (arguments, what went in on standard input)
        self.fails = None  # the first word(s) of a Vercel command that fails
        self.pulled = ""  # what `vercel env pull` writes
        self.there = []  # the names of the settings the target project has now
        # What `vercel ls` answers: a preview that is newer than every production deployment, and one of another project.
        self.deployments = [
            {"name": "site", "url": "site-preview.vercel.app", "target": "preview", "state": "READY", "createdAt": 900},
            {"name": "site", "url": "site-old.vercel.app", "target": "production", "state": "READY", "createdAt": 100},
            {"name": "site", "url": "site-new.vercel.app", "target": "production", "state": "READY", "createdAt": 500},
            {"name": "site", "url": "site-failed.vercel.app", "target": "production", "state": "ERROR", "createdAt": 800},
            {"name": "other", "url": "other-new.vercel.app", "target": "production", "state": "READY", "createdAt": 950},
        ]
        self.folders = []
        self.signed_in = []  # each mail account that was tried
        self.real_vercel = mail_settings.vercel
        patches = [
            mock.patch.object(mail_settings, "vercel", self.vercel),
            mock.patch.object(mail_settings.mail, "deliver", lambda account, message: self.signed_in.append((account, message))),
        ]
        for patch in patches:
            patch.start()
            self.addCleanup(patch.stop)

    def vercel(self, args, cwd=None, text=None):
        self.calls.append((list(args), text))
        if cwd:
            self.folders.append(Path(cwd))
        if self.fails and " ".join(args).startswith(self.fails):
            return 1, ""
        if args[:2] == ["env", "pull"]:
            (Path(cwd) / args[2]).write_text(self.pulled, encoding="utf-8")
        if args[0] == "ls":
            return 0, json.dumps({"deployments": [{**row, "name": args[1] if row["name"] == "site" else row["name"]} for row in self.deployments]})
        if args[:2] == ["env", "ls"]:
            return 0, json.dumps({"envs": [{"key": name} for name in self.there]})
        return 0, ""

    def run_tool(self, argv, typed=(), password=PASSWORD):
        out = io.StringIO()
        with mock.patch("builtins.input", side_effect=list(typed)), mock.patch("getpass.getpass", return_value=password), contextlib.redirect_stdout(out):
            code = mail_settings.main(argv)
        return code, out.getvalue()

    def saved(self):
        return {args[2]: text for args, text in self.calls if args[:2] == ["env", "add"]}

    def test_the_answers_are_tried_then_saved_to_each_project_and_each_is_redeployed(self):
        code, out = self.run_tool(["--project", "site-dev", "--project", "site", "--team", "my-team"], typed=["1", "host@example.com", ""])
        self.assertEqual(code, 0)
        # The sign-in comes first, with no message: nothing is sent.
        self.assertEqual([(account["host"], account["port"], account["user"], message) for account, message in self.signed_in], [("smtp.mail.me.com", 587, "host@example.com", None)])
        self.assertEqual(self.saved(), {"SMTP_HOST": "smtp.mail.me.com", "SMTP_USER": "host@example.com", "SMTP_PASSWORD": PASSWORD})
        commands = [" ".join(args) for args, _ in self.calls]
        self.assertEqual(commands.count("link --yes --project site-dev --team my-team"), 1)
        self.assertEqual(commands.count("link --yes --project site --team my-team"), 1)
        # The newest production deployment that is ready. Not the preview, the failed one, or another project's.
        self.assertEqual([c for c in commands if c.startswith("redeploy")], ["redeploy https://site-new.vercel.app --scope my-team"] * 2)
        # Both projects are saved before either is started again.
        self.assertGreater(commands.index("redeploy https://site-new.vercel.app --scope my-team"), max(n for n, c in enumerate(commands) if c.startswith("env add")))
        # The project had no mail settings: there is nothing to remove.
        self.assertEqual([args for args, _ in self.calls if args[:2] == ["env", "rm"]], [])
        self.assertIn("Done.", out)

    def test_an_old_mail_setting_that_the_new_account_does_not_give_is_removed_first(self):
        self.there = ["INVITE_CODE", "SMTP_HOST", "SMTP_TO", "SMTP_PORT", "SMTP_USER"]
        code, out = self.run_tool(["--project", "site", "--no-redeploy"], typed=["1", "host@example.com", ""])
        self.assertEqual(code, 0)
        changes = [" ".join(args[:3]) for args, _ in self.calls if args[0] == "env" and args[1] in ("rm", "add")]
        self.assertEqual(changes, ["env rm SMTP_PORT", "env rm SMTP_TO", "env add SMTP_HOST", "env add SMTP_USER", "env add SMTP_PASSWORD"])
        self.assertIn("site: old SMTP_TO removed", out)

    def test_an_old_setting_that_cannot_be_removed_stops_before_anything_changes(self):
        self.there = ["SMTP_HOST", "SMTP_TO"]
        self.fails = "env rm SMTP_TO"
        code, out = self.run_tool(["--project", "site"], typed=["1", "host@example.com", ""])
        self.assertEqual((code, self.saved()), (1, {}))
        self.assertEqual(out.splitlines()[-1], "Stopped. site: the old SMTP_TO was not removed. No setting was added there. Remove it in Vercel, then run this again.")
        self.assertFalse([args for args, _ in self.calls if args[0] == "redeploy"])

    def test_the_message_names_a_removal_that_did_happen_before_one_that_failed(self):
        self.there = ["SMTP_PORT", "SMTP_TO"]
        self.fails = "env rm SMTP_TO"
        code, out = self.run_tool(["--project", "site"], typed=["1", "host@example.com", ""])
        self.assertEqual((code, self.saved()), (1, {}))
        self.assertEqual(out.splitlines()[-1], "Stopped. site: the old SMTP_TO was not removed. Removed before it: SMTP_PORT. No setting was added there. Remove it in Vercel, then run this again.")

    def test_settings_that_cannot_be_listed_change_nothing(self):
        self.fails = "env ls"
        code, out = self.run_tool(["--project", "site"], typed=["1", "host@example.com", ""])
        self.assertEqual((code, self.saved()), (1, {}))
        self.assertIn("site: its settings could not be listed. Nothing was changed there.", out)

    def test_no_password_is_not_a_sign_in(self):
        code, out = self.run_tool(["--project", "site"], typed=["1", "host@example.com", ""], password="")
        self.assertEqual((code, self.signed_in, self.saved()), (1, [], {}))
        self.assertIn("An address and an app password are both needed. Nothing was saved.", out)
        self.pulled = "SMTP_HOST=smtp.mail.me.com\nSMTP_USER=host@example.com\nSMTP_PASSWORD=\n"
        code, out = self.run_tool(["--project", "site", "--from", "personal-site"])
        self.assertEqual((code, self.signed_in, self.saved()), (1, [], {}))

    def test_with_no_production_deployment_that_is_ready_it_says_so(self):
        self.deployments = self.deployments[:1] + self.deployments[3:]
        code, out = self.run_tool(["--project", "site"], typed=["1", "host@example.com", ""])
        self.assertEqual((code, len(self.saved())), (1, 3))
        self.assertIn("site: the settings are saved, but no production deployment was found to start again.", out)
        self.assertFalse([args for args, _ in self.calls if args[0] == "redeploy"])

    def test_a_project_that_cannot_be_opened_stops_there(self):
        self.fails = "link --yes --project site "
        code, out = self.run_tool(["--project", "site-dev", "--project", "site", "--team", "my-team"], typed=["1", "host@example.com", ""])
        self.assertEqual(code, 1)
        self.assertIn("site: the Vercel tool could not open this project.", out)
        # The first project is saved but not started again: the two sites stay on one mail account, the old one.
        self.assertEqual(out.splitlines()[-1].split(". ")[-1], "Saved and not started again: site-dev.")
        self.assertEqual([c for c in (" ".join(args) for args, _ in self.calls) if c.startswith("redeploy")], [])

    def test_the_password_is_never_an_argument_and_never_printed(self):
        _, out = self.run_tool(["--project", "site"], typed=["2", "host@example.org", "other@example.com"])
        self.assertEqual(self.saved()["SMTP_PASSWORD"], PASSWORD)
        self.assertEqual(self.saved()["SMTP_TO"], "other@example.com")
        self.assertNotIn(PASSWORD, out)
        self.assertFalse([args for args, _ in self.calls if any(PASSWORD in str(arg) for arg in args)])
        self.assertEqual([args[2] for args, text in self.calls if text == PASSWORD], ["SMTP_PASSWORD"])

    def test_another_mail_service_is_asked_for_its_server_and_port(self):
        code, _ = self.run_tool(["--project", "site", "--no-redeploy"], typed=["3", "mail.example.com", "465", "me@example.com", ""])
        self.assertEqual(code, 0)
        self.assertEqual(self.saved(), {"SMTP_HOST": "mail.example.com", "SMTP_PORT": "465", "SMTP_USER": "me@example.com", "SMTP_PASSWORD": PASSWORD})
        self.assertFalse([args for args, _ in self.calls if args[0] in ("ls", "redeploy")])

    def test_a_sign_in_that_fails_saves_nothing(self):
        def refuse(account, message):
            raise smtplib.SMTPAuthenticationError(535, b"wrong password " + PASSWORD.encode())

        with mock.patch.object(mail_settings.mail, "deliver", refuse):
            code, out = self.run_tool(["--project", "site"], typed=["1", "host@example.com", ""])
        self.assertEqual(code, 1)
        self.assertEqual(out.splitlines()[-1], "Stopped. The mail server refused the user name or the password. Nothing was saved.")
        self.assertNotIn(PASSWORD, out)
        self.assertEqual([args for args, _ in self.calls if args[0] in ("link", "env", "redeploy")], [])

    def test_values_that_make_no_mail_account_save_nothing(self):
        code, out = self.run_tool(["--project", "site"], typed=["3", "mail.example.com", "99999", "me@example.com", ""])
        self.assertEqual((code, self.signed_in, self.saved()), (1, [], {}))
        self.assertIn("do not make a mail account", out)

    def test_a_save_that_fails_stops_and_names_the_project_and_the_setting(self):
        self.fails = "env add SMTP_PASSWORD"
        code, out = self.run_tool(["--project", "site-dev", "--project", "site"], typed=["1", "host@example.com", ""])
        self.assertEqual(code, 1)
        self.assertEqual(out.splitlines()[-1], "Stopped. site-dev: SMTP_PASSWORD was not saved. The settings before it were; the ones after it were not.")
        commands = [" ".join(args) for args, _ in self.calls]
        self.assertFalse([c for c in commands if c.startswith("redeploy") or c == "link --yes --project site"])

    def test_a_redeploy_that_fails_says_the_settings_are_saved(self):
        self.fails = "redeploy"
        code, out = self.run_tool(["--project", "site"], typed=["1", "host@example.com", ""])
        self.assertEqual((code, len(self.saved())), (1, 3))
        self.assertIn("site: the settings are saved, but the new deployment did not start.", out)

    def test_copying_from_another_project_asks_nothing_and_leaves_no_file(self):
        self.pulled = f'OTHER=1\nSMTP_HOST="smtp.mail.me.com"\nSMTP_PORT=587\nSMTP_USER=host@example.com\nSMTP_PASSWORD="{PASSWORD}"\nSMTP_FROM=\nSMTP_TO=to@example.com\n'
        code, out = self.run_tool(["--project", "site", "--from", "personal-site"], typed=[])
        self.assertEqual(code, 0)
        self.assertEqual(self.saved(), {"SMTP_HOST": "smtp.mail.me.com", "SMTP_PORT": "587", "SMTP_USER": "host@example.com", "SMTP_PASSWORD": PASSWORD, "SMTP_TO": "to@example.com"})
        self.assertNotIn(PASSWORD, out)
        self.assertEqual([folder for folder in self.folders if folder.exists()], [])

    def test_the_copy_reads_an_export_prefix_and_an_equals_sign_in_a_value(self):
        self.pulled = 'export SMTP_HOST="smtp.mail.me.com"\nexport SMTP_USER=host@example.com\nSMTP_PASSWORD="ab=cd=ef"\n'
        code, _ = self.run_tool(["--project", "site", "--from", "personal-site", "--no-redeploy"])
        self.assertEqual((code, self.saved()), (0, {"SMTP_HOST": "smtp.mail.me.com", "SMTP_USER": "host@example.com", "SMTP_PASSWORD": "ab=cd=ef"}))

    def test_the_copy_refuses_a_value_it_cannot_read_safely(self):
        for line in ('SMTP_TO="Pat \\"P\\" <m@example.com>"', 'SMTP_PASSWORD="ab\\ncd"', "SMTP_FROM='a \"b\" <c@example.com>'"):
            self.calls.clear()
            self.pulled = f"SMTP_HOST=smtp.mail.me.com\nSMTP_USER=host@example.com\nSMTP_PASSWORD={PASSWORD}\n{line}\n"
            code, out = self.run_tool(["--project", "site", "--from", "personal-site"])
            self.assertEqual((code, self.saved(), self.signed_in), (1, {}, []), line)
            self.assertIn("holds a quote or a backslash", out)
            self.assertNotIn(PASSWORD, out)

    def test_settings_that_cannot_be_pulled_stop_there(self):
        self.fails = "env pull"
        code, out = self.run_tool(["--project", "site", "--from", "personal-site"])
        self.assertEqual((code, self.saved()), (1, {}))
        self.assertIn("personal-site: its settings could not be read.", out)

    def test_a_project_with_no_readable_mail_settings_cannot_be_copied(self):
        self.pulled = "SMTP_HOST=\nSMTP_USER=\nOTHER=1\n"
        code, out = self.run_tool(["--project", "site", "--from", "personal-site"])
        self.assertEqual((code, self.saved(), self.signed_in), (1, {}, []))
        self.assertIn("personal-site: it has no mail settings that can be read.", out)

    def test_a_vercel_tool_that_is_not_signed_in_changes_nothing(self):
        self.fails = "whoami"
        code, out = self.run_tool(["--project", "site"])
        self.assertEqual((code, len(self.calls)), (1, 1))
        self.assertIn("not signed in", out)

    def test_no_vercel_tool_says_so(self):
        with mock.patch.object(mail_settings, "vercel", self.real_vercel), mock.patch("subprocess.run", side_effect=FileNotFoundError):
            code, out = self.run_tool(["--project", "site"])
        self.assertEqual(code, 1)
        self.assertIn("not installed", out)

    def test_a_value_goes_to_the_vercel_tool_on_standard_input(self):
        with mock.patch("subprocess.run") as run:
            run.return_value = mock.Mock(returncode=0, stdout="ok")
            answer = self.real_vercel(["env", "add", "SMTP_PASSWORD", "production"], cwd="/somewhere", text=PASSWORD)
        self.assertEqual(answer, (0, "ok"))
        self.assertEqual(run.call_args[0][0], ["vercel", "env", "add", "SMTP_PASSWORD", "production"])
        self.assertEqual((run.call_args.kwargs["input"], run.call_args.kwargs["cwd"]), (PASSWORD, "/somewhere"))


if __name__ == "__main__":
    unittest.main()
