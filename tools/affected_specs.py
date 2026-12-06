"""The browser specs a change needs: each file it changed, mapped to the specs that cover that file.

    uv run tools/affected_specs.py                      this checkout against origin/dev, with files not committed yet
    uv run tools/affected_specs.py --base A --head B    the files changed between two commits

It says what each changed file asks for, then prints the Playwright commands to run in frontend/. Every pick holds a
small smoke set. A part of the styles asks for what the files it styles ask for, and a part that every look fills for
every look's specs. A file that shapes every page (the
page's root, a shared part of the styles, the server), and a file it cannot map, ask for the full run, and it says why. A pull request runs the pick; the full run happens once per batch on dev, and
before each release. `uv run tools/check.py --browser --affected` runs it.
"""

from __future__ import annotations

import argparse
import re
import subprocess
from collections.abc import Callable
from dataclasses import dataclass
from functools import cache
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend"
E2E = FRONTEND / "e2e"
SRC = FRONTEND / "src"
LOOKS = SRC / "themes"
PLAYWRIGHT = ["bunx", "playwright", "test"]

# The guest's way in, a reply, host mode with a guest's form, and the admin's list.
SMOKE = ("invitation", "reply", "questions", "admin-tiles")
# The specs that test every look, each test named by its look: a changed look runs them with `-g "<look folder>"`.
LOOK_SPECS = ("moving-parts", "drawn-words", "tile-contrast", "mascot", "look", "words-on-picture", "focus-ring")
# The specs that check every screen: each change of page code runs them, whatever part it is in.
EVERY_PAGE = ("layout",)
# The specs of the test tools themselves, on made-up pages or the test database: no page code reaches them, and a
# change to their helper runs them (an_e2e_helper).
TOOL_SPECS = ("page-checks", "narrate", "fresh")
# What a person does in each part of the page, and the specs and stories (".demo") that do it, from their test names.
AREAS = {
    "guest": (
        "invitation", "reply", "fresh-card", "long-names", "questions", "choice-rows", "link-card", "counting", "feedback", "way-to-yours", "scene", "focus-ring", "look", "words-on-picture", "drawn-words", "privacy",
        "food", "gathering", "time-of-day", "calendar-link.demo", "feedback.demo", "focus-ring.demo", "food.demo", "large-text.demo", "menu.demo", "opening-per-invitation.demo",
        "reply-in-words.demo", "table-words.demo", "way-to-yours.demo", "who-is-invited.demo", "words-on-picture.demo",
    ),
    "host": (
        "host", "host-link", "links-cards", "host-email", "replies-head", "email", "reminder", "questions", "choice-rows", "menu-groups", "replies-rows", "long-names", "late-answer", "picture-framing", "town", "feedback", "counting", "focus-ring", "way-to-yours", "look",
        "words-on-picture", "privacy", "food", "gathering", "scene", "food.demo", "host-email.demo", "host-link.demo", "host-opening.demo", "kept-draft.demo", "large-text.demo",
        "look-picker.demo", "menu.demo", "picture-framing.demo", "themed-email.demo", "way-to-yours.demo", "where-you-stand", "where-you-stand.demo", "who-is-invited.demo", "words-on-picture.demo",
    ),
    "admin": (
        "invitations", "admin-tiles", "admin-link", "hide-and-delete", "share-from-list", "practice", "neutral", "host-link", "way-to-yours", "tile-contrast", "scene", "admin-link.demo", "admin-tiles.demo",
        "hide-and-delete.demo", "host-link.demo", "invitations.demo", "look-picker.demo", "neutral-list.demo", "practice.demo", "practice-bar.demo", "share-from-list.demo", "way-to-yours.demo",
    ),
    "yours": ("your-invitations", "way-to-yours", "neutral", "hosted-invitations.demo", "neutral-list.demo", "way-to-yours.demo", "your-invitations.demo"),
    "motion": ("scene", "flight", "town", "mascot", "moving-parts", "words-on-picture", "corner-makes-room", "corner-makes-room.demo", "corner.demo", "host-opening.demo", "mascot.demo", "opening-per-invitation.demo"),
}
# The parts of the page, in frontend/src, that the areas are about. A file of the page asks for the areas of every
# part that imports it, however deep and through other parts, and for each look whose folder imports it.
PARTS = {
    "components/GuestCard.tsx": ("guest",),
    "components/HostMode.tsx": ("host",),
    "components/InvitationsList.tsx": ("admin",),
    "components/PracticePage.tsx": ("admin",),
    "components/YourInvitations.tsx": ("yours",),
    "components/Scene.tsx": ("motion",),
    "components/Flight.tsx": ("motion",),
}
# The root of every page: it puts the parts together, picks the look the page wears, and loads the styles. A file that
# the root uses outside any one part shapes every page.
ROOTS = ("main.tsx", "App.tsx")
# The parts of the page's styles (src/styles/, which styles.css imports in the cascade's order), each with the files of
# the page whose classes it styles. A change to a part asks for what a change to those files asks for. A part also
# goes to a file whose page uses a rule of it from elsewhere: the bubble of every mascot, a keyframe another part runs
# (the last @keyframes of a name wins: scene.css's sway moves the turkey beside "Thank you"). A name in e2e/ is a spec
# that walks the part on a page none of its files draw. tests/test_affected_specs.py reads the classes and keyframes of
# each part, and fails when a spec or a file of the page names one and the part's pick leaves it out.
STYLE_PARTS = {
    "card-top.css": ("components/EventCard.tsx",),
    "countdown.css": ("components/EventCard.tsx", "components/Countdown.tsx"),
    "card-foot.css": ("components/MadeBy.tsx",),
    "speech.css": ("components/MadeBy.tsx", "components/Thanks.tsx", "components/Mascot.tsx", "components/Scene.tsx"),
    "thanks-turkey.css": ("components/Thanks.tsx", "components/MadeBy.tsx", "components/Mascot.tsx"),
    "dishes.css": ("components/DishPicker.tsx",),
    "thanks.css": ("components/Thanks.tsx",),
    "dinner-table.css": ("components/DinnerTable.tsx",),
    "calendar.css": ("components/Thanks.tsx",),
    "answers-card.css": ("components/AnswersCard.tsx",),
    "scene.css": ("components/Scene.tsx", "components/Mascot.tsx", "components/Thanks.tsx", "components/MadeBy.tsx", "components/GuestCard.tsx", "components/HostMode.tsx"),
    "reveal.css": ("components/Scene.tsx", "components/Flight.tsx", "components/Mascot.tsx", "components/GuestCard.tsx"),
    "flight.css": ("components/Flight.tsx", "components/Mascot.tsx"),
    "landed.css": ("components/Flight.tsx", "components/EventCard.tsx", "components/ReplyForm.tsx", "components/MadeBy.tsx"),
    "host-bar.css": ("components/HostBar.tsx", "components/InvitationsList.tsx", "components/Mascot.tsx"),
    "invitations.css": ("components/InvitationsList.tsx", "components/YourInvitations.tsx", "components/ListSections.tsx"),
    "way-back.css": ("components/WayBack.tsx", "components/YourInvitations.tsx", "e2e/date.demo.ts"),
    "new-invitation.css": ("components/InvitationsList.tsx", "components/LinksPanel.tsx"),
    "feedback.css": ("components/HostBar.tsx", "components/MadeBy.tsx", "components/FeedbackForm.tsx", "components/LinksPanel.tsx"),
    "host-panels.css": ("components/HostBar.tsx", "components/HostMode.tsx", "e2e/corner-makes-room.demo.ts"),
    "event-picture.css": ("components/EventPicture.tsx",),
    "panel-title.css": ("components/HostMode.tsx", "components/InvitationsList.tsx", "components/ListSections.tsx"),
    "links.css": ("components/LinksPanel.tsx", "components/ReminderButton.tsx", "components/HostEmail.tsx"),
    "buttons.css": ("components/Thanks.tsx", "components/HostMode.tsx"),
    "links-buttons.css": ("components/LinksPanel.tsx",),
    "panel-heads.css": ("components/HostMode.tsx",),
    "replies.css": ("components/HouseholdsPanel.tsx", "components/QuestionsPanel.tsx"),
    "host-tools.css": ("components/HostMode.tsx",),
    "standing.css": ("components/Standing.tsx",),
    "menu.css": ("components/MenuPanel.tsx", "components/QuestionsPanel.tsx", "components/EventPanel.tsx", "e2e/invitations.spec.ts"),
    "questions.css": ("components/QuestionsPanel.tsx", "components/EventPanel.tsx", "e2e/invitations.spec.ts"),
    "event-panel.css": ("components/EventPanel.tsx", "components/HostMode.tsx", "e2e/invitations.spec.ts"),
    "replies-head.css": ("components/HouseholdsPanel.tsx",),
    "menu-count.css": ("components/MenuPanel.tsx",),
    "look-picker.css": ("components/LookPicker.tsx",),
    "practice.css": ("components/PracticePage.tsx",),
}
# The parts of the styles that every look fills, or that each look's own specs and stories walk through: the walker,
# the bubble, the turkeys by "Thank you" and in the foot, the reveal, the flight, the days to go, the host's panels and
# the top of Replies. A change to one also asks for every look's specs, theme-art, and the shared look specs.
LOOK_PLACES = ("countdown.css", "card-foot.css", "speech.css", "thanks-turkey.css", "scene.css", "reveal.css", "flight.css", "host-panels.css", "replies-head.css")
# The parts of the styles that every page wears: the colours, the page, the card, the fields and their buttons, the
# room around the card, less motion. A change to one asks for the full run.
SHARED_STYLES = ("base.css", "card.css", "card-lines.css", "form.css", "page-room.css", "reduced-motion.css")


