"""The working memory moved into the memory tool's facts (2026-11-12): the log, the decisions, the roadmap's later and to-decide lists.

No tracked file sends an agent to one of those notes, or to the note search that read them, so a reader does not open a note that is gone.
"""

import re
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GONE = re.compile(r"(?<![\w-])(?:log|decisions|decisions-archive|later|to-decide)\.md\b|recall\.py")


class MemoryNotesMovedTest(unittest.TestCase):
    def test_no_tracked_file_names_a_note_that_moved_into_the_facts(self):
        tracked = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split()
        found = []
        for name in tracked:
            path = ROOT / name
            if name == Path(__file__).relative_to(ROOT).as_posix() or not path.is_file():
                continue
            text = path.read_text(encoding="utf-8", errors="ignore")
            found += [f"{name}:{n}" for n, line in enumerate(text.splitlines(), start=1) if GONE.search(line)]
        self.assertEqual(found, [], "These lines name a note that is now facts: point them at `memory search` or `memory add`.")


if __name__ == "__main__":
    unittest.main()
