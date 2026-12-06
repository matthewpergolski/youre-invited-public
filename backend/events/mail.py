"""Email to the host when a family replies.

The site sends through the host's own mail account, named by the SMTP_* settings (`config/env.py` reads them).
A site without them sends nothing. A reply is saved before any of this runs, and a failed email is the host's
to see: it never reaches the guest.
"""

import hashlib
import ssl
import sys
import threading
from dataclasses import dataclass, replace
from email.message import EmailMessage
from email.utils import formatdate, parseaddr
from pathlib import Path
from urllib.parse import urljoin

from django.conf import settings
from django.utils.html import escape

from . import shell
from .mail_colours import COLOURS
from .theme_list import THEMES

# Seconds. A guest's save waits this long for the email, and no step of a send takes longer.
WAIT = 8
NOT_SET_UP = "Email is not set up on this site."
# A reply under a name that starts so is a check of a site: it sends no email.
CHECK_NAME = "zztest"

SAMPLE = {"household": "Sample", "coming": True, "headcount": 4, "names": "Anna, Ben, Cal, Dee", "brings": ["Pumpkin pie"], "food_note": "no nuts"}


def one_line(value) -> str:
    """Text that is safe in a mail header: no line break can start a header of its own."""
    return " ".join(str(value or "").split())


def ready() -> bool:
    """Whether this site has a mail account it can use."""
    return settings.MAIL is not None


def hidden(address: str) -> str:
    """An address with most of it hidden: `s•••@example.com`."""
    local, _, domain = parseaddr(address)[1].partition("@")
    return f"{local[:1]}•••@{domain}"


def hidden_to() -> str:
    """Where the admin's email goes, with most of the address hidden. Blank when the site cannot send."""
    return hidden(settings.MAIL["to"]) if ready() else ""


IN_HOST_MODE = "Every reply is in host mode, under Replies."
SERIF = "'Iowan Old Style', Palatino, 'Palatino Linotype', Georgia, serif"


@dataclass(frozen=True)
class Email:
    """One email to the host about a reply, in its parts, so that its text and its HTML say the same words in the same
    order. A guest's words are in `rows` only: never in the subject, and never inside a sentence of the site's.

    `look` is a key of `theme_list.THEMES`, and `picture` the full address of its moving picture (`picture_of`): the
    one thing from outside that the HTML shows. It has no code in it, and the email reads fully without it."""

    subject: str
    # "New reply" or "Changed reply", then the invitation's name (or "") and the answer: "coming (2)".
    news: str
    event: str
    answer: str
    rows: tuple[tuple[str, str], ...]
    look: str
    picture: str
    before: tuple[str, ...] = ()
    after: tuple[str, ...] = (IN_HOST_MODE,)

    def ending(self, *lines: str) -> Email:
        return replace(self, after=(*self.after, *lines))

    def text(self) -> str:
        opening = f"{self.news}{f' to {self.event}' if self.event else ''}: {self.answer}."
        rows = [f"{what} {said}" if what.endswith("?") else f"{what}: {said}" for what, said in self.rows]
        return "\n\n".join([*self.before, opening, "\n".join(rows), *self.after]) + "\n"

    def html(self) -> str:
        """The same email for a mail app that shows HTML: the look's colours on plain tables, with inline styles. The
        light look is inline; a mail app in its dark look takes the dark one from the head. No script, no font to
        fetch, and no address but the picture's."""
        colours = COLOURS[THEMES[self.look]["occasion"]]
        light, dark, button = colours["light"], colours["dark"], colours["button"]
        ground = colours["ground"]
        cell = "padding:10px 0;border-top:1px solid {line};vertical-align:top;overflow-wrap:anywhere;word-break:break-word;"
        rows = "".join(
            f'<tr><td class="soft rule" style="{cell.format(line=light["line"])}width:40%;padding-right:14px;color:{light["softText"]};font-size:15px;">{escape(what)}</td>'
            f'<td class="ink rule" style="{cell.format(line=light["line"])}color:{light["ink"]};font-size:16px;">{escape(said)}</td></tr>'
            for what, said in self.rows
        )
        before = "".join(
            f'<p class="soft rule" style="margin:0 0 20px;padding:10px 14px;border:1px dashed {light["line"]};border-radius:8px;font-style:italic;font-size:15px;color:{light["softText"]};">{escape(line)}</p>'
            for line in self.before
        )
        title = f'<h1 class="ink" style="margin:0 0 16px;font-size:30px;line-height:1.15;font-weight:normal;color:{light["ink"]};">{escape(self.event)}</h1>' if self.event else ""
        after = "".join(f'<p style="margin:16px 0 0;font-size:14px;line-height:1.5;color:{colours["groundText"]};">{escape(line)}</p>' for line in self.after)
        return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>{escape(self.subject)}</title>
