"""Walk the reply form on an iPhone simulator, with the phone's own keyboard on screen, and record it.

    uv run tools/phone_walk.py "http://127.0.0.1:8000/?k=<the local code>"

A browser test has no keyboard on screen, so it cannot show a box that a keyboard covers, or a page that
moves by itself under one. This opens the address in the simulator's Safari, taps and types as a guest does,
and fails when a button that must be in view is behind the keyboard, or when the page moves by itself (the
steps: frontend/simulator/reply-form.json, run by the Apple UI test beside it). It writes a recording and
one picture of the whole walk to data/phone-walk/, which git ignores.

It needs a Mac with Xcode and an iOS simulator (`xcodebuild -downloadPlatform iOS`), and ffmpeg for the
picture. It takes the local preview only, with a made-up event: the recording shows the page, and Safari
keeps the address. A simulator is milder than a phone: a real iPhone has the last word.
"""

import argparse
import os
import shutil
import signal
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
SIMULATOR = ROOT / "frontend" / "simulator"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("address", help="the local preview's guest link")
    parser.add_argument("--steps", type=Path, default=SIMULATOR / "reply-form.json")
    parser.add_argument("--device", default="iPhone 17")
    parser.add_argument("--out", type=Path, default=ROOT / "data" / "phone-walk")
    asked = parser.parse_args()
    if urlparse(asked.address).hostname not in ("127.0.0.1", "localhost"):
        print("Stopped: only the local preview (127.0.0.1 or localhost). A real site's link is a secret, and the recording shows the page.")
        return 2
    asked.out.mkdir(parents=True, exist_ok=True)
    film, picture = asked.out / "walk.mp4", asked.out / "walk.png"

    # A simulator that is on already answers with an error, which is fine. Then wait until it is ready.
    subprocess.run(["xcrun", "simctl", "boot", asked.device], capture_output=True, check=False)
    subprocess.run(["xcrun", "simctl", "bootstatus", asked.device], capture_output=True, check=True)
    subprocess.run(["xcrun", "simctl", "openurl", asked.device, asked.address], check=True)
    time.sleep(5)  # the page loads

    recorder = subprocess.Popen(["xcrun", "simctl", "io", asked.device, "recordVideo", "--codec", "h264", "--force", str(film)], stderr=subprocess.DEVNULL)
    try:
        time.sleep(1)
        walk = subprocess.run(
            ["xcodebuild", "test", "-quiet", "-project", str(SIMULATOR / "Taps.xcodeproj"), "-scheme", "Taps"]
            + ["-destination", f"platform=iOS Simulator,name={asked.device}", "-derivedDataPath", str(asked.out / "build")],
            env={**os.environ, "TEST_RUNNER_STEPS": str(asked.steps.resolve())},
            check=False,
        )
    finally:
        recorder.send_signal(signal.SIGINT)  # the recorder writes its file when it is asked to stop
        recorder.wait()

    if shutil.which("ffmpeg"):
        # One frame for each 3 seconds, side by side, with its time on it.
        stamp = r"drawtext=text='%{pts\:hms}':x=6:y=6:fontsize=22:fontcolor=yellow:box=1:boxcolor=black@0.7"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(film), "-vf", f"fps=1/3,scale=300:-1,{stamp},tile=8x2", "-frames:v", "1", str(picture)], check=False)
    print(f"The walk {'passed' if walk.returncode == 0 else 'FAILED'}. The recording: {film}" + (f"; the picture: {picture}" if picture.exists() else ""))
    return walk.returncode


if __name__ == "__main__":
    sys.exit(main())
