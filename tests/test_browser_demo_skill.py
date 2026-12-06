"""The browser-demo skill: its own tests run here too, and its folder stands alone.

The skill is JavaScript. Its rules are tested by Node's own test runner, with made-up machines and no browser.
This file runs those tests inside the Python suite, so one command (and GitHub's checks) covers them.
"""

import importlib.util
import io
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
SKILL = HERE / ".claude" / "skills" / "browser-demo"


class BrowserDemoSkillTest(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "Node is not installed")
    def test_the_skills_own_tests_pass(self):
        done = subprocess.run(["node", "--test", str(SKILL / "scripts" / "lib.test.mjs")], capture_output=True, text=True, check=False)
        passed = int((re.search(r"^# pass (\d+)$", done.stdout, re.MULTILINE) or [0, 0])[1])
        self.assertEqual((done.returncode, passed > 10), (0, True), done.stdout[-2000:])
        # The tests of each part must be among them: a count alone would not notice a part's tests being removed.
        for name in ("a caption stays long enough to read", "a target named by its words", "the words to speak never go on a command line", "the voice runs at the versions that are locked", "in a recording each caption's sound starts"):
            self.assertIn(name, done.stdout)

    def test_the_folder_reads_nothing_outside_itself(self):
        # Copying the folder into another repo is the whole install: no script may import from the repo around it.
        for path in sorted(SKILL.rglob("*.mjs")):
            code = "\n".join(line for line in path.read_text(encoding="utf-8").splitlines() if not line.lstrip().startswith("//"))
            # An import ends its line (`... from "x";`), or is `import "x"` or `import("x")`.
            # The word "from" in other code (`Buffer.from("...")`) or in a message is not one.
            found = re.findall(r"""\bfrom\s+["']([^"']+)["']\s*;?\s*$|\bimport\s*\(?\s*["']([^"']+)["']""", code, re.MULTILINE)
            for target in (one or two for one, two in found):
                inside = target.startswith("node:") or (target.startswith("./") and (path.parent / target).resolve().is_relative_to(SKILL))
                self.assertTrue(inside, f"{path.name} imports {target}")

    def test_the_voice_is_one_package_at_one_exact_version_with_every_package_under_it_locked(self):
        voice = SKILL / "voice"
        wanted = re.search(r'dependencies = \["mlx-audio==([0-9.]+)"\]', (voice / "pyproject.toml").read_text(encoding="utf-8"))
        self.assertIsNotNone(wanted, "the voice's package must be named with == and one version")
        lock = (voice / "uv.lock").read_text(encoding="utf-8")
        self.assertIn(f'name = "mlx-audio"\nversion = "{wanted[1]}"', lock)
        # Every package in the lock has a version and at least one checksum.
        packages = lock.split("[[package]]")[1:]
        self.assertGreater(len(packages), 20)
        for package in packages:
            if 'source = { virtual = "." }' in package:
                continue
            self.assertRegex(package, r'version = "[^"]+"')
            self.assertIn("sha256:", package, package[:80])

    def test_the_voices_models_are_fetched_at_fixed_revisions_and_no_other_model_is(self):
        spec = importlib.util.spec_from_file_location("speak", SKILL / "voice" / "speak.py")
        speak = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(speak)
        self.assertIn(speak.MODEL, speak.PINNED)
        # One list of models for the runner and for the set-up check: voice/models.json.
        listed = json.loads((SKILL / "voice" / "models.json").read_text(encoding="utf-8"))
        self.assertEqual((speak.MODEL, speak.PINNED), (listed["speaks"], listed["revisions"]))
        for repo, revision in speak.PINNED.items():
            self.assertRegex(revision, r"^[0-9a-f]{40}$", repo)
            self.assertEqual(speak.revision_for(repo), revision)
        with self.assertRaises(PermissionError):
            speak.revision_for("someone/another-model")
        # A fetch made through the wrapper names the fixed revision, whatever the caller asked for.
        asked = []
        fetch = speak.pin(lambda repo, *args, **kwargs: asked.append((repo, kwargs)) or "a path")
        self.assertEqual(fetch(speak.MODEL, revision="main"), "a path")
        self.assertEqual(fetch(repo_id="mlx-community/S3TokenizerV2"), "a path")
        self.assertEqual([kwargs["revision"] for _, kwargs in asked], [speak.PINNED[speak.MODEL], speak.PINNED["mlx-community/S3TokenizerV2"]])
        with self.assertRaises(PermissionError):
            fetch("someone/another-model")

    def test_the_instructions_offer_the_voices_download_and_wait_for_a_yes(self):
        text = (SKILL / "SKILL.md").read_text(encoding="utf-8")
        self.assertTrue((SKILL / "scripts" / "voice-setup.mjs").is_file())
        for needed in ("scripts/voice-setup.mjs", "ask. On a yes, run it again with `--yes`", "A demo downloads nothing by itself", "To remove it all", "voice-setup.mjs --forget", "**To delete a demo is to delete every part of it**"):
            self.assertIn(needed, text)
        # The set-up downloads only on the path that --yes opens.
        setup = (SKILL / "scripts" / "voice-setup.mjs").read_text(encoding="utf-8")
        self.assertLess(setup.index('process.argv.includes("--yes")'), setup.index('"sync"'))

    def test_the_voice_that_stays_loaded_answers_each_request_with_one_line_and_survives_a_fault(self):
        spec = importlib.util.spec_from_file_location("speak", SKILL / "voice" / "speak.py")
        speak = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(speak)
        made = []

        def make(text, output_path, file_prefix):
            if "break" in text:
                raise RuntimeError("the model fell over")
            made.append((text, output_path, file_prefix))

        requests = [
            json.dumps({"id": 1, "text": "First caption.", "output_path": "/sounds", "file_prefix": "a"}) + "\n",
            "\n",
            "this is not a request\n",
            json.dumps({"id": 2, "text": "Please break.", "output_path": "/sounds", "file_prefix": "b"}) + "\n",
            json.dumps({"id": 3, "text": "Last caption.", "output_path": "/sounds", "file_prefix": "c"}) + "\n",
        ]
        answers = io.StringIO()
        speak.serve(requests, answers, make)
        lines = [json.loads(line) for line in answers.getvalue().splitlines()]
        self.assertEqual([line["ok"] for line in lines], [True, False, False, True])
        # Each answer names the request it answers; a line that was not a request has no number to name.
        self.assertEqual([line["id"] for line in lines], [1, None, 2, 3])
        self.assertIn("the model fell over", lines[2]["how"])
        self.assertEqual(made, [("First caption.", "/sounds", "a"), ("Last caption.", "/sounds", "c")])
        # The words of a caption are in no answer: an answer says only whether the sound was made.
        self.assertNotIn("caption", answers.getvalue())

    def test_this_apps_helper_is_a_wrapper_on_the_skills_helper(self):
        # One implementation of the caption, the ring, and the recorder: the skill's.
        wrapper = (HERE / "tests" / "browser" / "demo.mjs").read_text(encoding="utf-8")
        self.assertIn(".claude/skills/browser-demo/scripts/demo.mjs", wrapper)
        for own in ("page.screencast", "demo-caption", "scrollIntoView"):
            self.assertNotIn(own, wrapper)

    def test_a_demo_script_cannot_switch_off_this_apps_guard_on_its_link_codes(self):
        # The script's options are spread first, so this app's start of Chrome and its pattern always win.
        wrapper = (HERE / "tests" / "browser" / "demo.mjs").read_text(encoding="utf-8")
        self.assertRegex(wrapper, r"=> open\(\{[^{}]*\.\.\.options,\s*launch,\s*refuse:\s*/\[\?&\]\(k\|host\)=/\s*\}\);")

    def test_this_apps_demos_are_at_phone_size_unless_a_script_names_another(self):
        # The helper's own standard is a desktop. This app says "phone" in one place, before the script's options,
        # so a script can still ask for a desktop.
        wrapper = (HERE / "tests" / "browser" / "demo.mjs").read_text(encoding="utf-8")
        self.assertRegex(wrapper, r"open\(\{\s*standard:\s*\"phone\",\s*\.\.\.options,")


if __name__ == "__main__":
    unittest.main()
