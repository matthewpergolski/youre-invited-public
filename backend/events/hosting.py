"""What the host sees: every household once, with its reply; the totals; and what is still open."""

import datetime
from dataclasses import dataclass

from django.db import transaction
from django.db.utils import DatabaseError

from . import (
    host_email,
    invited,
    mail,
    mail_limits,
    menu,
    names,
    questions,
    replies,
    zones,
)
from .models import Event, Question, Reply


def _reply(reply: Reply, asked: list[Question], zone: datetime.tzinfo) -> dict:
    """A household's reply, in full, for the host: the reply as the household's own page has it, the words of its
    dishes, and the day of its last change where the event is."""
    brought = [dish.label for dish in reply.dishes.all()]
    if reply.other:
        brought.append(reply.other_detail or menu.OTHER_LABEL)
    return {**replies.for_guest(reply, asked), "brings": brought, "replied": reply.updated_at.astimezone(zone).date()}


def households(event: Event) -> list[dict]:
    """Each household once. The invited ones first, in the host's order; then those that replied without being
    on the list, in the order they replied."""
    asked = questions.own(event)
    zone = zones.of(event.time_zone)
    by_key = {reply.household_key: reply for reply in event.replies.prefetch_related("dishes", "answers")}
    rows = []
    for row in invited.of(event):
        reply = by_key.pop(row.household_key, None)
        rows.append({"key": row.household_key, "household": row.household, "invited": True, "reply": _reply(reply, asked, zone) if reply else None})
    for key, reply in by_key.items():
        rows.append({"key": key, "household": reply.household, "invited": False, "reply": _reply(reply, asked, zone)})
    return rows


def counts(event: Event) -> list[dict]:
    """For each question of the host's own that has a fixed set of answers (yes or no, multiple choice): how many
    households that are coming gave each answer, and how many gave none."""
    coming = list(event.replies.filter(coming=True).prefetch_related("answers"))
    lines = []
    for question in questions.own(event):
        if question.kind == Question.TEXT:
            continue
        said = [next((answer.value for answer in reply.answers.all() if answer.question_id == question.id), None) for reply in coming]
        answers = (("yes", "yes"), ("no", "no")) if question.kind == Question.YES_NO else tuple((choice, choice) for choice in questions.choices_of(question))
        each = [{"answer": words, "households": said.count(value)} for value, words in answers]
        lines.append({"key": question.key, "words": question.words, "said": each, "none": len(said) - sum(one["households"] for one in each)})
    return lines


class Refused(Exception):
    """A change by the host is not made. The words say why."""


def set_own(event: Event, headcount: int | None) -> None:
    """How many people the host's own household is; None takes the number away. It takes the event's lock, as
    every change does, so that the host's view is read as one moment."""
    if headcount is not None and not 1 <= headcount <= replies.MAX_PEOPLE:
        raise Refused(f"Please type a number of people from 1 to {replies.MAX_PEOPLE}.")
    with transaction.atomic():
        Event.objects.select_for_update().get(pk=event.pk)
        Event.objects.filter(pk=event.pk).update(host_headcount=headcount)
    event.host_headcount = headcount


def set_email(event: Event, on: bool, site: str) -> None:
    """The host's switch "Email me when a family replies". Turning it on sends a test email first: the switch
    goes on only when that email went."""
    if not mail.ready():
        raise Refused(mail.NOT_SET_UP)
    if on:
        send_test(event, site)
    with transaction.atomic():
        Event.objects.select_for_update().get(pk=event.pk)
        Event.objects.filter(pk=event.pk).update(email_replies=on)
    event.email_replies = on


def send_test(event: Event, site: str) -> None:
    """Send the admin one test email, whatever the switch says, in the invitation's look. It counts in the
    limits, as every email does, so a test cannot send more than they allow; a full one refuses it in its words.
    `site` is the site's own address, for the look's link picture."""
    if not mail.ready():
        raise Refused(mail.NOT_SET_UP)
    counted = mail_limits.count(event, mail_limits.Kind.TEST)
    if isinstance(counted, mail_limits.Full):
        raise Refused(counted.limit.full)
    email = mail.sample_email(event.name, theme=event.theme, site=site, food=event.meal != Event.NO_FOOD).ending(*counted.lines)
    why = mail.send(email.subject, email.text(), email.html())
    if why:
        raise Refused(why)


def _phrase(question: Question, answer: str) -> tuple[str, str]:
    """A question and its answer, for a person: ("Bringing a pet", "No"), or ("Staying over?", "Yes")."""
    said = {"yes": "Yes", "no": "No"}.get(answer, answer) if question.kind == Question.YES_NO else answer
    return question.words.strip(), said


@dataclass(frozen=True)
class Told:
    """One email about a reply, and where it goes: None is the site's own address (the admin's switch), else the host
    of the invitation's confirmed address."""

    email: mail.Email
    to: tuple[str | None, ...]


