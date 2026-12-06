"""CLAUDE.md is loaded into every session. It stays small by pointing at the detail; these tests hold what must stay in it."""

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RULES = (ROOT / "CLAUDE.md").read_text(encoding="utf-8")

# The rules that must be in front of the agent in every session: no tool can check them, and breaking one costs most.
# Each is a whole sentence, and must start one: a phrase inside another sentence ("it is not true that ...") does not count.
MUST_STAY = (
    "Never write a secret there.",
    "The code and git win over every note.",
    "Only the developer accepts one, after reading its text.",
    "An agent never writes that line on its own.",
    "The lead agent holds the queue, reads each result, and does every merge.",
    "A feature merges only after its full check pass, its review, and the checks on its pull request.",
    "Never: commit secrets;",
)
# What to read, and when. These were in the file before the detail moved out; a pointer that opens only
# "before you write" would not bring an agent to them in time.
MOMENTS = (
    "Before you run tests or touch a site",
    "Before you reverse something: `memory search --all",
    "When you plan",
    "To learn what a feature was meant to do",
    # The search of the bank: both moments, and the command itself.
    "- Before you say a thing cannot be done, and when told it was done before: `memory search --all \"<words>\"`",
    # A squash body is written at the merge, and only the lead's own check reads it then.
    "- Before you merge: read `docs/working/merge-attribution.md` (squash; no AI trailers).",
)


class RulesFileTest(unittest.TestCase):
    def test_every_file_the_rules_point_at_is_there(self):
        named = re.findall(r"`((?:docs|tools|\.claude|\.github)/[\w./-]+)`", RULES)
        self.assertGreaterEqual(len([name for name in named if name.startswith("docs/working/")]), 3)
        for name in named:
            self.assertTrue((ROOT / name).exists(), f"CLAUDE.md points at {name}, which is not there")

    def test_the_rules_that_must_never_break_are_in_the_file_itself(self):
        flat = " ".join(RULES.split())
        for rule in MUST_STAY:
            self.assertRegex(flat, r"(?:^|[.:] |- )" + re.escape(rule), f"This rule left CLAUDE.md, or no longer starts a sentence: {rule!r}. It must stay where every session reads it.")

    def test_the_file_says_what_to_read_at_each_moment(self):
        for moment in MOMENTS:
            self.assertIn(moment, RULES, f"CLAUDE.md no longer says what to read at this moment: {moment!r}")

    def test_each_pointer_names_its_moment(self):
        # A pointer that does not say when to follow it is not followed.
        for line in RULES.splitlines():
            if "docs/working/" in line:
                self.assertRegex(line, r"\b(Before|When|At)\b", line)

    def test_the_file_stays_small(self):
        # 1,373 words on 2026-10-05, before the detail moved out. A rise past this is a decision, not a habit.
        self.assertLessEqual(len(RULES.split()), 850)

    def test_the_sections_that_other_files_name_keep_their_headings(self):
        for heading in ("## Memory bank", "## Several features at once", "## Decision records", "## Boundaries"):
            self.assertIn(heading, RULES)


if __name__ == "__main__":
    unittest.main()