@dataclass(frozen=True)
class Need:
    """What one changed file asks for."""

    why: str
    specs: frozenset[str] = frozenset()
    looks: frozenset[str] = frozenset()
    full: bool = False


@dataclass(frozen=True)
class Pick:
    needs: tuple[tuple[str, Need], ...]
    whole: tuple[str, ...]
    looks: tuple[str, ...]
    full: tuple[str, ...]

    def commands(self) -> list[list[str]]:
        if self.full:
            return [PLAYWRIGHT]
        commands = [[*PLAYWRIGHT, *self.whole]]
        shared = [path for name in LOOK_SPECS if (path := spec_path(name)) not in self.whole]
        if self.looks and shared:
            commands.append([*PLAYWRIGHT, *shared, "-g", "|".join(self.looks)])
        return commands


def spec_path(name: str) -> str:
    return f"e2e/{name}.ts" if name.endswith(".demo") else f"e2e/{name}.spec.ts"


IMPORT = re.compile(r"""(?:\bfrom|\bimport)\s*\(?\s*["'](\.{1,2}/[^"']+)["']""")


def imports_in(folder: Path, files: list[Path]) -> dict[str, set[str]]:
    """Each file, relative to folder, with the files there that import it."""
    importers: dict[str, set[str]] = {file.relative_to(folder).as_posix(): set() for file in files}
    for file in files:
        for target in IMPORT.findall(file.read_text(encoding="utf-8")):
            base = (file.parent / target).resolve()
            for found in (base, *(Path(f"{base}{end}") for end in (".ts", ".tsx", ".mjs", "/index.ts", "/index.tsx"))):
                key = found.relative_to(folder.resolve()).as_posix() if found.is_relative_to(folder.resolve()) else None
                if key in importers:
                    importers[key].add(file.relative_to(folder).as_posix())
                    break
    return importers


