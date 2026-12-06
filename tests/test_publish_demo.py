"""The tool that attaches a demo's recordings to a release: what it sends, what it refuses, and that nothing stays here.

No network and no GitHub: the `gh` command is a stand-in that records what it was asked.
"""

import hashlib
import importlib.util
import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("publish_demo", HERE / "tools" / "publish_demo.py")
publish_demo = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publish_demo)

REPO = "https://github.com/someone/some-repo"


class PublishDemoTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)
        # The repo the tool runs in. It asks git for the settings files, so the folder is a git repo.
        (self.tmp / "repo").mkdir()
        subprocess.run(["git", "init", "-q", str(self.tmp / "repo")], check=True)
        self.calls = []
        self.releases = {"v0.2.0"}  # the releases GitHub has
        self.uploaded = {}  # what was attached: name -> the file's text
        self.upload_fails = False
        self.arrived = {}  # a name here reached GitHub with this other text

    def gh(self, args):
        self.calls.append(args[:3])
        if args[:2] == ["release", "view"]:
            return (0, f"{REPO}/releases/tag/{args[2]}") if args[2] in self.releases else (1, "release not found")
        if args[:2] == ["release", "create"]:
            self.releases.add(args[2])
            self.created = args
            return 0, ""
        if args[:2] == ["release", "upload"]:
            if self.upload_fails:
                return 1, "HTTP 500"
            for name in args[3:-1]:
                self.uploaded[Path(name).name] = Path(name).read_text()
            self.flags = args[-1]
            return 0, ""
        if args[0] == "api":
            whole = {name: self.arrived.get(name, text) for name, text in self.uploaded.items()}
            return 0, json.dumps([{"name": name, "state": "uploaded", "digest": f"sha256:{hashlib.sha256(text.encode()).hexdigest()}"} for name, text in whole.items()])
        return 1, "unknown"

    def file(self, name, text="words"):
        path = self.tmp / name
        path.write_text(text)
        return path

    def publish(self, release, name, files):
        return publish_demo.publish(release, name, files, run=self.gh, root=self.tmp / "repo")

    def test_a_recording_and_its_script_go_up_as_they_are_under_the_demos_name(self):
        links = self.publish("v0.2.0", "release", [self.file("phone.mp4", "a recording"), self.file("demo.mjs", "// the demo")])
        self.assertEqual(self.uploaded, {"release-phone.mp4": "a recording", "release-demo.mjs": "// the demo"})
        self.assertEqual(links, [f"{REPO}/releases/download/v0.2.0/release-phone.mp4", f"{REPO}/releases/download/v0.2.0/release-demo.mjs"])
        self.assertEqual(self.flags, "--clobber")

    def test_nothing_of_a_published_file_stays_on_this_machine(self):
        files = [self.file("phone.mp4"), self.file("demo.mjs")]
        self.publish("v0.2.0", "release", files)
        self.assertEqual(sorted(path.name for path in self.tmp.iterdir() if path.is_file()), [])

    def test_a_file_stays_here_until_github_shows_it_whole(self):
        phone = self.file("phone.mp4", "a recording")
        self.arrived["release-phone.mp4"] = "half a record"
        with self.assertRaisesRegex(publish_demo.Stop, "phone.mp4 whole"):
            self.publish("v0.2.0", "release", [phone])
        self.assertTrue(phone.is_file())
        self.arrived.clear()
        self.publish("v0.2.0", "release", [phone])
        self.assertFalse(phone.exists())

    def test_the_first_pull_request_demo_makes_the_standing_pre_release(self):
        self.publish("demos", "pr-5-host-practice", [self.file("demo.mjs")])
        self.assertEqual(self.created[2:4], ["demos", "--prerelease"])
        self.assertIn("pr-5-host-practice-demo.mjs", self.uploaded)
        # A second demo finds it there, and does not make it again.
        self.calls.clear()
        self.publish("demos", "pr-6-other", [self.file("demo.mjs")])
        self.assertNotIn(["release", "create", "demos"], self.calls)

    def test_a_version_release_that_is_not_there_is_never_made_by_this_tool(self):
        script = self.file("demo.mjs")
        with self.assertRaises(publish_demo.Stop):
            self.publish("v9.9.9", "release", [script])
        self.assertEqual((self.uploaded, script.exists(), ["release", "create", "v9.9.9"] in self.calls), ({}, True, False))

    def test_a_failed_upload_keeps_the_files_here(self):
        self.upload_fails = True
        script = self.file("demo.mjs")
        with self.assertRaises(publish_demo.Stop) as stopped:
            self.publish("v0.2.0", "release", [script])
        self.assertIn("Nothing was removed", str(stopped.exception))
        self.assertTrue(script.exists())

    def test_two_files_for_one_name_send_nothing_and_remove_nothing(self):
        for folder in ("phone", "desktop"):
            (self.tmp / folder).mkdir()
        one, two = self.file("phone/demo.mjs", "// phone"), self.file("desktop/demo.mjs", "// desktop")
        with self.assertRaises(publish_demo.Stop):
            self.publish("demos", "pr-5", [one, two])
        self.assertEqual((self.calls, self.uploaded, one.exists(), two.exists()), ([], {}, True, True))

    def test_only_a_recording_or_a_script_is_attached_and_never_a_secret(self):
        (self.tmp / "repo" / ".env.local").write_text("INVITE_CODE=sesame-open-1234\nHOST_LINK=http://127.0.0.1:8765/?host=keys-to-the-house\n")
        # A raw recording is not attached either: the recorder gives the .mp4.
        for bad in (self.file(".env.local", "INVITE_CODE=x"), self.file("notes.txt"), self.file("data.json"), self.file("raw.webm")):
            with self.assertRaises(publish_demo.Stop):
                self.publish("demos", "pr-5", [bad])
        for words in ('goto("/?k=sesame-open-1234")', "const host = 'keys-to-the-house';"):
            script = self.file("demo.mjs", words)
            with self.assertRaises(publish_demo.Stop) as stopped:
                self.publish("demos", "pr-5", [script])
            self.assertNotIn("sesame", str(stopped.exception))
            self.assertNotIn("keys-to", str(stopped.exception))
            self.assertTrue(script.exists())
        # Other data under a video's name is read too, and a link to a file is not a file to attach.
        with self.assertRaises(publish_demo.Stop):
            self.publish("demos", "pr-5", [self.file("phone.mp4", "HOST=keys-to-the-house")])
        (self.tmp / "linked.mjs").symlink_to(self.file("real.mjs", "// fine"))
        with self.assertRaises(publish_demo.Stop):
            self.publish("demos", "pr-5", [self.tmp / "linked.mjs"])
        self.assertEqual((self.calls, self.uploaded), ([], {}))
        # The same script without the code goes up.
        self.publish("demos", "pr-5", [self.file("demo.mjs", "import { hostLink } from './chrome.mjs';")])
        self.assertIn("pr-5-demo.mjs", self.uploaded)

    def swapped_copy(self, text):
        """A copy that holds other bytes than the original did when it was first read."""
        real = shutil.copy2

        def copy(source, target, **flags):
            real(source, target, **flags)
            Path(target).write_text(text)

        return mock.patch.object(publish_demo.shutil, "copy2", copy)

    def test_the_scan_reads_the_bytes_that_are_sent_and_not_the_original(self):
        (self.tmp / "repo" / ".env.local").write_text("SITE_TOKEN=abcdefghijklmnop\n")
        phone = self.file("phone.mp4", "a clean recording")
        with self.swapped_copy("holds abcdefghijklmnop"), self.assertRaisesRegex(publish_demo.Stop, "holds the value of SITE_TOKEN"):
            self.publish("v0.2.0", "release", [phone])
        self.assertEqual(self.uploaded, {})

    def test_a_copy_that_is_not_what_the_manifest_names_is_refused(self):
        phone = self.file("phone.mp4", "a recording")
        recorded = {"phone.mp4": hashlib.sha256(b"a recording").hexdigest()}
        with self.swapped_copy("another film"), self.assertRaisesRegex(publish_demo.Stop, "phone.mp4 changed"), publish_demo.staged("pr-7", [phone], self.tmp / "repo", recorded):
            self.fail("the copies were handed on")

    def test_what_a_body_of_staged_copies_sends_is_what_was_recorded(self):
        phone = self.file("phone.mp4", "a recording")
        recorded = {"phone.mp4": hashlib.sha256(b"a recording").hexdigest()}
        with publish_demo.staged("pr-7", [phone], self.tmp / "repo", recorded) as copies:
            phone.write_text("another worktree's film")
            self.releases.add("demos")
            publish_demo.upload("demos", copies, self.gh)
        self.assertEqual(self.uploaded, {"pr-7-phone.mp4": "a recording"})

    def test_a_file_that_changes_during_the_upload_stays_here(self):
        phone = self.file("phone.mp4", "a recording")

        def changes_during_upload(args):
            if args[:2] == ["release", "upload"]:
                phone.write_text("another worktree's film")
            return self.gh(args)

        publish_demo.publish("v0.2.0", "release", [phone], run=changes_during_upload, root=self.tmp / "repo")
        self.assertEqual(self.uploaded, {"release-phone.mp4": "a recording"})
        self.assertEqual(phone.read_text(), "another worktree's film")

    def test_a_secret_in_a_settings_file_at_any_depth_is_never_sent(self):
        repo = self.tmp / "repo"
        (repo / "backend").mkdir()
        (repo / ".gitignore").write_text(".env*\n!.env.example\n")
        (repo / "backend" / ".env.local").write_text("INVITE_CODE=deep-sesame-5678\n")
        (repo / ".env.example").write_text("INVITE_CODE=replace-this-code\n")
        with self.assertRaises(publish_demo.Stop) as stopped:
            self.publish("demos", "pr-5", [self.file("demo.mjs", 'goto("/?k=deep-sesame-5678")')])
        self.assertIn("backend/.env.local", str(stopped.exception))
        self.assertNotIn("deep-sesame", str(stopped.exception))
        # The example file holds no secret: its words may be in a script.
        self.publish("demos", "pr-5", [self.file("demo.mjs", "// replace-this-code")])
        self.assertIn("pr-5-demo.mjs", self.uploaded)

    def settings(self, text):
        repo = self.tmp / "repo"
        (repo / ".env.local").write_text(text)
        return publish_demo.secret_values(repo)

    def test_run_from_a_worktree_it_also_reads_the_main_checkouts_settings(self):
        repo = self.tmp / "repo"
        git = ["git", "-C", str(repo), "-c", "user.name=t", "-c", "user.email=t@example.com"]
        (repo / ".gitignore").write_text(".env*\n")
        subprocess.run([*git, "add", "."], check=True)
        subprocess.run([*git, "commit", "-q", "-m", "one"], check=True)
        tree = self.tmp / "tree"
        subprocess.run([*git, "worktree", "add", "-q", str(tree), "-b", "feature"], check=True)
        (repo / ".env.sites.local").write_text("DEV_HOST_LINK=https://x.example/?host=only-in-main-1234\n")
        script = self.file("demo.mjs", 'goto("/?host=only-in-main-1234")')
        with self.assertRaises(publish_demo.Stop) as stopped:
            publish_demo.publish("demos", "pr-5", [script], run=self.gh, root=tree)
        self.assertIn("DEV_HOST_LINK (.env.sites.local)", str(stopped.exception))
        self.assertNotIn("only-in-main", str(stopped.exception))

    def test_the_password_in_a_database_link_is_a_secret(self):
        found = self.settings("DEV_DATABASE_URL=postgresql://user.projectref:s3cret-w%40rd@db.example:5432/postgres\n")
        self.assertEqual(set(found), {"s3cret-w%40rd", "s3cret-w@rd"})
        self.assertEqual(found["s3cret-w@rd"], "DEV_DATABASE_URL (.env.local)")

    def test_a_line_that_is_not_name_equals_value_prints_no_part_of_itself(self):
        (self.tmp / "repo" / ".env.local").write_text("curl https://u:Pass@h/?TOKEN=abcdefgh12\n")
        with self.assertRaises(publish_demo.Stop) as stopped:
            self.publish("demos", "pr-5", [self.file("demo.mjs", "// abcdefgh12")])
        said = str(stopped.exception)
        self.assertIn("a line (.env.local)", said)
        for part in ("curl", "https", "Pass", "TOKEN", "abcdefgh12"):
            self.assertNotIn(part, said)

    def test_a_note_after_a_value_is_not_part_of_the_value(self):
        self.assertEqual(set(self.settings("INVITE_CODE=sesame-open # the code for dev\n")), {"sesame-open"})

    def test_a_hash_inside_quotes_is_part_of_the_value(self):
        self.assertEqual(set(self.settings('HOST_CODE="sesame # open" # the note\n')), {"sesame # open"})

    def test_a_project_ref_is_an_identifier_and_not_a_secret(self):
        self.assertEqual(self.settings("PROD_SUPABASE_REF=abcdefghijklmnop\nSUPABASE_URL=https://abcdefghijklmnop.supabase.co\n"), {})

    def test_a_link_that_cannot_be_read_is_taken_as_a_plain_value(self):
        # With a name that has no secret word too: the password inside such a link cannot be picked out.
        self.assertEqual(set(self.settings("SOME_TOKEN=https://[not-a-host/\n")), {"https://[not-a-host/"})
        self.assertEqual(set(self.settings("DEV_DATABASE_URL=postgresql://u:fake-pass@[bad/db\n")), {"postgresql://u:fake-pass@[bad/db"})

    def test_a_folder_that_git_cannot_list_sends_nothing(self):
        # With no list of the settings files, no file is known to be free of a secret.
        (self.tmp / "no-repo").mkdir()
        with self.assertRaises(publish_demo.Stop):
            publish_demo.publish("demos", "pr-5", [self.file("demo.mjs", "// fine")], run=self.gh, root=self.tmp / "no-repo")
        self.assertEqual(self.uploaded, {})

    def test_a_bad_name_or_a_missing_file_asks_github_nothing(self):
        for release, name, files in (("main", "release", [self.file("a.mjs")]), ("demos", "../up", [self.file("b.mjs")]), ("demos", "Has Space", [self.file("c.mjs")]), ("demos", "pr.5", [self.file("d.mjs")]), ("demos", "pr-5", [self.tmp / "missing.webm"]), ("demos", "pr-5", [])):
            with self.assertRaises(publish_demo.Stop):
                self.publish(release, name, files)
        self.assertEqual(self.calls, [])


if __name__ == "__main__":
    unittest.main()
