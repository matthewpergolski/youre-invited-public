"""tools/affected_specs.py: the files a change touches, mapped to the browser specs that cover them."""

from __future__ import annotations

import functools
import re
import tempfile
import unittest
from pathlib import Path

from tools import affected_specs as tool

SMOKE = {f"e2e/{name}.spec.ts" for name in tool.SMOKE}
SHARED_LOOK_SPECS = {f"e2e/{name}.spec.ts" for name in tool.LOOK_SPECS}


def spec(name: str) -> str:
    return f"e2e/{name}.spec.ts"


class PickTest(unittest.TestCase):
    def test_each_kind_of_file_picks_its_specs(self):
        # (changed files, specs that must be run whole, specs that must not be, looks for the shared look specs)
        cases = [
            (
                ["frontend/src/themes/new-job/art.tsx"],
                {spec("new-job"), "e2e/new-job.demo.ts", spec("theme-art")},
                {spec("retirement"), spec("host")},
                {"new-job"},
            ),
            (
                ["frontend/src/themes/christmas/angel.tsx"],
                {spec("christmas-angel"), spec("christmas-santa"), "e2e/christmas-angel.demo.ts", "e2e/christmas-tiles.demo.ts"},
                {spec("thanksgiving")},
                {"christmas"},
            ),
            (
                ["frontend/src/themes/game-day-baseball/index.tsx"],
                {spec("game-day-baseball"), "e2e/game-day-baseball-mitt.demo.ts"},
                {spec("game-day-basketball"), spec("game-day-football")},
                {"game-day-baseball"},
            ),
            (["frontend/e2e/scene.spec.ts"], {spec("scene")}, {spec("host"), spec("theme-art")}, set()),
            # birthday.demo.ts imports narrate.ts, and narrate.ts imports fresh.ts: a helper reaches it through another.
            (["frontend/e2e/fresh.ts"], {spec("look"), "e2e/birthday.demo.ts"}, set(), set()),
            (
                ["frontend/e2e/held-walk.ts"],
                {
                    spec("retirement"),
                    spec("game-day-baseball"),
                    spec("game-day-basketball"),
                    spec("game-day-football"),
                    spec("new-job"),
                    spec("christmas-angel"),
                    spec("christmas-santa"),
                },
                {spec("housewarming")},
                set(),
            ),
            (["frontend/src/components/HouseholdsPanel.tsx"], {spec("host"), spec("menu-groups")}, {spec("your-invitations"), spec("invitations")}, set()),
            # Page code in any part runs the specs that check every screen.
            (["frontend/src/components/YourInvitations.tsx"], {spec("your-invitations"), spec("layout")}, {spec("host")}, set()),
            # The specs and stories that drive Practice, also those named for something else (#238 missed them).
            (["frontend/src/components/PracticePage.tsx"], {spec("practice"), "e2e/practice.demo.ts", spec("scene")}, {spec("host-email")}, set()),
            # A part that another part imports reaches the outer part's specs too.
            (["frontend/src/components/InvitationsList.tsx"], {spec("invitations"), spec("your-invitations")}, {spec("host")}, set()),
            (["frontend/src/components/GuestCard.tsx"], {spec("invitation"), spec("practice"), spec("look"), spec("drawn-words")}, {spec("host-email")}, set()),
            # The specs that check a part in both looks, and its words on the picture, belong to that part.
            (["frontend/src/components/LookButton.tsx"], {spec("look"), spec("words-on-picture")}, {spec("new-job")}, set()),
            (
                ["frontend/src/drawing.tsx"],
                {spec("new-job"), spec("retirement"), spec("theme-art")},
                {spec("thanksgiving"), spec("vacation"), spec("host")},
                {"new-job", "retirement", "game-day-baseball"},
            ),
            (["backend/events/open/themes/new-job.png"], {spec("link-card"), spec("email")}, {spec("host")}, set()),
            (["backend/tests/test_pages.py", "docs/working/memory.md", "tools/check.py", "frontend/src/components/Thanks.test.tsx"], set(), {spec("host")}, set()),
            (["frontend/src/themes/registry.generated.ts", "backend/events/theme_list.py"], set(), {spec("theme-art")}, set()),
            (["frontend/e2e/hunt/sweep.hunt.ts"], set(), {spec("host")}, set()),
        ]
        for changed, run, not_run, looks in cases:
            with self.subTest(changed=changed):
                picked = tool.pick(changed)
                self.assertEqual(picked.full, ())
                self.assertLessEqual(run | SMOKE, set(picked.whole))
                self.assertFalse(not_run & set(picked.whole), not_run & set(picked.whole))
                self.assertLessEqual(looks, set(picked.looks))
                if not looks:
                    self.assertEqual(picked.looks, ())

    def test_a_change_to_every_part_and_every_look_runs_every_spec_and_story_except_the_test_tools_own(self):
        changed = [f"frontend/src/{part}" for part in tool.PARTS] + [f"frontend/src/themes/{look}/index.tsx" for look in tool.look_folders()]
        picked = tool.pick(changed)
        self.assertEqual(picked.full, ())
        run = {part for command in picked.commands() for part in command if part.startswith("e2e/")}
        tools = {tool.spec_path(name) for name in tool.TOOL_SPECS}
        every = {f"e2e/{path.name}" for path in tool.E2E.glob("*") if path.name.endswith((".spec.ts", ".demo.ts"))}
        self.assertEqual(every - run - tools, set(), "in no area, no look's own specs, and no named set")

    def test_every_pick_holds_the_smoke_set_even_when_nothing_on_the_page_changed(self):
        picked = tool.pick(["README.md"])
        self.assertEqual(set(picked.whole), SMOKE)
        self.assertEqual(picked.commands(), [["bunx", "playwright", "test", *sorted(SMOKE)]])

    def test_a_look_adds_a_second_command_for_the_shared_look_specs_filtered_by_its_folder(self):
        picked = tool.pick(["frontend/src/themes/new-job/index.tsx", "frontend/src/themes/retirement/art.tsx"])
        whole, shared = picked.commands()
        self.assertEqual(whole[:3], ["bunx", "playwright", "test"])
        self.assertEqual(shared[-2:], ["-g", "new-job|retirement"])
        self.assertEqual(set(shared[3:-2]), SHARED_LOOK_SPECS)

    def test_a_shared_look_spec_that_changed_runs_whole_and_leaves_the_filtered_command(self):
        picked = tool.pick(["frontend/src/themes/new-job/art.tsx", "frontend/e2e/mascot.spec.ts"])
        whole, shared = picked.commands()
        self.assertIn(spec("mascot"), whole)
        self.assertNotIn(spec("mascot"), shared)

    def test_a_spec_the_change_deleted_is_not_run(self):
        picked = tool.pick(["frontend/e2e/no-such-look.spec.ts"])
        self.assertEqual(set(picked.whole), SMOKE)

    def test_what_it_cannot_map_asks_for_the_full_run_and_says_why(self):
        for changed, reason in [
            ("frontend/playwright.config.ts", "test set-up"),
            ("frontend/package.json", "test set-up"),
            ("frontend/e2e/run-lock.mjs", "no spec imports"),
            ("frontend/src/themes/theme.ts", "every look"),
            ("frontend/src/scene.ts", "every look"),
            ("frontend/src/themes/generate.ts", "nothing on the page imports it"),
            ("some/new/folder/file.txt", "no rule"),
            # What shapes every page: the page's root, what it uses outside one part, its styles, and the server.
            ("frontend/src/App.tsx", "the page's root"),
            ("frontend/src/main.tsx", "the page's root"),
            ("frontend/src/styles.css", "every page"),
            ("frontend/src/themes/index.ts", "every page"),
            ("frontend/src/when.ts", "every page"),
            ("backend/events/shell.py", "the server"),
            ("backend/events/pages.py", "the server"),
            ("backend/events/api.py", "the server"),
            ("backend/config/settings.py", "the server"),
        ]:
            with self.subTest(changed=changed):
                picked = tool.pick(["docs/a.md", changed])
                self.assertTrue(picked.full, picked)
                self.assertTrue(any(changed in why and reason in why for why in picked.full), picked.full)
                self.assertEqual(picked.commands(), [["bunx", "playwright", "test"]])