@cache
def page_importers() -> dict[str, set[str]]:
    files = [path for path in SRC.rglob("*") if path.suffix in {".ts", ".tsx", ".css"} and not re.search(r"\.(test|stories)\.|test-setup", path.name)]
    return imports_in(SRC, files)


@cache
def e2e_importers() -> dict[str, set[str]]:
    return imports_in(E2E, [path for path in E2E.glob("*") if path.suffix in {".ts", ".mjs"}])


@cache
def look_folders() -> tuple[str, ...]:
    return tuple(sorted(path.name for path in LOOKS.iterdir() if path.is_dir()))


def specs_of_look(folder: str) -> frozenset[str]:
    """The look's own specs and stories: e2e/<folder>.spec.ts, e2e/<folder>-angel.demo.ts, and so on."""

    def owner(name: str) -> str | None:
        stem = name.split(".")[0]
        owners = [look for look in look_folders() if stem == look or stem.startswith(look + "-")]
        return max(owners, key=len, default=None)

    return frozenset(path.name for path in E2E.glob("*") if re.search(r"\.(spec|demo)\.ts$", path.name) and owner(path.name) == folder)


def area_specs(areas: tuple[str, ...]) -> frozenset[str]:
    return frozenset(spec_path(name) for area in areas for name in AREAS[area])


