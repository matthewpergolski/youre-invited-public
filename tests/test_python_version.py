"""Python version has one owner: .python-version at the repo root.

The other four places either match it or are derived from it.
"""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from tools import python_version as tool

ROOT = Path(__file__).resolve().parent.parent


def write_tree(
    folder: Path,
    *,
    owner: str = "3.14",
    backend_pin: str | None = None,
    root_requires: str | None = None,
    backend_requires: str | None = None,
    root_lock: str | None = None,
    backend_lock: str | None = None,
) -> None:
    """Build a minimal copy of the five Python-version places under folder."""
    (folder / ".python-version").write_text(f"{owner}\n", encoding="utf-8")
    (folder / "backend").mkdir()
    (folder / "backend" / ".python-version").write_text(
        f"{backend_pin if backend_pin is not None else owner}\n",
        encoding="utf-8",
    )
    root_req = root_requires if root_requires is not None else f">={owner}"
    backend_req = backend_requires if backend_requires is not None else f">={owner}"
    (folder / "pyproject.toml").write_text(
        f'[project]\nname = "root"\nversion = "0.0.0"\nrequires-python = "{root_req}"\n',
        encoding="utf-8",
    )
    (folder / "backend" / "pyproject.toml").write_text(
        f'[project]\nname = "backend"\nversion = "0.0.0"\nrequires-python = "{backend_req}"\n',
        encoding="utf-8",
    )
    (folder / "uv.lock").write_text(
        f'version = 1\nrequires-python = "{root_lock if root_lock is not None else root_req}"\n',
        encoding="utf-8",
    )
    (folder / "backend" / "uv.lock").write_text(
        f'version = 1\nrequires-python = "{backend_lock if backend_lock is not None else backend_req}"\n',
        encoding="utf-8",
    )


class OwnerTest(unittest.TestCase):
    def test_the_owner_file_is_the_root_python_version(self):
        self.assertEqual(tool.OWNER_FILE, Path(".python-version"))

    def test_read_owner_strips_the_pin(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            write_tree(root, owner="3.14")
            self.assertEqual(tool.read_owner(root), "3.14")


class AgreementTest(unittest.TestCase):
    def test_a_matching_tree_has_no_problems(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            write_tree(root, owner="3.14")
            self.assertEqual(tool.problems(root), [])

    def test_backend_pin_must_match_the_owner(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            write_tree(root, owner="3.14", backend_pin="3.15")
            found = tool.problems(root)
        self.assertTrue(any("backend/.python-version" in line for line in found))

    def test_requires_python_must_be_derived_from_the_owner(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            write_tree(root, owner="3.14", root_requires=">=3.15", backend_requires=">=3.15")
            found = tool.problems(root)
        self.assertTrue(any("pyproject.toml" in line for line in found))

    def test_each_lock_must_match_its_pyproject(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            write_tree(root, owner="3.14", root_lock=">=3.15")
            found = tool.problems(root)
        self.assertTrue(any("uv.lock" in line for line in found))


class RepoTest(unittest.TestCase):
    def test_this_repo_keeps_the_five_places_in_agreement(self):
        self.assertEqual(tool.problems(ROOT), [])
        self.assertEqual(tool.read_owner(ROOT), "3.14")


if __name__ == "__main__":
    unittest.main()