class StylePartsTest(unittest.TestCase):
    def test_a_part_of_the_styles_picks_the_specs_of_what_it_styles_not_the_full_run(self):
        # (the part, specs that must be run whole, specs that must not be)
        cases = [
            ("links.css", {spec("host"), spec("links-cards"), spec("reminder"), spec("layout")}, {spec("invitations"), spec("your-invitations"), spec("flight")}),
            ("invitations.css", {spec("invitations"), spec("admin-tiles"), spec("your-invitations"), spec("layout")}, {spec("host"), spec("links-cards"), spec("flight")}),
            ("flight.css", {spec("flight"), spec("mascot"), spec("layout")}, {spec("host"), spec("links-cards"), spec("your-invitations")}),
            ("practice.css", {spec("practice"), "e2e/practice-bar.demo.ts"}, {spec("host"), spec("flight"), spec("your-invitations")}),
            # Every look fills the walker's place, the bubble, and the foot: each look's own specs and theme-art (review 1
            # of #292). The walker and the bubble are on every page, so their pick leaves out only the test tools' specs.
            ("scene.css", {spec("anniversary"), spec("christmas-angel"), spec("theme-art"), spec("mascot"), spec("host")}, {spec("page-checks")}),
            ("speech.css", {spec("anniversary"), spec("baby-shower"), spec("theme-art"), spec("invitations")}, {spec("page-checks")}),
            ("card-foot.css", {spec("easter"), spec("retirement"), spec("theme-art")}, {spec("flight"), spec("mascot")}),
            ("way-back.css", {spec("your-invitations"), "e2e/date.demo.ts"}, {spec("flight"), spec("anniversary")}),
        ]
        for part, run, not_run in cases:
            with self.subTest(part=part):
                picked = tool.pick([f"frontend/src/styles/{part}"])
                self.assertEqual(picked.full, ())
                self.assertLessEqual(run | SMOKE, set(picked.whole))
                self.assertFalse(not_run & set(picked.whole), not_run & set(picked.whole))

    def test_a_shared_part_a_part_with_no_entry_and_the_list_of_parts_ask_for_the_full_run(self):
        for changed, reason in [
            ("frontend/src/styles/base.css", "every page wears"),
            ("frontend/src/styles/form.css", "every page wears"),
            ("frontend/src/styles/new-part.css", "STYLE_PARTS does not name"),
            ("frontend/src/styles.css", "every page"),
        ]:
            with self.subTest(changed=changed):
                picked = tool.pick([changed])
                self.assertTrue(any(changed in why and reason in why for why in picked.full), picked.full)

    def test_each_file_in_styles_is_named_once_and_imported_by_styles_css(self):
        files = {path.name for path in (tool.SRC / "styles").iterdir()}
        named = [*tool.STYLE_PARTS, *tool.SHARED_STYLES]
        self.assertEqual(len(named), len(set(named)), "a part is both shared and in STYLE_PARTS")
        self.assertEqual(files, set(named), "a file in styles/ is in neither STYLE_PARTS nor SHARED_STYLES, or a name has no file")
        imported = re.findall(r'^@import "\./styles/([^"]+)";$', (tool.SRC / "styles.css").read_text(encoding="utf-8"), re.MULTILINE)
        self.assertEqual(sorted(imported), sorted(files))
        for part, styled in tool.STYLE_PARTS.items():
            for file in styled:
                with self.subTest(part=part, file=file):
                    self.assertTrue((tool.FRONTEND / file if file.startswith("e2e/") else tool.SRC / file).is_file())


