"""What this site was built from, for the host: the app's version, and the commit when the host that built it says so."""

import tomllib

from django.conf import settings


def number() -> str:
    """The app's version, from the one place that holds it: this folder's project file."""
    with (settings.BASE_DIR / "pyproject.toml").open("rb") as file:
        return tomllib.load(file)["project"]["version"]


def line() -> str:
    """ "v0.1.0 · 5915efc" on a site, "v0.1.0 · local" on a developer's machine."""
    commit = settings.COMMIT
    built = commit if len(commit) == 7 and all(char in "0123456789abcdef" for char in commit) else "local"
    return f"v{number()} · {built}"
