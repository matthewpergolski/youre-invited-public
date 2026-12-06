"""How many emails the site sends. Every email is counted here, before it goes, in each limit that covers its kind.

A guest link is shared, and a host link can leak: without limits, one holder could fill the host's inbox, or use up
the mail account's daily quota so that no reply email reaches any host. A full limit skips the email, or refuses it
when the host asked for it; what caused it is saved all the same.
"""

import datetime
import enum
import sys
from dataclasses import dataclass

from django.db import transaction

from . import invitation
from .models import Event, SiteMail


class Kind(enum.Enum):
    REPLY = "reply"
    TEST = "test"
    FEEDBACK = "feedback"
    # To an address the host typed, before its owner confirms it (`host_email`).
    CONFIRM = "confirm"
    # The one line to an address that replies no longer come to (`host_email`).
    NO_LONGER = "no longer"
    # The daily job's notice of what it will remove, and its report of what it removed (`cleanup`). They belong to no
    # invitation: only the site's day counts them.
    NOTICE = "notice"
    REPORT = "report"
    # The copy that goes to the admin before a delete for good (`hidden`). It belongs to no invitation either.
    COPY = "copy"


EVERY = frozenset(Kind)
# A confirm email has a limit of its own for each invitation (`host_email.CONFIRM_LIMITS`), and its "no longer" line
# goes once for each confirmed change: the hour is not theirs, so a full hour never hides a change from an address.
IN_THE_HOUR = frozenset({Kind.REPLY, Kind.TEST, Kind.FEEDBACK})
# Counted in every limit that covers it, but never held back: a flood of reply emails that fills a day must not hide a
# change of address from the owner of the old one. The confirm limit bounds it already, at one line for each change.
NEVER_HELD = frozenset({Kind.NO_LONGER})
AN_HOUR = datetime.timedelta(hours=1)
A_DAY = datetime.timedelta(days=1)

# The most emails for one invitation in one counted hour. A guest link is shared, and each saved reply can send one:
# without a limit, anyone who has the link could fill the host's inbox. A family dinner does not get this many.
# The hour is counted from its first email, so two hours that follow each other can hold up to twice this
# within sixty minutes; it is a limit on a flood, not a promise of an exact rate.
# What it costs: a guest who uses the hour up also stops the emails about other families' replies until the
# hour is over. The last email of the hour says so, and every reply is saved and is in Replies.
MAIL_AN_HOUR = 30
# The most emails for one invitation in one day: a flood that keeps to the hour still stops, after about three hours.
MAIL_A_DAY = 100
# The most emails from the whole site in one day, for every invitation together: far under any common free mail
# account's daily quota, so that a flood cannot use the account up and stop the reply emails of every host.
SITE_MAIL_A_DAY = 200
# The most feedback emails for one invitation in one day: a note is kept in Links whether its email goes or not, and
# a loop of notes must not use up the day of the reply emails.
FEEDBACK_A_DAY = 10

LAST_OF_THE_HOUR = f"This is email number {MAIL_AN_HOUR} in one hour. The site sends no more until that hour is over. Every reply is in host mode, under Replies."
HOUR_FULL = f"The site sent {MAIL_AN_HOUR} emails in this hour. It sends no more until that hour is over."
LAST_OF_THE_DAY = f"This is email number {MAIL_A_DAY} for this invitation in one day. The site sends no more for it until that day is over. Every reply is in host mode, under Replies."
DAY_FULL = f"The site sent {MAIL_A_DAY} emails for this invitation in one day. It sends no more for it until that day is over."
LAST_OF_THE_SITES_DAY = f"This is email number {SITE_MAIL_A_DAY} in one day, for all invitations together. The site sends no more until that day is over. Every reply is in host mode, under Replies."
SITE_DAY_FULL = f"The site sent {SITE_MAIL_A_DAY} emails in one day, for all invitations together. It sends no more until that day is over."
LAST_FEEDBACK_OF_THE_DAY = f"This is feedback email number {FEEDBACK_A_DAY} for this invitation in one day. The site sends no more feedback emails for it until that day is over. Every note is in host mode, under Links."
FEEDBACK_DAY_FULL = f"The site sent {FEEDBACK_A_DAY} feedback emails for this invitation in one day. It sends no more until that day is over."