# What the page's files and the specs name, read from their text: the truth the map in STYLE_PARTS must hold.
CLASS_WORD = re.compile(r"-?[_a-zA-Z][\w-]*")
# A class in a selector: after the start, a combinator, a bracket, or a tag (so `r.coming` in SQL is not one).
TAGS = "a|b|body|button|circle|details|dialog|div|ellipse|em|fieldset|figure|footer|form|g|h[1-6]|header|html|i|img|input|label|legend|li|line|main|nav|ol|option|p|path|polygon|rect|section|select|small|span|strong|summary|svg|table|td|text|textarea|th|time|tr|ul|use"
CLASS_IN_SELECTOR = re.compile(rf"(?:^|(?<=[\s>+~,(\]*)])|(?<![\w-])(?:{TAGS}))((?:\.-?[_a-zA-Z][\w-]*)+)")
REGEX_AFTER = set("(,=:[!&|?{};") | {""}


def literals(text: str) -> list[str]:
    """The strings in TypeScript text without their quotes: a template's own text, not what goes into it. Comments and
    regex literals are skipped."""
    strings, at, before, holes = [], 0, "", []
    while at < len(text):
        char, two = text[at], text[at : at + 2]
        if two in ("//", "/*"):
            close = "\n" if two == "//" else "*/"
            found = text.find(close, at + 2)
            at = len(text) if found < 0 else found + len(close)
            continue
        if char in "\"'`" or (char == "}" and holes and holes[-1] == 0):
            quote = "`" if char == "}" else char
            if char == "}":
                holes.pop()
            at += 1
            words = ""
            while at < len(text) and text[at] != quote:
                if quote == "`" and text[at : at + 2] == "${":
                    holes.append(0)
                    at += 2
                    break
                words += text[at : at + 2] if text[at] == "\\" else text[at]
                at += 2 if text[at] == "\\" else 1
            else:
                at += 1
            strings.append(words)
            before = '"'
            continue
        if char == "/" and before in REGEX_AFTER:
            found = re.match(r"/((?:[^/\\\n\[]|\\.|\[(?:[^\]\\\n]|\\.)*\])+)/[a-z]*", text[at:])
            if found:
                at += found.end()
                before = "/"
                continue
        if holes and char in "{}":
            holes[-1] += 1 if char == "{" else -1
        if not char.isspace():
            before = char
        at += 1
    return strings


