"""Earlier-app entrypoints removed in slice 6 part E stay gone.

Several invitations cannot go back to that one-event app.
"""

import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Root paths the earlier app used. Kept as a list so a return is one failed assert away.
GONE = (
    "server.py",
    "vercel.json",
    "invite",
    "api",
    "public",
    "private",
    "supabase",
)


class RetiredEntrypointsTest(unittest.TestCase):
    def test_earlier_app_entrypoints_stay_gone(self):
        for name in GONE:
            self.assertFalse((ROOT / name).exists(), f"{name} must stay gone after part E")

    def test_retargeted_assets_live_under_the_backend(self):
        self.assertTrue((ROOT / "backend" / "events" / "open" / "preview.png").is_file())
        self.assertTrue((ROOT / "backend" / "events" / "private" / "map").is_dir())
        self.assertTrue((ROOT / "backend" / "vercel.json").is_file())


if __name__ == "__main__":
    unittest.main()
