"""Try a mail account with no Django app: sign in, send nothing.

Used by `tools/mail_settings.py` before it writes SMTP_* settings to Vercel.
"""

from __future__ import annotations

import smtplib
import ssl
from email.message import EmailMessage
from email.utils import parseaddr

WAIT = 8
NAMES = ("SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "SMTP_FROM", "SMTP_TO")
FIELDS = ("HOST", "PORT", "USER", "PASSWORD", "FROM", "TO")  # each is a setting, SMTP_<name>


def account(settings: dict) -> dict | None:
    """The mail account from the given SMTP_* values. None when one of them cannot be used."""
    found = {name: str(settings.get(f"SMTP_{name}") or "").strip() for name in FIELDS}
    if any("\r" in value or "\n" in value for value in found.values()):
        return None
    sender = found["FROM"] or found["USER"]
    to = found["TO"] or sender
    port = found["PORT"] or "587"
    if not found["HOST"] or "@" not in parseaddr(sender)[1] or "@" not in parseaddr(to)[1]:
        return None
    if not (port.isascii() and port.isdigit() and len(port) <= 5 and 0 < int(port) < 65536):
        return None
    return {"host": found["HOST"], "port": int(port), "user": found["USER"], "password": found["PASSWORD"], "from": sender, "to": to}


def deliver(found: dict, message: EmailMessage | None) -> None:
    """Hand one message to the mail server, always over an encrypted connection.

    With no message it only signs in: a way to try an account and send nothing.
    """
    context = ssl.create_default_context()
    if found["port"] == 465:
        server = smtplib.SMTP_SSL(found["host"], 465, context=context, timeout=WAIT)
    else:
        server = smtplib.SMTP(found["host"], found["port"], timeout=WAIT)
    with server:
        if found["port"] != 465:
            server.starttls(context=context)
        if found["user"] and found["password"]:
            server.login(found["user"], found["password"])
        if message is not None:
            server.send_message(message)


def reason(err: Exception) -> str:
    """Why the mail server did not take it, in words for the host. Never the server's own text."""
    if isinstance(err, smtplib.SMTPAuthenticationError):
        return "The mail server refused the user name or the password."
    if isinstance(err, smtplib.SMTPException):
        return "The mail server refused the email."
    return "The mail server did not answer."