def nothing(why: str) -> Callable[[str, re.Match], Need]:
    return lambda path, found: Need(why)


def everything(why: str) -> Callable[[str, re.Match], Need]:
    return lambda path, found: Need(why, full=True)


def a_spec(path: str, found: re.Match) -> Need:
    return Need("a spec: it runs whole", specs=frozenset({f"e2e/{found['name']}"}))


def a_look(path: str, found: re.Match) -> Need:
    folder = found["look"]
    own = frozenset(f"e2e/{name}" for name in specs_of_look(folder))
    return Need(f"the look {folder}: its specs, theme-art, and the shared look specs for it", specs=own | {spec_path("theme-art")}, looks=frozenset({folder}))


def an_e2e_helper(path: str, found: re.Match) -> Need:
    users, seen = set(), {found["name"]}
    waiting = [found["name"]]
    while waiting:
        for user in e2e_importers().get(waiting.pop(), ()):
            if user not in seen:
                seen.add(user)
                waiting.append(user)
                if re.search(r"\.(spec|demo)\.ts$", user):
                    users.add(f"e2e/{user}")
    if not users:
        return Need("a test file that no spec imports: the test set-up, or new", full=True)
    return Need("a test helper: the specs that import it", specs=frozenset(users))


def page_code(path: str, found: re.Match) -> Need:
    return page_need(found["file"])


def page_need(file: str) -> Need:
    # A step of the walk: a file, and whether the way up to it passed a part.
    start = (file, False)
    areas, looks, strays, roots, seen = set(), set(), set(), set(), {start}
    waiting = [start]
    while waiting:
        file, in_a_part = waiting.pop()
        if file in ROOTS:
            if not in_a_part:
                roots.add(file)
            continue
        if file.startswith("themes/") and file.split("/")[1] in look_folders():
            looks.add(file.split("/")[1])
            continue
        if file in PARTS:
            areas.update(PARTS[file])
            in_a_part = True
        users = {(user, in_a_part) for user in page_importers().get(file, set())}
        if not users:
            strays.add(file)
        waiting.extend(users - seen)
        seen.update(users)
    every = []
    if start[0] in ROOTS:
        every.append(f"every page: {start[0]} is the page's root")
    elif roots:
        every.append(f"every page: {' and '.join(sorted(roots))} {'uses' if len(roots) == 1 else 'use'} it, outside any one part")
    if set(look_folders()) <= looks:
        every.append("every look imports it")
    if every:
        return Need("; ".join(every), full=True)
    if not areas and not looks:
        return Need(f"nothing on the page imports it ({', '.join(sorted(strays))})", full=True)
    specs = area_specs(tuple(sorted(areas))) | {spec_path(name) for name in EVERY_PAGE} | {f"e2e/{name}" for look in looks for name in specs_of_look(look)}
    used_by = ", ".join([*sorted(areas), *(f"look {look}" for look in sorted(looks))])
    return Need(f"page code, used by {used_by}", specs=specs | ({spec_path("theme-art")} if looks else set()), looks=frozenset(looks))


def a_style_part(path: str, found: re.Match) -> Need:
    part = found["part"]
    if part in SHARED_STYLES:
        return Need("a part of the styles that every page wears", full=True)
    if part not in STYLE_PARTS:
        return Need("a part of the styles that STYLE_PARTS does not name", full=True)
    needs = [Need(f"{file} walks it", specs=frozenset({file})) if file.startswith("e2e/") else page_need(file) for file in STYLE_PARTS[part]]
    if part in LOOK_PLACES:
        looks = frozenset(look_folders())
        own = frozenset(f"e2e/{name}" for look in looks for name in specs_of_look(look))
        needs.append(Need("every look fills it or walks it", specs=own | {spec_path("theme-art")}, looks=looks))
    full = [need.why for need in needs if need.full]
    if full:
        return Need(f"the styles of {', '.join(STYLE_PARTS[part])}: {'; '.join(full)}", full=True)
    return Need(
        f"the styles of {', '.join(file.removeprefix('components/') for file in STYLE_PARTS[part])}: {'; '.join(dict.fromkeys(need.why for need in needs))}",
        specs=frozenset().union(*(need.specs for need in needs)),
        looks=frozenset().union(*(need.looks for need in needs)),
    )