<style>
:root {{ color-scheme: light dark; supported-color-schemes: light dark; }}
@media (prefers-color-scheme: dark) {{
  .card {{ background-color: {dark["card"]} !important; }}
  .ink {{ color: {dark["ink"]} !important; }}
  .accent {{ color: {dark["accentText"]} !important; }}
  .soft {{ color: {dark["softText"]} !important; }}
  .rule {{ border-color: {dark["line"]} !important; }}
}}
@media (max-width: 520px) {{
  .pad {{ padding: 24px 20px 26px !important; }}
}}
</style>
</head>
<body style="margin:0;padding:0;background-color:{ground};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{ground}" style="background-color:{ground};font-family:{SERIF};">
<tr><td align="center" style="padding:24px 12px 32px;">
<table role="presentation" class="card" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="{light["card"]}" style="width:100%;max-width:600px;background-color:{light["card"]};border-radius:14px;overflow:hidden;">
<tr><td style="padding:0;font-size:0;line-height:0;"><img src="{escape(self.picture)}" width="600" alt="" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>
<tr><td class="pad" style="padding:30px 36px 32px;text-align:left;font-family:{SERIF};">
{before}<p class="accent" style="margin:0 0 6px;font-size:13px;letter-spacing:0.16em;text-transform:uppercase;color:{light["accentText"]};">{escape(self.news)}{" to" if self.event else ""}</p>
{title}<p style="margin:0 0 24px;"><span style="display:inline-block;padding:7px 18px;border-radius:999px;background-color:{button["ground"]};color:{button["words"]};font-size:16px;">{escape(self.answer)}</span></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-family:{SERIF};">{rows}</table>
</td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;"><tr><td style="padding:0 8px;text-align:left;font-family:{SERIF};">{after}</td></tr></table>
</td></tr>
</table>
</body>
</html>
"""


# The moving pictures, beside the link pictures (`pages.PUBLIC`), as the repo holds them.
MOVING = Path(__file__).parent / "open" / "themes"


def mark_of(file: Path) -> str:
    """A mark of a picture's bytes. A mail app's proxy keeps a picture by its address, so a new picture under the old
    address never reaches it: the address carries this mark, and a new picture gets a new one. "" for no file."""
    try:
        return hashlib.sha256(file.read_bytes()).hexdigest()[:8]
    except OSError:
        return ""


# Once, when the site starts: the pictures change only with a deploy.
MARKS = {look: mark_of(MOVING / f"{look}.gif") for look in THEMES}


def picture_of(look: str, site: str) -> str:
    """The full address of the picture at the top of an email in this look: its link picture, with the mascot's move,
    and the mark of its bytes (the server answers it with or without the mark). Nearly every mail app plays it; one that
    shows only its first frame shows the link picture."""
    return urljoin(site, f"/preview/{look}.gif?v={MARKS[look]}")


def reply_email(event_name: str, reply: dict, changed: bool, answers: list = (), *, theme: str, site: str, food: bool = True) -> Email:
    """The email about one reply, to the invitation of this name, in the look of its theme. No link, no code, no address.

    `reply` is a reply as the host's list has it (`hosting`: with `brings`, its dishes in words). `answers` is a
    (question, answer) pair for each question the family answered, as written for a person. A question that is not
    asked, or that the family left empty, has none. `site` is the site's own address, for the look's picture. With no
    `food`, the email has no "Bringing" and no "Allergies": the form did not ask them."""
    answer = "not coming"
    if reply["coming"]:
        answer = f"coming ({reply['headcount']})" if reply["headcount"] else "coming"
    # A test email from an invitation with no name yet names none.
    named = one_line(event_name)
    news = "Changed reply" if changed else "New reply"
    subject = f"{named}: a {news.lower()}, {answer}" if named else f"A {news.lower()}: {answer}"
    rows = [("Name", one_line(reply["household"]))]
    if reply["coming"]:
        told = [
            ("Who is coming", reply.get("names")),
            ("Bringing", ", ".join(reply.get("brings") or []) if food else None),
            ("Allergies", reply.get("food_note") if food else None),
            *answers,
        ]
        rows += [(one_line(what), one_line(value)) for what, value in told if value]
    look = shell.worn(theme)
    return Email(subject, news, named, answer, tuple(rows), look, picture_of(look, site))


def sample_email(event_name: str, *, theme: str, site: str, food: bool = True) -> Email:
    """A sample of the email a reply to this invitation sends, for the host to try the mail account with."""
    email = reply_email(event_name, SAMPLE, False, theme=theme, site=site, food=food)
    return replace(email, subject=f"Test: {email.subject}", before=("This is a test. Nobody replied; a real email looks like this.",))


def _invitation(event_name: str) -> str:
    return one_line(event_name) or "this invitation"


def confirm_email(event_name: str, link: str, *, theme: str, site: str) -> tuple[str, str, str]:
    """The one email to an address before it gets any reply: its subject, text, and HTML. It holds the invitation's
    name and the confirm link, and nothing of a guest's. The HTML wears the invitation's look, as the reply email does."""
    named = _invitation(event_name)
    # The subject holds none of the invitation's words: a leaked host link chooses them, and a stranger reads a subject.
    subject = "Confirm that reply emails come here"
    heading = f"Confirm that replies to {named} come here"
    lines = (
        f"The host of {named} asked that an email about each reply come to this address.",
        "Nothing more comes here until you confirm. The link works once, for 24 hours.",
        'If this was not you, do nothing. Or open the link and choose "No, this was not me".',
    )
    text = "\n\n".join([lines[0], f"To confirm, open this link:\n{link}", *lines[1:]]) + "\n"
    look = shell.worn(theme)
    colours = COLOURS[THEMES[look]["occasion"]]
    light, button = colours["light"], colours["button"]
    words = "".join(f'<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:{light["ink"]};">{escape(line)}</p>' for line in lines[1:])
    html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>{escape(heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:{colours["ground"]};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{colours["ground"]}" style="background-color:{colours["ground"]};font-family:{SERIF};">
<tr><td align="center" style="padding:24px 12px 32px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="{light["card"]}" style="width:100%;max-width:600px;background-color:{light["card"]};border-radius:14px;overflow:hidden;">
<tr><td style="padding:0;font-size:0;line-height:0;"><img src="{escape(picture_of(look, site))}" width="600" alt="" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>
<tr><td style="padding:30px 32px 26px;text-align:left;font-family:{SERIF};">
<h1 style="margin:0 0 16px;font-size:26px;line-height:1.2;font-weight:normal;color:{light["ink"]};">{escape(heading)}</h1>
<p style="margin:0 0 22px;font-size:16px;line-height:1.5;color:{light["ink"]};">{escape(lines[0])}</p>
<p style="margin:0 0 24px;"><a href="{escape(link)}" style="display:inline-block;padding:12px 22px;border-radius:999px;background-color:{button["ground"]};color:{button["words"]};font-size:17px;text-decoration:none;">Confirm</a></p>
{words}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
"""
    return subject, text, html