def classes_set_by(text: str) -> set[str]:
    """The classes TypeScript puts on an element: in a className, or by classList."""
    found = set()
    for at in re.finditer(r"\bclassName\s*[=:]\s*|\bclassList\.(?:add|remove|toggle|replace|contains)\(", text):
        rest, depth, end = text[at.end() :], 0, 0
        braced = rest[:1] == "{"
        for end, char in enumerate(rest):
            depth += char in "({["
            depth -= char in ")}]"
            if depth < 0 or (depth == 0 and (braced or char in ",;\n")):
                break
        for words in literals(rest[: end + 1]):
            if re.fullmatch(r"[\w\s-]*", words):
                found |= set(words.split())
    return found


def names_in_spec(text: str) -> set[str]:
    """The classes and keyframes a spec names: in a selector, a class it sets or reads, or an animation it reads."""
    found = classes_set_by(text)
    for words in literals(text):
        found |= {name for chain in CLASS_IN_SELECTOR.findall(words) for name in chain.split(".")[1:]}
    for pattern in re.findall(r"toHaveClass\((/[^\n]*?/)[,)]", text):
        found |= set(CLASS_WORD.findall(pattern))
    for line in re.findall(r"[^\n]*animationName[^\n]*", text):
        found |= {words for words in literals(line) if CLASS_WORD.fullmatch(words)}
    return found


def css_rules(css: str) -> list[tuple[str, str]]:
    """Each rule's selector and body, innermost first; an at-rule's own selector starts with @."""
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.DOTALL)
    found, opened, start = [], [], 0
    for brace in re.finditer(r"[{}]", css):
        if brace.group() == "{":
            opened.append((css[start : brace.start()].strip(), brace.end()))
        else:
            selector, body = opened.pop()
            found.append((selector, css[body : brace.start()]))
        start = brace.end()
    return found


