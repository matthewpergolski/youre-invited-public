"""A skill works in any repo: it names nothing of this app. What a skill must know about this project is in
docs/working/skills.md, one section for each skill."""

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FACTS = ROOT / "docs" / "working" / "skills.md"

# This app's own words: its people, its screens, its data, where it runs, and its files and tools. A skill that
# needs one of these has a fact of this project in it: the fact belongs in docs/working/skills.md.
THIS_APP = re.compile(
    r"\bguests?\b|\b(are|or|to) the host\b|\bthe host (can|will|sees|or|view)\b|\bhost (mode|link|code)\b|\blink codes?\b|(?<!font-)\bfamil(y|ies)\b|\bdish(es)?\b|\brsvps?\b"
    r"|\binvited\b|\binvitations?\b|\bLinks panel\b|thanksgiving|pergolski|zztest|gob+le"
    r"|vercel|supabase|umami|youre-invited|\.env\.sites|\b8765\b|INVITE_CODE|HOST_CODE|GUEST_LINK"
    r"|tests/browser|\binvite/|private/index|\btools/\w+\.py",
    re.IGNORECASE,
)


def texts() -> dict[Path, str]:
    """Every file of the skills and the agents that is text, whatever its name: a file that is not text is a
    picture or a sound, and names nothing."""
    found = {}
    for folder in ("skills", "agents"):
        for file in sorted((ROOT / ".claude" / folder).rglob("*")):
            if file.is_file() and "node_modules" not in file.parts:
                try:
                    found[file] = file.read_text(encoding="utf-8")
                except UnicodeDecodeError:
                    continue
    return found


class SkillsNameNoAppTest(unittest.TestCase):
    def test_no_skill_and_no_agent_names_this_app(self):
        self.assertGreater(len(texts()), 20)
        found = []
        for file, text in texts().items():
            for number, line in enumerate(text.splitlines(), 1):
                for word in THIS_APP.finditer(line):
                    found.append(f"{file.relative_to(ROOT)}:{number}: {word.group(0)!r}")
        self.assertEqual(found, [], "A skill names this app. Say it in words that fit any repo, and put the fact in docs/working/skills.md:\n" + "\n".join(found))

    def test_the_check_knows_this_apps_words(self):
        # The check itself: a line of the kind that was in the skills is found, and a plain line is not.
        for line in ("what the host can now see", "You are the host.", "Reply to the host by November 1", "Do not open the Links panel", "uv run tools/hand_back.py <slug>", "the made-up family names", "`VERSION` in `invite/config.py`"):
            self.assertRegex(line, THIS_APP)
        for line in ("font-family: var(--body);", "for a host that adds its own", "the host process opens the socket", "the tools the project names", "localhost", "the memory check that `CLAUDE.md` names"):
            self.assertNotRegex(line, THIS_APP)

    def test_a_file_of_any_name_is_read(self):
        # A setting file or a script with no ending can name this app as well as a page of words can.
        names = {file.suffix for file in texts()}
        self.assertTrue({".md", ".mjs", ".toml", ".json"} <= names, names)

    def test_a_skill_that_reads_this_projects_facts_has_its_section(self):
        sections = set(re.findall(r"^## (.+)$", FACTS.read_text(encoding="utf-8"), re.MULTILINE))
        readers = []
        for file, text in texts().items():
            if "docs/working/skills.md" in text:
                name = file.parent.name if file.name == "SKILL.md" else file.stem
                readers.append(name)
                self.assertIn(name, sections, f"{file.relative_to(ROOT)} reads docs/working/skills.md, which has no section `## {name}`")
        # The skills that held this app's facts before they moved out.
        for name in ("release", "demo", "implement-feature", "retro"):
            self.assertIn(name, readers, f"{name} no longer says where it reads this project's facts")


if __name__ == "__main__":
    unittest.main()
