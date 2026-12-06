"""tools/split_styles.py: one stylesheet cut into its parts, so that the parts in order are the stylesheet again."""

from __future__ import annotations

import io
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest import mock

from tools import split_styles as tool

SHEET = """@import "./themes/colours.generated.css";

/* The look. */
:root {
  --ink: #000;
}

.card {
  color: var(--ink);
}

/* The thanks. */
@media (max-width: 360px) {
  .thanks {
    content: "{";
  }
}
"""
PARTS = (("base.css", "/* The look."), ("card.css", ".card {"), ("thanks.css", "/* The thanks."))


class SplitTest(unittest.TestCase):
    def test_it_cuts_at_each_first_line_and_the_parts_join_back_into_the_sheet(self):
        head, parts = tool.split(SHEET, PARTS)
        self.assertEqual(head, '@import "./themes/colours.generated.css";\n')
        self.assertEqual(list(parts), ["base.css", "card.css", "thanks.css"])
        self.assertTrue(parts["card.css"].startswith(".card {") and parts["card.css"].endswith("}\n"))
        self.assertEqual("\n".join([head, *parts.values()]), SHEET)

    def test_the_new_styles_css_imports_the_parts_in_their_order_after_its_own_import(self):
        head, parts = tool.split(SHEET, PARTS)
        imports = [line for line in tool.index(head, list(parts)).splitlines() if line.startswith("@import")]
        self.assertEqual(imports, ['@import "./themes/colours.generated.css";', *(f'@import "./styles/{name}";' for name in parts)])

    def test_a_first_line_may_take_the_lines_after_it_to_tell_two_alike_apart(self):
        sheet = "@media (x) {\n  a {}\n}\n\n@media (x) {\n  /* the second */\n  b {}\n}\n"
        _, parts = tool.split('@import "x.css";\n\n' + sheet, (("one.css", "@media (x) {"), ("two.css", "@media (x) {\n  /* the second")))
        self.assertIn("b {}", parts["two.css"])
        self.assertNotIn("b {}", parts["one.css"])

    def test_it_refuses_a_cut_inside_a_rule_a_cut_that_leaves_a_comment_behind_and_a_first_line_it_cannot_find(self):
        for parts, said in [
            ((("base.css", "/* The look."), ("inside.css", "  --ink")), "inside a rule"),
            ((("base.css", "/* The look."), ("root.css", ":root {")), "no empty line over it"),
            ((("base.css", "/* The look."), ("gone.css", "/* Not here.")), "no line after line"),
            ((("card.css", ".card {"), ("base.css", "/* The look.")), "no line after line"),
        ]:
            with self.subTest(said=said), self.assertRaisesRegex(tool.Refused, said):
                tool.split(SHEET, parts)

    def test_it_refuses_a_rule_above_the_first_part_because_css_drops_each_import_after_it(self):
        for above in [".probe-x { color: red; }\n", "@font-face { font-family: x; }\n", "@property --x { syntax: '*'; inherits: false; }\n"]:
            with self.subTest(above=above), self.assertRaisesRegex(tool.Refused, "before the first part"):
                tool.split(SHEET.replace("\n\n/* The look. */", f"\n{above}\n/* The look. */", 1), PARTS)
        head, _ = tool.split('@charset "utf-8";\n/* a note; with a semicolon */\n' + SHEET, PARTS)
        self.assertTrue(head.startswith('@charset "utf-8";'))

    def test_it_refuses_a_cut_inside_a_comment_that_spans_lines(self):
        sheet = SHEET.replace("/* The thanks. */", "/* The thanks, and an old rule kept here:\n\n.card {\n  color: red;\n}\n*/", 1)
        with self.assertRaisesRegex(tool.Refused, "inside a comment"):
            tool.split(sheet, (("base.css", "/* The look."), ("old.css", ".card {\n  color: red")))

    def test_a_brace_in_a_comment_or_a_string_does_not_count(self):
        starts = tool.line_starts(['a { content: "}"; /* } */\n', "}\n", "/* a\n", "{ */ b {}\n"])
        self.assertEqual(starts, [(0, False), (1, False), (0, False), (0, True)])


class RunTest(unittest.TestCase):
    def test_it_writes_the_parts_and_a_second_run_changes_nothing(self):
        with tempfile.TemporaryDirectory() as folder:
            styles, parts = Path(folder) / "styles.css", Path(folder) / "styles"
            styles.write_text(SHEET, encoding="utf-8")
            with mock.patch.multiple(tool, STYLES=styles, FOLDER=parts, PARTS=PARTS), redirect_stdout(io.StringIO()) as said:
                tool.main()
                written = {path.name: path.read_text(encoding="utf-8") for path in parts.iterdir()}
                index = styles.read_text(encoding="utf-8")
                tool.main()
            self.assertIn("nothing to do", said.getvalue())
            self.assertEqual(sorted(written), ["base.css", "card.css", "thanks.css"])
            self.assertEqual(styles.read_text(encoding="utf-8"), index)
            self.assertEqual({path.name: path.read_text(encoding="utf-8") for path in parts.iterdir()}, written)


if __name__ == "__main__":
    unittest.main()
