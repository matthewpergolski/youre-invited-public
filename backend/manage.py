#!/usr/bin/env python
"""Django's command-line utility for administrative tasks."""
import os
import sys
from pathlib import Path


def local_settings():
    """On a developer's machine, settings may sit in backend/.env.local (never committed). The host sets its own."""
    file = Path(__file__).resolve().parent / ".env.local"
    if not file.is_file():
        return
    for line in file.read_text(encoding="utf-8").splitlines():
        name, found, value = line.partition("=")
        if found and name.strip() and not name.lstrip().startswith("#"):
            os.environ.setdefault(name.strip(), value.strip().strip("\"'"))


def servers_elsewhere():
    """What a command from this file would reach that is not this machine. tools/check.py asks before it runs one."""
    local_settings()
    from config import env

    return env.servers_elsewhere(os.environ)


def main():
    """Run administrative tasks."""
    local_settings()
    # A command from this file is a developer's: runserver, test, migrate. A site starts through config/wsgi.py.
    os.environ.setdefault("INVITATIONS_LOCAL", "1")
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError(
            "Couldn't import Django. Are you sure it's installed and "
            "available on your PYTHONPATH environment variable? Did you "
            "forget to activate a virtual environment?"
        ) from exc
    execute_from_command_line(sys.argv)


if __name__ == '__main__':
    main()