def no_longer_email(event_name: str) -> tuple[str, str]:
    """The one line to an address that replies no longer come to: its subject, and its text."""
    line = f"Replies to {_invitation(event_name)} no longer come here."
    return line, line + "\n"


def deliver(found: dict, message: EmailMessage) -> None:
    """Hand one message to the mail server, always over an encrypted connection.

    On a developer's machine a stand-in can take its place (`MAIL_STAND_IN`, a folder): the message is written
    there and sent to nobody; while that folder holds a file named `refuses`, the stand-in refuses."""
    import smtplib

    if settings.MAIL_STAND_IN:
        folder = Path(settings.MAIL_STAND_IN)
        if (folder / "refuses").exists():
            raise smtplib.SMTPAuthenticationError(535, b"the stand-in refuses")
        folder.mkdir(parents=True, exist_ok=True)
        (folder / f"{len(list(folder.glob('*.eml'))) + 1:03}.eml").write_bytes(bytes(message))
        return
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
        server.send_message(message)


@dataclass(frozen=True)
class Attachment:
    """A file that goes with an email: its name, its type ("text/csv"), and its bytes."""

    name: str
    kind: str
    data: bytes


def send(subject: str, body: str, html: str = "", to: str | None = None, attachments: tuple[Attachment, ...] = ()) -> str | None:
    """Send one email, with an HTML part beside the text when there is one, and its attachments. None when it went;
    otherwise the reason, in words for the host. `to`: an address the site checked (`host_email`); None is the site's
    own, the admin's."""
    found = settings.MAIL
    if not found:
        return NOT_SET_UP
    message = EmailMessage()
    # A site that is not prod says which site it is, so that a test is not taken for a real reply.
    message["Subject"] = (f"[{settings.SITE}] " if settings.SITE else "") + one_line(subject)
    message["From"] = found["from"]
    message["To"] = to or found["to"]
    message["Date"] = formatdate()
    message.set_content(body)
    if html:
        message.add_alternative(html, subtype="html")
    for one in attachments:
        maintype, _, subtype = one.kind.partition("/")
        message.add_attachment(one.data, maintype=maintype, subtype=subtype, filename=one.name)
    try:
        deliver(found, message)
    except (OSError, ValueError) as err:  # every mail and network error is an OSError
        # The kind of error only: its text can hold an address or the server's answer.
        sys.stderr.write(f"mail: not sent: {type(err).__name__}\n")
        return reason(err)
    return None


