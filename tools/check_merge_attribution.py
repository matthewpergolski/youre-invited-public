"""Gate what a merge would publish: author, committer, trailer lines, and the PR body.

The lesson: check the public artifact, not only what you wrote yourself.
Every agent gets a final check before anything goes public. List author, committer,
and trailer lines for the commits about to land. Exit non-zero when any match a
short deny list (AI / Cursor / Codex / bot co-author patterns). On a pull request,
also fail when the PR body lacks the template's `## ` headings in order, lacks a
mermaid fence, or holds Cursor footers / "Generated with" / model ids.

Run on a pull request (CI), and again in the merge step before `gh pr merge --squash`:

    uv run tools/check_merge_attribution.py --base origin/dev --pr-body-file <body.md>

Squash and rebase still rewrite the committer on GitHub's merge. Prefer squash.
This check covers the PR commits GitHub will fold in; the published squash
committer is usually GitHub itself (allowed). Do not leave AI trailers on PR
commits — those survive into the squash message when present.
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DENY_LIST = ROOT / "tools" / "merge-attribution-deny.txt"

PR_TEMPLATE = ROOT / ".github" / "pull_request_template.md"
TEMPLATE_FIX = "Copy .github/pull_request_template.md."


FENCE_OPEN = re.compile(r"^(`{3,}|~{3,})")


def section_headings(markdown: str) -> tuple[str, ...]:
    """The `## ` headings a reader sees, in order. A line in a code fence or an HTML comment is not one."""
    found: list[str] = []
    fence = ""
    in_comment = False
    for line in markdown.splitlines():
        text = line.strip()
        if fence:
            fence = "" if text.startswith(fence) and not text.strip(fence[0]) else fence
        elif in_comment:
            in_comment = "-->" not in text
        elif text.startswith("<!--"):
            in_comment = "-->" not in text[4:]
        elif opened := FENCE_OPEN.match(text):
            fence = opened.group(1)
        elif text.startswith("## "):
            found.append(text)
    return tuple(found)


def required_pr_headings() -> tuple[str, ...]:
    """The headings a PR body must have, in order: the template's own."""
    try:
        return section_headings(PR_TEMPLATE.read_text(encoding="utf-8"))
    except OSError as error:
        raise RuntimeError(f"could not read the PR template {PR_TEMPLATE}: {error.strerror}") from error


# Markers and marketing that must not appear in a public PR body.
PR_BODY_FORBIDDEN: list[tuple[str, str]] = [
    (r"CURSOR_AGENT_PR_BODY", "CURSOR_AGENT_PR_BODY"),
    (r"Open in Cursor", "Open in Cursor"),
    (r"(?i)Generated with", "Generated with"),
    # Model / agent slugs that leak tooling into the public description.
    (
        r"(?i)\b(gpt|claude|composer|codex|o1|o3|gemini|grok|muse)-[a-z0-9][\w.-]*",
        "model id",
    ),
]

# Used when the deny-list file is missing or holds only comments / blank lines.
# Keep this list short. Prefer patterns that hit author, committer, or trailer lines.
DEFAULT_DENY: list[str] = [
    r"(?i)cursoragent@",
    r"(?i)\bcursor agent\b",
    r"(?i)co-authored-by:.*\bcursor\b",
    r"(?i)co-authored-by:.*\bcodex\b",
    r"(?i)co-authored-by:.*\bclaude\b",
    r"(?i)co-authored-by:.*\bopenai\b",
    r"(?i)co-authored-by:.*\bcopilot\b",
    r"(?i)co-authored-by:.*\bchatgpt\b",
    r"(?i)co-authored-by:.*\banthropic\b",
    r"(?i)signed-off-by:.*\bcursor\b",
    r"(?i)signed-off-by:.*\bcodex\b",
    r"(?i)generated[- ]by.*(cursor|codex|chatgpt|claude|copilot|openai)",
    r"(?i)\[bot\]",
]


@dataclass(frozen=True)
class CommitReport:
    sha: str
    subject: str
    author: str
    committer: str
    trailers: list[str]


def load_deny_list(path: Path) -> list[str]:
    """Patterns from `path`, or the documented defaults when the file is empty or missing."""
    if not path.is_file():
        return list(DEFAULT_DENY)
    found: list[str] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        text = line.strip()
        if not text or text.startswith("#"):
            continue
        found.append(text)
    return found or list(DEFAULT_DENY)


def first_deny_hit(line: str, patterns: list[str]) -> str | None:
    """The first pattern that matches `line`, or None."""
    for pattern in patterns:
        if re.search(pattern, line):
            return pattern
    return None


def git(root: Path, *args: str) -> str:
    done = subprocess.run(
        ["git", "-C", str(root), *args],
        capture_output=True,
        text=True,
        check=False,
    )
    if done.returncode != 0:
        raise RuntimeError((done.stderr or done.stdout or f"git {' '.join(args)} failed").strip())
    return done.stdout


