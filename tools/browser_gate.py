"""Wait until this computer has free CPU for a browser run, a recording, or the iOS Simulator.

    uv run tools/browser_gate.py                 # waits up to 30 minutes
    uv run tools/browser_gate.py --minutes 60

The gate opens when the CPU was at least 30% idle on average over the last 60 seconds. It samples every 5 seconds, so
it always takes at least 60 seconds. Exit 0: the gate is open. Exit 1: the time ran out. Exit 2: the CPU could not be
read. Why 30%: 1,120 timing-sensitive test runs at 43% idle or more had no failure, and the state where timing tests
failed had about 1% idle (2026-11-17). 30 is a margin, not a measured edge: raise it if timing tests fail near it.
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
import time
from collections import deque
from collections.abc import Callable

IDLE_AT_LEAST = 30.0
WINDOW_SECONDS = 60
EVERY_SECONDS = 5
SAMPLES = WINDOW_SECONDS // EVERY_SECONDS
IDLE = re.compile(r"CPU usage:.*?([\d.]+)% idle")


def idle_now() -> float:
    """The CPU's idle share over the next 5 seconds. `top` reports since its start in the first sample, so read the second."""
    said = subprocess.run(["top", "-l", "2", "-n", "0", "-s", str(EVERY_SECONDS)], capture_output=True, text=True, check=True).stdout
    return float(IDLE.findall(said)[-1])


def wait(sample: Callable[[], float], say: Callable[[str], None], minutes: float, clock: Callable[[], float] = time.monotonic) -> bool:
    """`minutes` is time on the clock, not a count of samples: a slow `top` still gives up on time. The first minute of samples always runs."""
    give_up = clock() + minutes * 60
    window: deque[float] = deque(maxlen=SAMPLES)
    taken = 0
    while True:
        window.append(sample())
        taken += 1
        if len(window) < SAMPLES:
            continue
        mean = sum(window) / SAMPLES
        if mean >= IDLE_AT_LEAST:
            say(f"The gate is open: the CPU was {mean:.0f}% idle over the last {WINDOW_SECONDS} s (it needs {IDLE_AT_LEAST:.0f}%). Start the run.")
            return True
        if clock() >= give_up:
            break
        if taken % SAMPLES == 0:
            say(f"Waiting: the CPU was {mean:.0f}% idle over the last {WINDOW_SECONDS} s; the gate opens at {IDLE_AT_LEAST:.0f}%.")
    say(
        f"The gate stayed shut for {minutes:g} minutes: the CPU was {mean:.0f}% idle over the last {WINDOW_SECONDS} s. "
        "See what is busy (ps -axo pid,pcpu,comm -r | head), then run this again. Start no browser run until it opens."
    )
    return False


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Wait until the CPU has been at least 30% idle on average over the last 60 seconds.")
    parser.add_argument("--minutes", type=float, default=30, help="how long to wait before giving up (default 30)")
    asked = parser.parse_args(argv)
    try:
        return 0 if wait(idle_now, print, asked.minutes) else 1
    except (OSError, subprocess.CalledProcessError, IndexError, ValueError) as error:
        print(f"The CPU's idle share could not be read with top ({type(error).__name__}). Start no browser run until this works.")
        return 2


if __name__ == "__main__":
    sys.exit(main())