LOGIN_REFUSED = "The mail server refused the user name or the password."
RECIPIENT_REFUSED = "The mail server refused the email."
# An email that the server refused with one of these did not go: no address got it. Any other failure (a timeout, a
# dropped line) can come after the server took the email, so it may have gone.
NOT_SENT = (LOGIN_REFUSED, RECIPIENT_REFUSED)


def reason(err: Exception) -> str:
    """Why the mail server did not take it, in words for the host. Never the server's own text."""
    import smtplib

    if isinstance(err, smtplib.SMTPAuthenticationError):
        return LOGIN_REFUSED
    if isinstance(err, (smtplib.SMTPRecipientsRefused, smtplib.SMTPSenderRefused)):
        return RECIPIENT_REFUSED
    if isinstance(err, smtplib.SMTPException):
        return "The mail server stopped before it took the email."
    return "The mail server did not answer."


def send_within(subject: str, body: str, html: str = "", to: str | None = None) -> None:
    """Send, but give up waiting after WAIT seconds. The caller goes on; the email may still arrive."""
    thread = threading.Thread(target=send, args=(subject, body, html, to), daemon=True)
    thread.start()
    thread.join(WAIT)
    if thread.is_alive():
        sys.stderr.write("mail: slow: the reply is saved and the guest was answered\n")


def is_a_check(household: str) -> bool:
    """A made-up reply that a check of a site makes: its name starts with "Zztest"."""
    return one_line(household).casefold().startswith(CHECK_NAME)