def selector_classes(css: str) -> list[set[str]]:
    """The classes of each selector in the part, apart from those inside :not(), :is(), :has() and the like."""
    found = []
    for selector, _ in css_rules(css):
        if selector.startswith("@") or re.fullmatch(r"[\d.%\s,]*|from|to", selector):
            continue
        kept = re.sub(r":not\((?:[^()]|\([^()]*\))*\)", "", selector)
        for one in re.split(r",(?![^()]*\))", kept):
            if classes := set(re.findall(r"\.(-?[_a-zA-Z][\w-]*)", one)):
                found.append(classes)
    return found


def keyframes(css: str) -> set[str]:
    return set(re.findall(r"@keyframes\s+([\w-]+)", css))


def keyframes_run(css: str) -> set[str]:
    return {word for selector, body in css_rules(css) if not selector.startswith("@") for value in re.findall(r"\banimation(?:-name)?\s*:\s*([^;]+)", body) for word in re.split(r"[\s,]+", value) if CLASS_WORD.fullmatch(word)}


def parts_in_order() -> list[str]:
    return re.findall(r'^@import "\./styles/([^"]+)";$', (tool.SRC / "styles.css").read_text(encoding="utf-8"), re.MULTILINE)


def style_part(name: str) -> str:
    return (tool.SRC / "styles" / name).read_text(encoding="utf-8")


@functools.cache
def spec_names() -> dict[str, set[str]]:
    return {
        f"e2e/{path.name}": names_in_spec(path.read_text(encoding="utf-8"))
        for path in tool.E2E.glob("*")
        if re.search(r"\.(spec|demo)\.ts$", path.name) and path.name.split(".")[0] not in tool.TOOL_SPECS
    }


@functools.cache
def component_names() -> dict[str, set[str]]:
    return {
        path.relative_to(tool.SRC).as_posix(): classes_set_by(path.read_text(encoding="utf-8"))
        for path in tool.SRC.rglob("*.tsx")
        if not re.search(r"\.(test|stories)\.", path.name)
    }


def anchors(css: str) -> set[str]:
    """The classes that say where each rule of a part lands: of each selector, its class that the fewest files name
    (so `.menu-controls .needs` lands by .menu-controls, not by every .needs), and each keyframe the part makes."""
    namers: dict[str, int] = {}
    for names in [*spec_names().values(), *component_names().values()]:
        for name in names:
            namers[name] = namers.get(name, 0) + 1
    found = set(keyframes(css))
    for classes in selector_classes(css):
        named = {name for name in classes if namers.get(name)}
        if named:
            fewest = min(namers[name] for name in named)
            found |= {name for name in named if namers[name] == fewest}
    return found


# A spec or a file of the page that names a part's class, and that the part's pick may leave out: each checked by hand.
NOT_REACHED = {
    ("landed.css", "App.tsx"): "it puts .landed on the body of every page; the part's rules reach only the card's lines under it, which its files draw",
    ("questions.css", "components/ReplyForm.tsx"): "its .needs is a field of the guest's form; the part styles .needs inside .menu-controls only",
    ("practice.css", "components/LookPicker.tsx"): "the part styles the look picker inside .practice-bar only",
    ("practice.css", "e2e/host.spec.ts"): "it reads .look-open in host mode; the part styles it inside .practice-bar only",
    ("flight.css", "e2e/host.spec.ts"): "it reads .wide on the walker (.strutter); the part styles .flight-mascot.wide",
}


