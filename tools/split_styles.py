"""Cut the page's one stylesheet into a file for each part, with no change to the built CSS.

    uv run tools/split_styles.py

It reads `frontend/src/styles.css` whole, cuts it at the first line of each part in PARTS, writes each part to
`frontend/src/styles/<part>`, and writes `styles.css` again as its first `@import` and one `@import` for each part, in
the same order. The cascade keeps its order, so the built CSS does not change by a byte. A `styles.css` that already
imports its parts is left as it is.

A branch that changed the old `styles.css` takes in the split this way:
1. Merge the commit before the split.
2. Build (`cd frontend && bun run build`), and keep a copy of the built CSS (`backend/web_build/assets/main-*.css`).
3. Merge the split, and keep the branch's own `styles.css` (`git checkout --ours frontend/src/styles.css`).
4. Run this tool. It cuts the branch's stylesheet, with its change, into the parts.
5. Build again, and `cmp` the built CSS with the copy. They must be the same: that proves the parts kept the change.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "frontend" / "src"
STYLES = SRC / "styles.css"
FOLDER = SRC / "styles"

# Each part, in the cascade's order: its file in styles/, and how the first line of styles.css that it holds starts
# (with the lines after it, where one line is not enough).
# A part holds every line up to the next part's first line. Its first line has an empty line over it, so a comment
# never goes to a part apart from its rule. tools/affected_specs.py says which parts of the page each part styles.
PARTS: tuple[tuple[str, str], ...] = (
    ("base.css", "/* The invitation's look."),
    ("card.css", ".card {"),
    ("card-top.css", "/* The eyebrow, with the button that changes the look"),
    ("countdown.css", "/* The small label of the days to go"),
    ("card-foot.css", "/* The foot of the card"),
    ("speech.css", "/* What a turkey says"),
    ("thanks-turkey.css", '/* One more beside "Thank you"'),
    ("card-lines.css", ":root {"),
    ("form.css", "/* ---- The reply form."),
    ("dishes.css", "/* The dishes: an even grid"),
    ("thanks.css", "/* ---- The thanks. ---- */"),
    ("dinner-table.css", "/* The dinner table"),
    ("calendar.css", "/* Add it to your calendar"),
    ("answers-card.css", ".answers-card {"),
    ("scene.css", "/* A guest who asked for less motion gets none of it. */"),
    ("reveal.css", "/* ---- The reveal"),
    ("page-room.css", "@media (max-width: 420px) {\n  /* The gutters keep their width"),
    ("flight.css", "/* ---- The flight"),
    ("landed.css", "/* After the flight the card's lines rise into place"),
    ("reduced-motion.css", "/* A person who asked for less motion"),
    ("host-bar.css", "/* ---- Host mode."),
    ("invitations.css", "/* The mark and the title."),
    ("way-back.css", "/* The way to Your invitations"),
    ("new-invitation.css", ".invitation-new {"),
    ("feedback.css", "/* The version and the commit this site was built from."),
    ("host-panels.css", ".host-panel {"),
    ("event-picture.css", "/* ---- The picture behind the card, in the Event panel"),
    ("panel-title.css", "/* A panel's title, in capitals"),
    ("links.css", "/* Its side room stops growing"),
    ("buttons.css", ".copy {"),
    ("links-buttons.css", "/* In Links, each button and link is 44 px high"),
    ("panel-heads.css", "/* The list of households, and the Edit button"),
    ("replies.css", "/* The guest list: a row for each family"),
    ("host-tools.css", "/* The host's card: the table"),
    ("menu.css", "/* The Menu panel"),
    ("questions.css", "/* The Questions panel"),
    ("event-panel.css", "/* ---- The Event panel"),
    ("replies-head.css", "/* ---- The top of Replies"),
    ("menu-count.css", "/* The line under the menu's title"),
    ("look-picker.css", "/* ---- The look picker"),
    ("practice.css", "/* ---- The practice page's bar"),
)


class Refused(Exception):
    pass


def line_starts(lines: list[str]) -> list[tuple[int, bool]]:
    """How deep in braces each line starts, outside comments and strings, and whether it starts inside a comment."""
    found, depth, comment, quote = [], 0, False, ""
    for line in lines:
        found.append((depth, comment))
        at = 0
        while at < len(line):
            two = line[at : at + 2]
            if comment:
                if two == "*/":
                    comment, at = False, at + 1
            elif quote:
                if line[at] == "\\":
                    at += 1
                elif line[at] == quote:
                    quote = ""
            elif two == "/*":
                comment, at = True, at + 1
            elif line[at] in "\"'":
                quote = line[at]
            elif line[at] == "{":
                depth += 1
            elif line[at] == "}":
                depth -= 1
            at += 1
    return found


def split(text: str, parts: tuple[tuple[str, str], ...]) -> tuple[str, dict[str, str]]:
    """The head of the stylesheet (what comes before the first part), and each part's text, so that the head and the
    parts joined by an empty line are the stylesheet again."""
    lines = text.splitlines(keepends=True)
    starts_at = line_starts(lines)
    starts, at = [], 0
    for name, first in parts:
        found = next((index for index in range(at, len(lines)) if "".join(lines[index : index + first.count("\n") + 1]).startswith(first)), None)
        if found is None:
            raise Refused(f"{name}: no line after line {at + 1} starts with {first!r}")
        depth, in_comment = starts_at[found]
        if depth:
            raise Refused(f"{name}: line {found + 1} is inside a rule")
        if in_comment:
            raise Refused(f"{name}: line {found + 1} is inside a comment")
        if found == 0 or lines[found - 1].strip():
            raise Refused(f"{name}: line {found + 1} has no empty line over it")
        starts.append(found)
        at = found + 1
    bounds = [*starts, len(lines)]
    head = "".join(lines[: starts[0] - 1])
    for statement in re.sub(r"/\*.*?\*/", "", head, flags=re.DOTALL).split(";"):
        if statement.strip() and not statement.strip().startswith(("@import", "@charset")):
            raise Refused(f"a rule comes before the first part ({statement.strip().splitlines()[0]!r}): CSS drops each @import after a rule, so put it in a part")
    texts = {name: "".join(lines[bounds[index] : bounds[index + 1] - (index + 1 < len(starts))]) for index, (name, _) in enumerate(parts)}
    if "\n".join([head, *texts.values()]) != text:
        raise Refused("the parts do not join back into the stylesheet")
    return head, texts


NOTE = """
/* The page's styles, one file for each part, in the order of the cascade: a later rule wins over an earlier one of the
   same weight. A rule goes in the file of its part. tools/affected_specs.py (STYLE_PARTS) says what each part styles. */
"""


def index(head: str, names: list[str]) -> str:
    return head + NOTE + "".join(f'@import "./styles/{name}";\n' for name in names)


def main() -> None:
    text = STYLES.read_text(encoding="utf-8")
    if '@import "./styles/' in text:
        print("styles.css already imports its parts: nothing to do.")
        return
    try:
        head, texts = split(text, PARTS)
    except Refused as refused:
        sys.exit(f"Refused: {refused}. Change the first line of that part in PARTS.")
    FOLDER.mkdir(exist_ok=True)
    for name, part in texts.items():
        (FOLDER / name).write_text(part, encoding="utf-8")
    STYLES.write_text(index(head, list(texts)), encoding="utf-8")
    print(f"Wrote {len(texts)} parts to frontend/src/styles/, and styles.css as their @import lines in the same order.")


if __name__ == "__main__":
    main()