def inspect_range(root: Path, base: str, head: str) -> list[CommitReport]:
    """Each commit in `base..head`, oldest first, with author / committer / trailers."""
    listed = git(root, "rev-list", "--reverse", f"{base}..{head}").split()
    reports: list[CommitReport] = []
    for sha in listed:
        subject = git(root, "show", "-s", "--format=%s", sha).rstrip("\n")
        author = git(root, "show", "-s", "--format=%an <%ae>", sha).rstrip("\n")
        committer = git(root, "show", "-s", "--format=%cn <%ce>", sha).rstrip("\n")
        raw = git(root, "show", "-s", "--format=%(trailers:only,unfold)", sha)
        trailers = [line for line in raw.splitlines() if line.strip()]
        reports.append(
            CommitReport(
                sha=sha,
                subject=subject,
                author=author,
                committer=committer,
                trailers=trailers,
            )
        )
    return reports


def check_range(root: Path, base: str, head: str, patterns: list[str]) -> int:
    """Print every commit's attribution lines. Return 1 when any line hits the deny list."""
    reports = inspect_range(root, base, head)
    if not reports:
        print(f"ok    no commits in {base}..{head}")
        return 0

    denied: list[str] = []
    for report in reports:
        print(f"commit {report.sha[:12]}  {report.subject}")
        print(f"  author:    {report.author}")
        print(f"  committer: {report.committer}")
        if report.trailers:
            for trailer in report.trailers:
                print(f"  trailer:   {trailer}")
        else:
            print("  trailer:   (none)")

        for label, line in (
            ("author", report.author),
            ("committer", report.committer),
            *(("trailer", t) for t in report.trailers),
        ):
            hit = first_deny_hit(line, patterns)
            if hit:
                denied.append(f"{report.sha[:12]} {label}: {line}  (matched {hit})")

    if denied:
        print("\nDENIED — these lines must not go public:")
        for item in denied:
            print(f"  {item}")
        print(
            "\nFix: rewrite the commit (amend / rebase / squash) without AI or bot "
            "author, committer, or Co-Authored-By trailers. Prefer "
            "`gh pr merge --squash`. Rebase-and-merge rewrites the committer."
        )
        return 1

    print(f"\nok    {len(reports)} commit(s) in {base}..{head} — attribution clear")
    return 0


def pr_body_problems(body: str) -> list[str]:
    """Problems in a PR description that would make it merge-unready."""
    found: list[str] = []
    required = required_pr_headings()
    seen = section_headings(body)
    for heading in required:
        count = seen.count(heading)
        if count == 0:
            found.append(f"PR body is missing '{heading}'. {TEMPLATE_FIX}")
        elif count > 1:
            found.append(f"PR body has '{heading}' {count} times. Keep one.")

    present = [heading for heading in seen if heading in required]
    if list(dict.fromkeys(present)) != [heading for heading in required if heading in present]:
        found.append(
            "PR body headings are out of order. "
            f"Required order: {', '.join(required)}. {TEMPLATE_FIX}"
        )

    if not re.search(r"(?m)^```mermaid\b", body):
        found.append(
            "PR body is missing a ```mermaid fence under How it works. " + TEMPLATE_FIX
        )

    for pattern, label in PR_BODY_FORBIDDEN:
        hit = re.search(pattern, body)
        if hit:
            snippet = hit.group(0)
            if label == "model id":
                found.append(
                    f"PR body must not name a model id ({snippet!r}). "
                    "Remove tool/model marketing; keep the review neutral."
                )
            else:
                found.append(
                    f"PR body must not contain {label!r}. "
                    "Scrub with `gh pr edit --body-file` (ManagePullRequest can re-add Cursor footers)."
                )
    return found


def check_pr_body(body: str) -> int:
    """Print PR-body problems. Return 1 when any problem is found."""
    problems = pr_body_problems(body)
    if not problems:
        print("ok    PR body — template headings, mermaid, no AI footers")
        return 0
    print("DENIED — PR body is not merge-ready:")
    for item in problems:
        print(f"  {item}")
    return 1


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=(
            "List author, committer, and trailer lines for commits about to land; "
            "fail on deny-list hits. With --pr-body-file, also gate the PR description."
        )
    )
    parser.add_argument(
        "--base",
        default="origin/dev",
        help="base commit or ref (default: origin/dev)",
    )
    parser.add_argument(
        "--head",
        default="HEAD",
        help="head commit or ref (default: HEAD)",
    )
    parser.add_argument(
        "--deny-list",
        type=Path,
        default=DEFAULT_DENY_LIST,
        help=f"deny-list file (default: {DEFAULT_DENY_LIST.relative_to(ROOT)}; empty keeps documented defaults)",
    )
    parser.add_argument(
        "--pr-body-file",
        type=Path,
        default=None,
        help="PR description to gate (headings, mermaid, no Cursor footers / model ids). Required in CI.",
    )
    parser.add_argument(
        "--root",
        type=Path,
        default=ROOT,
        help=argparse.SUPPRESS,
    )
    asked = parser.parse_args(argv)
    try:
        patterns = load_deny_list(asked.deny_list)
        code = check_range(asked.root, asked.base, asked.head, patterns)
        if asked.pr_body_file is not None:
            body = asked.pr_body_file.read_text(encoding="utf-8")
            code = max(code, check_pr_body(body))
        return code
    except RuntimeError as error:
        print(f"FAIL  {error}", file=sys.stderr)
        return 2
    except OSError as error:
        print(f"FAIL  could not read PR body: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