class StyleReachTest(unittest.TestCase):
    """Each part of the styles picks every spec and every page file that could see it, as read from their text."""

    def pick_of(self, part: str) -> tool.Need:
        return tool.need_of(f"frontend/src/styles/{part}")

    def test_each_spec_and_page_file_that_names_a_part_s_class_or_keyframe_is_in_its_pick(self):
        missed, excused = [], set()
        for part in tool.STYLE_PARTS:
            need = self.pick_of(part)
            picked = need.specs | SMOKE
            for name in sorted(anchors(style_part(part))):
                for spec, names in spec_names().items():
                    if name in names and spec not in picked:
                        excused.add((part, spec)) if (part, spec) in NOT_REACHED else missed.append(f"{part}: {spec} names {name}")
                for file, names in component_names().items():
                    if name not in names:
                        continue
                    seen = tool.page_need(file)
                    if seen.full or not seen.specs <= picked or not seen.looks <= need.looks:
                        excused.add((part, file)) if (part, file) in NOT_REACHED else missed.append(f"{part}: {file} names {name}, and its pick is not inside the part's")
        self.assertEqual(missed, [], "add the file to the part in STYLE_PARTS, or the part to LOOK_PLACES or SHARED_STYLES")
        self.assertEqual(set(NOT_REACHED) - excused, set(), "NOT_REACHED holds a pair that the pick now covers: take it out")

    def test_a_part_that_makes_a_keyframe_another_part_runs_picks_what_that_part_picks(self):
        order = parts_in_order()
        maker = {name: part for part in order for name in keyframes(style_part(part))}
        missed = []
        for user in tool.STYLE_PARTS:
            for name in sorted(keyframes_run(style_part(user))):
                made_in = maker.get(name)
                if made_in in (None, user) or made_in in tool.SHARED_STYLES:
                    continue
                if not self.pick_of(user).specs <= self.pick_of(made_in).specs:
                    missed.append(f"{user} runs {name}, which {made_in} makes last, and {made_in} does not pick {user}'s specs")
        self.assertEqual(missed, [])

    def test_the_sway_of_scene_css_wins_over_the_one_in_thanks_turkey_css(self):
        order = parts_in_order()
        makers = [part for part in order if "sway" in keyframes(style_part(part))]
        self.assertEqual(makers[-1], "scene.css", "the turkey beside 'Thank you' sways by the last @keyframes sway")
        self.assertIn("sway", keyframes_run(style_part("thanks-turkey.css")))

    def test_it_reads_a_class_from_each_way_a_file_names_one(self):
        spec = """
        await page.locator(".strutter .speech").click();
        document.body.classList.contains("arriving");
        await expect(row).toHaveClass(/off-menu|voyage-done/);
        moves.filter((move) => move.animationName === "strut");
        // await page.locator(".in-a-comment");
        test("the card is open", () => {});
        """
        self.assertEqual(names_in_spec(spec), {"strutter", "speech", "arriving", "off-menu", "voyage-done", "strut"})
        component = 'const x = <p className="error big" />; <b className={on ? "go" : `strutter ${wide}`} role="switch" />; type T = "hold" | "go";'
        self.assertEqual(classes_set_by(component), {"error", "big", "go", "strutter"})
        css = "/* .gone */ .menu-controls .needs { a: b }\n@media (x) { .strutter:not(.wide) { animation: strut 9s } }\n@keyframes strut { from { a: b } }"
        self.assertEqual(selector_classes(css), [{"menu-controls", "needs"}, {"strutter"}])
        self.assertEqual((keyframes(css), keyframes_run(css)), ({"strut"}, {"strut"}))


class ImportGraphTest(unittest.TestCase):
    def test_each_kind_of_import_links_a_file_to_the_file_it_imports(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "parts").mkdir()
            for name in ("named.ts", "styles.css", "later.tsx", "parts/index.ts", "alone.ts"):
                (root / name).write_text("")
            (root / "main.tsx").write_text(
                'import { a } from "./named";\nimport "./styles.css";\nconst later = await import("./later");\nexport * from "./parts";\n'
            )
            importers = tool.imports_in(root, sorted(root.rglob("*.*")))
        for name in ("named.ts", "styles.css", "later.tsx", "parts/index.ts"):
            with self.subTest(imported=name):
                self.assertEqual(importers[name], {"main.tsx"})
        self.assertEqual(importers["alone.ts"], set())


if __name__ == "__main__":
    unittest.main()
