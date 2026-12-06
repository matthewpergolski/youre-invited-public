"""The Mermaid check: each diagram in a Markdown file is parsed by Mermaid itself, in Chrome.

These tests start Chrome and load Mermaid from cdn.jsdelivr.net, as the check does.
"""

from __future__ import annotations

import os
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = ROOT / "tests" / "browser" / "mermaid.mjs"

SEMICOLON = """# A sequence

```mermaid
sequenceDiagram
    participant Guest
    participant Server
    Guest->>Server: send the reply; then wait
```
"""

LINKS = """# A participant named Links

```mermaid
sequenceDiagram
    participant Links
    participant Server
    Links->>Server: share the link
```
"""

GOOD = """# Two good diagrams

```mermaid
flowchart LR
    A[Before] --> B[After]
```

Some words between.

```mermaid
sequenceDiagram
    participant Host
    participant Server
    Host->>Server: share the link, then wait
```
"""

PLAIN = "# No diagram\n\nOnly words, and `mermaid` as a word.\n"

BAD = "sequenceDiagram\n    participant A\n    participant B\n    A->>B: send; then wait\n"

# Fences GitHub draws that the check must also read: indented in a list, tildes, four backticks, a space
# before the word, and a capital letter.
OTHER_FENCES = {
    "in-a-list.md": "- A step:\n\n    ```mermaid\n" + "".join("    " + line + "\n" for line in BAD.splitlines()) + "    ```\n",
    "tildes.md": "~~~mermaid\n" + BAD + "~~~\n",
    "four-backticks.md": "````mermaid\n" + BAD + "````\n",
    "space.md": "``` mermaid\n" + BAD + "```\n",
    "capital.md": "```Mermaid\n" + BAD + "```\n",
}


def check(*paths: Path, env: dict | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(["node", str(SCRIPT), *map(str, paths)], capture_output=True, text=True, check=False, env=env, timeout=120)


class MermaidCheckTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.folder = tempfile.TemporaryDirectory()
        folder = Path(cls.folder.name)
        cls.files = {}
        texts = {"semicolon.md": SEMICOLON, "links.md": LINKS, "good.md": GOOD, "plain.md": PLAIN, **OTHER_FENCES}
        # A body edited in GitHub's page often has Windows line ends.
        texts["good-crlf.md"] = GOOD.replace("\n", "\r\n")
        for name, text in texts.items():
            (folder / name).write_bytes(text.encode("utf-8"))
            cls.files[name] = folder / name

    @classmethod
    def tearDownClass(cls):
        cls.folder.cleanup()

    def test_a_semicolon_in_a_message_and_a_participant_named_links_fail_and_good_files_pass(self):
        done = check(*self.files.values())
        self.assertEqual(done.returncode, 1, done.stdout + done.stderr)
        self.assertIn("semicolon.md:3", done.stdout)
        self.assertIn("links.md:3", done.stdout)
        self.assertNotIn("good.md", done.stdout)
        self.assertNotIn("plain.md", done.stdout)

    def test_good_diagrams_and_a_file_with_no_diagram_pass(self):
        done = check(self.files["good.md"], self.files["plain.md"])
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)

    def test_a_bad_diagram_is_found_in_every_fence_github_draws(self):
        for name in OTHER_FENCES:
            with self.subTest(name):
                done = check(self.files[name])
                self.assertEqual(done.returncode, 1, done.stdout + done.stderr)
                self.assertIn(name, done.stdout)

    def test_windows_line_ends_do_not_fail_a_good_diagram(self):
        done = check(self.files["good-crlf.md"])
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)

    def test_chrome_that_will_not_start_fails_with_a_plain_message_after_a_second_try(self):
        done = check(self.files["good.md"], env={**os.environ, "CHROME_PATH": "/nonexistent/chrome"})
        self.assertEqual(done.returncode, 2, done.stdout + done.stderr)
        self.assertIn("Could not start Chrome at /nonexistent/chrome", done.stdout)

    def test_mermaid_out_of_reach_fails_with_a_plain_message(self):
        done = check(self.files["good.md"], env={**os.environ, "MERMAID_URL": "http://127.0.0.1:9/mermaid.min.js"})
        self.assertEqual(done.returncode, 2, done.stdout + done.stderr)
        self.assertIn("Could not load Mermaid", done.stdout + done.stderr)


if __name__ == "__main__":
    unittest.main()