@dataclass(frozen=True)
class Limit:
    """At most `most` emails of `kinds` within the time that starts at the first one. The count is kept on the site's
    one row when `site_wide`, else on the invitation's: `start` and `count` name the two fields."""

    most: int
    within: datetime.timedelta
    kinds: frozenset[Kind]
    site_wide: bool
    start: str
    count: str
    # For the log, when it holds an email back.
    held: str
    # The line on the last email it lets go.
    last: str
    # The refusal of an email the host asked for.
    full: str


# A refusal names the first limit that is full: a day that is full stays full after the hour.
LIMITS = (
    Limit(SITE_MAIL_A_DAY, A_DAY, EVERY, True, "mail_day", "mail_day_count", "the limit of a day for the whole site is reached", LAST_OF_THE_SITES_DAY, SITE_DAY_FULL),
    Limit(MAIL_A_DAY, A_DAY, EVERY, False, "mail_day", "mail_day_count", "the limit of a day for this invitation is reached", LAST_OF_THE_DAY, DAY_FULL),
    Limit(FEEDBACK_A_DAY, A_DAY, frozenset({Kind.FEEDBACK}), False, "feedback_day", "feedback_day_count", "the limit of feedback emails in a day is reached", LAST_FEEDBACK_OF_THE_DAY, FEEDBACK_DAY_FULL),
    Limit(MAIL_AN_HOUR, AN_HOUR, IN_THE_HOUR, False, "mail_hour", "mail_count", "the limit of an hour is reached", LAST_OF_THE_HOUR, HOUR_FULL),
)


@dataclass(frozen=True)
class Go:
    """The email may go. `lines`: the line of each limit it is the last email of, for its end."""

    lines: tuple[str, ...]


@dataclass(frozen=True)
class Full:
    limit: Limit


def count(event: Event | None, kind: Kind, emails: int = 1, went: bool = False) -> Go | Full:
    """Count `emails` emails of this kind for this invitation in every limit that covers them, or none of them when
    there is no room for all. With no invitation, only the site's limits count them. A kind in `NEVER_HELD` is counted
    and goes, full or not, and so are emails that `went` already.

    Under the invitation's row lock and the site's, so two requests at once never pass a limit. Call it outside any
    other transaction, and never wait for the mail server under it.

    One exception, on purpose: a delete for good (`hidden.delete`) counts its copy inside its own transaction, and sends
    it there, so that a copy that did not go leaves the count as it was. It holds the invitation's row and then the
    site's, the order every caller keeps, so no deadlock can happen; another email's count waits at most for the mail
    server's time-outs. Do not copy it: a delete is rare and the admin's alone."""
    moment = invitation.now()
    covering = [limit for limit in LIMITS if kind in limit.kinds and (event is not None or limit.site_wide)]
    with transaction.atomic():
        # The invitation's row first, then the site's: every caller locks in this order, so none waits on another.
        rows = {False: event and Event.objects.select_for_update().get(pk=event.pk), True: SiteMail.objects.select_for_update().get_or_create()[0]}
        for limit in covering:
            row, start = rows[limit.site_wide], getattr(rows[limit.site_wide], limit.start)
            # A new time starts one `within` after the first email of the last. A clock that is set back a little
            # starts none: only a moment that far or farther from the start does.
            if start is None or abs(moment - start) >= limit.within:
                setattr(row, limit.start, moment)
                setattr(row, limit.count, 0)
        full = None if kind in NEVER_HELD or went else next((limit for limit in covering if getattr(rows[limit.site_wide], limit.count) + emails > limit.most), None)
        if full:
            sys.stderr.write(f"mail: held back: {full.held}, for {f'invitation {event.pk}' if event else 'the site'}\n")
            return Full(full)
        changed = {False: {}, True: {}}
        for limit in covering:
            row = rows[limit.site_wide]
            setattr(row, limit.count, getattr(row, limit.count) + emails)
            changed[limit.site_wide] |= {limit.start: getattr(row, limit.start), limit.count: getattr(row, limit.count)}
        if event:
            Event.objects.filter(pk=event.pk).update(**changed[False])
        SiteMail.objects.filter(pk=rows[True].pk).update(**changed[True])
        return Go(tuple(limit.last for limit in covering if getattr(rows[limit.site_wide], limit.count) == limit.most))
