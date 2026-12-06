"""The architecture-map skill: its own tests run here too, its folder stands alone, and this repo's diagram is current.

The skill is JavaScript. Its rules are tested by Node's own test runner, with made-up models and no browser.
This file runs those tests inside the Python suite, so one command (and GitHub's checks) covers them.
"""

import re
import shutil
import subprocess
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
SKILL = HERE / ".claude" / "skills" / "architecture-map"
BUILD = ["node", str(SKILL / "scripts" / "build.mjs")]
OURS = ["docs/architecture.json", "--doc", "docs/architecture.md", "--readme", "README.md"]


@unittest.skipUnless(shutil.which("node"), "Node is not installed")
class ArchitectureMapSkillTest(unittest.TestCase):
    def test_the_skills_own_tests_pass(self):
        done = subprocess.run(["node", "--test", str(SKILL / "scripts" / "model.test.mjs")], capture_output=True, text=True, check=False)
        passed = int((re.search(r"^# pass (\d+)$", done.stdout, re.MULTILINE) or [0, 0])[1])
        self.assertEqual((done.returncode, passed > 10), (0, True), done.stdout[-2000:])

    def test_this_repos_diagram_is_current_and_every_file_it_names_is_there(self):
        # The model is checked first (a part that names a file that has moved is a fault), then the doc and
        # the README block are compared with what the model gives. Nothing is written.
        done = subprocess.run([*BUILD, *OURS, "--check"], cwd=HERE, capture_output=True, text=True, check=False)
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)

    def test_a_model_with_a_fault_writes_nothing(self):
        import json
        import tempfile

        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            model = json.loads((SKILL / "assets" / "example.json").read_text(encoding="utf-8"))
            model["views"][0]["from"] = "code"  # now every part must name files that are there, and none is
            (folder / "model.json").write_text(json.dumps(model), encoding="utf-8")
            done = subprocess.run([*BUILD, "model.json", "--doc", "out.md", "--html", "out.html"], cwd=folder, capture_output=True, text=True, check=False)
            self.assertEqual(done.returncode, 1)
            self.assertIn("which is not there", done.stderr)
            self.assertEqual(sorted(path.name for path in folder.iterdir()), ["model.json"])


    def test_a_readme_with_no_markers_leaves_no_new_doc_behind(self):
        import tempfile

        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / "model.json").write_text((SKILL / "assets" / "example.json").read_text(encoding="utf-8"), encoding="utf-8")
            (folder / "README.md").write_text("# A repo\n\nNo markers here.\n", encoding="utf-8")
            done = subprocess.run([*BUILD, "model.json", "--doc", "out.md", "--readme", "README.md"], cwd=folder, capture_output=True, text=True, check=False)
            self.assertEqual(done.returncode, 1)
            self.assertIn("markers", done.stderr)
            self.assertEqual(sorted(path.name for path in folder.iterdir()), ["README.md", "model.json"])
            # An option with its value missing is refused before anything is read or written.
            done = subprocess.run([*BUILD, "model.json", "--doc", "--readme", "README.md"], cwd=folder, capture_output=True, text=True, check=False)
            self.assertEqual((done.returncode, sorted(path.name for path in folder.iterdir())), (1, ["README.md", "model.json"]))


class ArchitectureMapFolderTest(unittest.TestCase):
    def test_the_folder_reads_nothing_outside_itself(self):
        # Copying the folder into another repo is the whole install: no script may import from the repo around it.
        for path in sorted(SKILL.rglob("*.mjs")):
            code = "\n".join(line for line in path.read_text(encoding="utf-8").splitlines() if not line.lstrip().startswith("//"))
            # An import ends its line (`... from "x";`), or is `import "x"` or `import("x")`.
            # The word "from" before a quoted value inside a message is not one.
            found = re.findall(r"""\bfrom\s*["']([^"']+)["']\s*;?\s*$|\bimport\s*\(?\s*["']([^"']+)["']""", code, re.MULTILINE)
            for target in (one or two for one, two in found):
                inside = target.startswith("node:") or (target.startswith(("./", "../")) and (path.parent / target).resolve().is_relative_to(SKILL))
                self.assertTrue(inside, f"{path.name} imports {target}")


if __name__ == "__main__":
    unittest.main()