# The first rule whose pattern matches a changed file says what that file asks for. A file no rule matches asks for
# the full run.
RULES: tuple[tuple[re.Pattern, Callable[[str, re.Match], Need]], ...] = tuple(
    (re.compile(pattern), action)
    for pattern, action in [
        (r"^frontend/e2e/hunt/", nothing("a bug hunt's file: it runs only with HUNT=1")),
        (r"^frontend/e2e/(?P<name>[^/]+\.(spec|demo)\.ts)$", a_spec),
        (r"^frontend/e2e/(?P<name>[^/]+\.(ts|mjs))$", an_e2e_helper),
        (r"^frontend/src/themes/[^/]+\.generated\.(ts|css)$|^backend/events/(theme_list|mail_colours)\.py$", nothing("made from the look folders; tools/check.py checks that it matches them")),
        (r"^frontend/src/themes/(?P<look>[^/]+)/", a_look),
        (r"^frontend/src/(.*\.(test|stories)\.tsx?|test-setup\.ts)$", nothing("a component test or a story: bun test and Storybook run it")),
        (r"^frontend/src/styles/(?P<part>[^/]+)$", a_style_part),
        (r"^frontend/src/(?P<file>.+)$", page_code),
        (r"^frontend/(playwright\.config\.ts|package\.json|bun\.lock|vite\.config\.ts|tsconfig[^/]*\.json|bunfig\.toml|biome\.json|index\.html)$", everything("the build or the test set-up")),
        (r"^backend/events/open/", lambda path, found: Need("a link picture or an email's moving picture", specs=frozenset({spec_path("link-card"), spec_path("email")}))),
        (r"^backend/tests/", nothing("the backend's own tests")),
        (r"^backend/", everything("the server: it writes each page's head, look, and shell, and every part asks it")),
        (r"^(docs|tools|tests|\.claude|\.github|\.githooks)/|^[^/]+\.md$|^(pyproject\.toml|uv\.lock|\.gitignore|\.python-version)$", nothing("not the page")),
    ]
)


def need_of(path: str) -> Need:
    for pattern, action in RULES:
        if found := pattern.search(path):
            return action(path, found)
    return Need("no rule maps it", full=True)


def pick(changed: list[str]) -> Pick:
    needs = tuple((path, need_of(path)) for path in sorted(set(changed)))
    full = tuple(f"{path}: {need.why}" for path, need in needs if need.full)
    specs = {spec_path(name) for name in SMOKE}.union(*(need.specs for _, need in needs))
    whole = tuple(sorted(path for path in specs if (FRONTEND / path).exists()))
    looks = tuple(sorted(set().union(*(need.looks for _, need in needs))))
    return Pick(needs, whole, looks, full)


def git(*args: str) -> list[str]:
    done = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True)
    return [line for line in done.stdout.splitlines() if line]


def changed_files(base: str, head: str | None) -> list[str]:
    if head:
        return git("diff", "--name-only", base, head)
    since = git("merge-base", base, "HEAD")[0]
    return git("diff", "--name-only", since) + git("ls-files", "--others", "--exclude-standard")


def report(picked: Pick) -> str:
    width = max((len(path) for path, _ in picked.needs), default=0)
    lines = ["Each changed file, and what it asks for:"]
    lines += [f"  {path.ljust(width)}  {'FULL RUN: ' if need.full else ''}{need.why}" for path, need in picked.needs] or ["  (none: the smoke set only)"]
    if picked.full:
        lines += ["", "The full run, because:", *(f"  {why}" for why in picked.full)]
    lines += ["", "Run in frontend/ (the data-flow specs run in the setups DATA_TEST_SETUPS names, safari-phone by default; SAFARI=1 in front runs the other specs in Safari's engine too):"]
    lines += ["  " + " ".join(f'"{part}"' if "|" in part else part for part in command) for command in picked.commands()]
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description="The browser specs that the changed files need.")
    parser.add_argument("--base", default="origin/dev", help="compare with this commit (default: origin/dev)")
    parser.add_argument("--head", help="up to this commit; without it, this checkout, with files not committed yet")
    asked = parser.parse_args()
    print(report(pick(changed_files(asked.base, asked.head))))


if __name__ == "__main__":
    main()