def _to_whom(event: Event) -> tuple[str | None, ...]:
    """Where the email about a reply goes, as the row says now. A row that cannot be read sends none, and the save goes on."""
    try:
        row = Event.objects.only("email_replies", "reply_to", "reply_to_confirmed", "reply_to_code").get(pk=event.pk)
    except (DatabaseError, Event.DoesNotExist):
        return ()
    host = host_email.confirmed_address(row)
    return ((None,) if row.email_replies else ()) + ((host,) if host else ())


def email_for(event: Event, reply: Reply, was: dict | None, site: str) -> Told | None:
    """The email about a guest's reply, in the invitation's look, and where it goes; None when none is to be sent.

    None when: the admin's switch is off and the host of the invitation has no confirmed address; the site has no mail
    account; the reply is a check of the site (its name starts with "Zztest"); or the save changed nothing. It writes
    nothing: `tell` counts each email and sends it. `was` is the reply as it was before the save (`replies.save` keeps
    it), None for a new one."""
    to = _to_whom(event)
    if not to or not mail.ready() or mail.is_a_check(reply.household):
        return None
    asked = questions.own(event)
    now = _reply(reply, asked, zones.of(event.time_zone))
    if was is not None and was == replies.for_guest(reply, asked):
        return None
    lines = [_phrase(question, now["answers"][question.key]) for question in asked if question.key in now["answers"]]
    return Told(mail.reply_email(event.name, now, was is not None, lines, theme=event.theme, site=site, food=event.meal != Event.NO_FOOD), to)


def tell(event: Event, told: Told | None) -> None:
    """Send each email that `email_for` wrote, while no limit is full. Each address is one email in the limits.

    Call it after the reply's own transaction is over: the count is saved by itself, and the mail server is never
    waited for under a lock."""
    for to in told.to if told else ():
        counted = mail_limits.count(event, mail_limits.Kind.REPLY)
        if isinstance(counted, mail_limits.Full):
            return
        email = told.email.ending(*counted.lines)
        mail.send_within(email.subject, email.text(), email.html(), to=to)


def counted_twice(event: Event, rows: list[dict]) -> str | None:
    """A warning for the host, or None: the host's own number is set, and a reply that is coming has the host's
    household's name. If that reply is the host's own household, its people are at the table twice.

    The reply is not refused and nothing is taken out of the count: relatives share a host's last name, and the
    site cannot tell a guest of that name from the host."""
    if not event.host_headcount:
        return None
    own_key = names.key(event.host_household)
    same = next((row["reply"] for row in rows if row["key"] == own_key and row["reply"] and row["reply"]["coming"] and row["reply"]["headcount"]), None)
    if same is None:
        return None
    people = "1 person" if same["headcount"] == 1 else f"{same['headcount']} people"
    # A host of one person, or of friends, has no household: the words of the Replies panel for that gathering ("you").
    if event.gathering in (Event.ONE, Event.FRIENDS):
        return f"The {same['household']} reply ({people}) has your own name. If it is you, you are counted twice: take your own number away, or delete that reply."
    return f"The {same['household']} reply ({people}) has your own household's name. If it is your own household, it is counted twice: take your own number away, or delete that reply."


def view(event: Event) -> dict:
    """Everything the host's panels show, but the links: `access` alone knows those."""
    rows = households(event)
    sent = [row["reply"] for row in rows if row["reply"]]
    coming = [reply for reply in sent if reply["coming"]]
    taken = {key for reply in coming for key in reply["dishes"]}
    guests = sum(reply["headcount"] for reply in coming)
    return {
        "households": rows,
        # The host's own household: not a reply, and never shown to a guest.
        "own": {"household": event.host_household, "headcount": event.host_headcount, "twice": counted_twice(event, rows)},
        "totals": {
            "replied": len(sent),
            "coming": len(coming),
            "not_coming": len(sent) - len(coming),
            # At the table: the guests who are coming, and the host's own household once its number is set.
            "people": guests + (event.host_headcount or 0),
            "guests": guests,
            "no_number": sum(1 for reply in coming if not reply["headcount"]),
        },
        "listed": sum(1 for row in rows if row["invited"]),
        "waiting": [row["household"] for row in rows if row["invited"] and not row["reply"]],
        # A dish on the menu that no household brings yet. The host's own dishes are not open.
        "open_dishes": [dish.label for dish in menu.on_the_menu(event) if not dish.host and dish.key not in taken],
        "counts": counts(event),
        # The switch for the email about a reply: whether the site can send at all, whether the host asked for
        # it, and where it goes, with most of the address hidden. Never a setting's own value.
        "email": {"ready": mail.ready(), "on": mail.ready() and event.email_replies, "to": mail.hidden_to()},
        # The address of the host of this invitation, confirmed or waiting, with most of it hidden.
        "reply_to": host_email.view(event),
        "questions": questions.for_host(event),
        "asked": questions.for_guests(event),
        "stamp": questions.stamp(event),
    }
