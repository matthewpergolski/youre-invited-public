"""The workflow reader reads the YAML these workflows use, stops on anything else, and works out expressions as GitHub does."""

import unittest

from tools import workflow_file as wf

TEXT = """# a comment
name: demo
on:
  pull_request:
    paths: ["a/**", 'b c']  # trailing comment
    types:
      - opened
      - edited
jobs:
  one:
    needs: [zero]
    steps:
      - name: Run it
        if: ${{ !cancelled() }}
        run: |
          # kept: inside a block
          echo "a # b"
      - uses: x@v1
        with:
          key: "quoted # not a comment"
    options: >-
      --one
      --two
"""


class ReadTest(unittest.TestCase):
    def test_it_reads_mappings_lists_blocks_and_comments(self):
        flow = wf.read(TEXT)
        self.assertEqual(flow["on"]["pull_request"], {"paths": ["a/**", "b c"], "types": ["opened", "edited"]})
        one = flow["jobs"]["one"]
        self.assertEqual(one["needs"], ["zero"])
        self.assertEqual(one["steps"][0], {"name": "Run it", "if": "${{ !cancelled() }}", "run": '# kept: inside a block\necho "a # b"\n'})
        self.assertEqual(one["steps"][1], {"uses": "x@v1", "with": {"key": "quoted # not a comment"}})
        self.assertEqual(one["options"], "--one --two")

    def test_a_block_list_and_a_one_line_list_read_the_same(self):
        self.assertEqual(wf.read("types: [a, b]\n"), wf.read("types:\n  - a\n  - b\n"))
        self.assertEqual(wf.read("types: [a, b]\n"), wf.read("types:\n- a\n- b\n"))

    def test_it_stops_on_what_it_does_not_read(self):
        stops = ("a: &x 1\n", "a: {b: 1}\n", "a: [1,\n  2]\n", "a: 1\na: 2\n", "a: 1\n  b: 2\n", "a: b\n   c\n", "a: 'x' y\n", "a: !tag x\n")
        # Without a stop, each of these would be read wrong: a document start, a tab in the indent, text after the top node,
        # a `\` escape, a `>` block that keeps a line break, and `: ` inside a plain value.
        stops += ("---\nname: x\n", "name: x\n---\n", "a:\n\tb: 1\n", "a: 1\n- b\n", "  a: 1\nb: 2\n", "- a\nb: 1\n", "a:\n  -x\n")
        stops += ('a: "x\\ny"\n', "a: >\n  x\n\n  y\n", "a: >\n  x\n    y\n", "a: [b: c]\n", "a: b: c\n")
        for text in stops:
            with self.subTest(text=text), self.assertRaises(ValueError):
                wf.read(text)


class EvaluateTest(unittest.TestCase):
    def test_and_and_or_give_an_operand(self):
        self.assertEqual(wf.evaluate("true && 'body' || 'code'", {}), "body")
        self.assertEqual(wf.evaluate("${{ false && 'body' || 'code' }}", {}), "code")

    def test_equality_is_loose_as_github_documents(self):
        self.assertTrue(wf.evaluate("'Pull_Request' == 'pull_request'", {}), "strings ignore case")
        self.assertTrue(wf.evaluate("github.event.pull_request.draft == false", {"github": {}}), "null and false are both 0")
        self.assertTrue(wf.evaluate("github.event.pull_request.draft != true", {"github": {}}))
        self.assertFalse(wf.evaluate("false == 'false'", {}), "a string that is not a number is NaN")

    def test_fill_puts_each_value_into_the_text(self):
        context = {"github": {"workflow": "checks", "run_id": 5}}
        self.assertEqual(wf.fill("${{ github.workflow }}-${{ format('run-{0}', github.run_id) }}", context), "checks-run-5")
        self.assertIs(wf.fill("${{ github.run_id == 5 }}", context), True)
        self.assertIs(wf.fill("false", context), False)

    def test_a_job_with_no_status_function_runs_only_when_its_needs_passed(self):
        skipped = {"needs": {"changed": {"result": "skipped", "outputs": {}}}}
        self.assertFalse(wf.job_runs("needs.changed.result == 'skipped'", skipped))
        self.assertTrue(wf.job_runs("success() || needs.changed.result == 'skipped'", skipped))
        self.assertTrue(wf.job_runs("${{ !cancelled() }}", skipped))
        self.assertFalse(wf.job_runs(None, skipped))

    def test_format_reads_double_braces_as_literal_braces(self):
        # https://docs.github.com/en/actions/reference/workflows-and-actions/expressions#format
        self.assertEqual(wf.evaluate("format('{{Hello {0} {1} {2}!}}', 'Mona', 'the', 'Octocat')", {}), "{Hello Mona the Octocat!}")
        self.assertEqual(wf.evaluate("format('{{0}} {0}', 'a')", {}), "{0} a")

    def test_it_stops_on_what_it_does_not_read(self):
        for expression in ("contains(github.x, 'a')", "github.x[0]", "a ==", "(a", "format('{0', 'a')", "format('a}', 'a')", "format('{1}', 'a')"):
            with self.subTest(expression=expression), self.assertRaises(ValueError):
                wf.evaluate(expression, {})


if __name__ == "__main__":
    unittest.main()
