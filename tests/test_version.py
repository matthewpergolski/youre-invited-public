"""The version number has one home: backend/pyproject.toml. The root file mirrors it."""

import tomllib
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class VersionTest(unittest.TestCase):
    def test_root_and_backend_name_the_same_version(self):
        root = tomllib.loads((ROOT / "pyproject.toml").read_text(encoding="utf-8"))["project"]["version"]
        backend = tomllib.loads((ROOT / "backend" / "pyproject.toml").read_text(encoding="utf-8"))["project"]["version"]
        self.assertEqual(root, backend)
        self.assertRegex(backend, r"^\d+\.\d+\.\d+$")


if __name__ == "__main__":
    unittest.main()
