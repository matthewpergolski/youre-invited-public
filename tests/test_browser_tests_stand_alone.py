"""Every browser test starts from a known place, so the workers of a run can take the tests in any order.

The tests run side by side (frontend/playwright.config.ts, `fullyParallel`). A test that reads what the test before it
left passes or fails by the order the workers happen to take: so each test that asks the server for the event starts
from `aFreshEvent` or `aStoryEvent` (frontend/e2e/fresh.ts), in a `test.beforeEach` or in its own body.
"""

from __future__ import annotations

import re
import unittest
from pathlib import Path

E2E = Path(__file__).resolve().parent.parent / "frontend" / "e2e"
RESET = re.compile(r"\b(?:aFreshEvent|aStoryEvent)\b")
# A file whose tests never reach the server: nothing of the event to start from. Each with the reason.
NO_SERVER = {
    "narrate.spec.ts": "the pacer and the opening checks, on pages the test writes itself (setContent)",
    "page-checks.spec.ts": "the page checks, on a made-up site that page.route answers",
}


def tests_in(text: str) -> list[str]:
    starts = [found.start() for found in re.finditer(r"^\s*test\(", text, re.MULTILINE)]
    return [text[start:end] for start, end in zip(starts, [*starts[1:], len(text)], strict=True)]


def starts_fresh(text: str) -> bool:
    if re.search(r"\bdemo\(", text) and 'from "./narrate"' in text:
        return True
    found = tests_in(text)
    hook = text.find("test.beforeEach(")
    if hook >= 0 and RESET.search(text[hook : text.find(found[0]) if found else None]):
        return True
    return bool(found) and all(RESET.search(one) for one in found)


class EveryTestStartsFreshTest(unittest.TestCase):
    def test_each_spec_story_and_hunt_starts_from_the_made_up_event_or_never_asks_the_server(self):
        files = sorted([*E2E.glob("*.spec.ts"), *E2E.glob("*.demo.ts"), *E2E.glob("hunt/*.hunt.ts")])
        self.assertGreater(len(files), 100)
        for path in files:
            with self.subTest(path.name):
                if path.name in NO_SERVER:
                    self.assertNotRegex(path.read_text(encoding="utf-8"), r"page\.goto\([`\"]/|baseURL|request\.get\([`\"]/")
                    continue
                self.assertTrue(starts_fresh(path.read_text(encoding="utf-8")), f"{path.name}: start each test with aFreshEvent or aStoryEvent (frontend/e2e/fresh.ts)")

    def test_a_story_starts_from_the_story_event(self):
        demo = (E2E / "narrate.ts").read_text(encoding="utf-8").split("export function demo(", 1)[1]
        self.assertIn("aStoryEvent();", demo.split("\n}\n", 1)[0])

    def test_the_rule_sees_a_test_that_starts_from_what_another_left(self):
        self.assertFalse(starts_fresh('test("one", async () => { aFreshEvent(); });\ntest("two", async ({ page }) => { await page.goto("/"); });\n'))
        self.assertTrue(starts_fresh('test.beforeEach(aFreshEvent);\ntest("two", async ({ page }) => { await page.goto("/"); });\n'))
        self.assertTrue(starts_fresh('test.beforeEach(async ({ context }) => {\n  aFreshEvent();\n});\ntest("two", async () => {});\n'))


if __name__ == "__main__":
    unittest.main()
