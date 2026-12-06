"""An event's questions: as a guest meets them, as the host changes them, and the answers to the host's own."""

import hashlib
import json
import secrets

from django.db import transaction
from django.db.models import Count

from . import typed
from .models import BUILT_IN, Event, Question, Reply

MAX_ANSWER = 200
MAX_WORDS = 80
# How many questions of the host's own an event can have.
MAX_OWN = 10
MIN_CHOICES = 2
MAX_CHOICES = 8
MAX_CHOICE = 40

# What the Questions panel says under a built-in question that is not asked, or that a guest may leave empty.
NOTES = {
    "coming": "A reply then means yes: guests have no way to say no.",
    "household": 'A reply with no last name is saved as "Guest".',
    "headcount": "The total of people then says how many families gave no number.",
}
DISHES_NOT_ASKED = "The table then shows your dishes only."
NOT_WHILE_NO_FOOD = "Not asked while Food is No food (Event panel)."
NOT_WHILE_ONE = "Not asked while Who's invited is Just one person (Event panel)."
# The two questions about food. While an event has no food, neither is asked (`is_asked`).
FOOD = ("dishes", "food_note")
# The two questions about who comes. While an event is for one person, neither is asked: the reply is that person.
PARTY = ("headcount", "names")


class Wrong(Exception):
    """An answer cannot be taken. The words say why, for the guest. `key`: the question they are about, if one."""

    def __init__(self, words: str, key: str = ""):
        super().__init__(words)
        self.key = key


class Refused(Exception):
    """A change to the questions is not made. The words say why, for the host."""


def choices_of(question: Question) -> list[str]:
    return [line for line in question.choices.split("\n") if line]


# "Can you make it?" stays first: a No ends the form there, and a family that is not coming is asked only its name.
FIRST = "coming"
STAYS_FIRST = '"Can you make it?" stays first: a No ends the form there.'


def _in_order(rows) -> list[Question]:
    """The questions in the host's order: "Can you make it?" first, then every other one, built in or the
    host's own, by its place. The host's own can stand between the built-in ones."""
    return sorted(rows, key=lambda question: (question.key != FIRST, question.place, question.id))


def held(event: Event, key: str) -> str | None:
    """Why the event holds this question back whatever its own setting, in words for the host; None when it does not.
    With no food, the food questions; for one person, how many and who. The one place of this rule."""
    if event.meal == Event.NO_FOOD and key in FOOD:
        return NOT_WHILE_NO_FOOD
    if event.gathering == Event.ONE and key in PARTY:
        return NOT_WHILE_ONE
    return None


def is_asked(event: Event, key: str, setting: bool) -> bool:
    """Whether the form asks this question now: its own setting, unless the event holds it back (`held`). The row
    keeps its setting for when the food or the gathering changes back."""
    return setting and held(event, key) is None


def for_guests(event: Event) -> list[dict]:
    """The questions the form asks, in order."""
    asked_now = _in_order(question for question in event.questions.all() if is_asked(event, question.key, question.asked))
    return [{"key": q.key, "words": q.words, "kind": q.kind or "built_in", "required": q.required, "choices": choices_of(q)} for q in asked_now]


def stamp(event: Event) -> str:
    """A mark of the questions as a form has them: which are asked, in which words, which must be answered, and how.

    A page sends it back with a reply. When the questions changed in between, the marks differ, and the reply is
    refused whole. The order of the questions is not in it: an answer goes by its question's key."""
    rows = sorted([q.key, q.words, q.kind, q.required, q.choices] for q in event.questions.all() if is_asked(event, q.key, q.asked))
    return hashlib.sha256(json.dumps(rows).encode()).hexdigest()[:16]


def built_in(event: Event) -> dict[str, tuple[bool, bool]]:
    """For each built-in question: whether it is asked, and whether it must be answered. Its starting settings
    when an event has no row for it."""
    rows = {question.key: question for question in event.questions.all() if question.built_in}
    return {key: (is_asked(event, key, rows[key].asked if key in rows else True), rows[key].required if key in rows else required) for key, _words, required in BUILT_IN}


def own(event: Event) -> list[Question]:
    """The host's own questions that are asked, in order."""
    return [question for question in event.questions.all() if question.asked and not question.built_in]


def check(sent: dict, asked: list[Question]) -> dict[str, str]:
    """The answers to keep, by question key. An answer left empty is a question skipped, and has no entry:
    a question that must be answered cannot be skipped."""
    by_key = {question.key: question for question in asked}
    if any(key not in by_key for key in sent):
        raise Wrong("One of the questions is no longer asked. Please reload the page, then answer again.")
    kept = {}
    for question in asked:
        value = typed.text(sent.get(question.key))
        if not value:
            if question.required:
                raise Wrong(f'Please answer "{question.words}".', question.key)
            continue
        if question.kind == Question.YES_NO:
            if value not in ("yes", "no"):
                raise Wrong(f'The answer to "{question.words}" must be yes or no.', question.key)
        elif question.kind == Question.CHOICE:
            if value not in choices_of(question):
                raise Wrong(f'The answer to "{question.words}" must be one of its choices.', question.key)
        else:
            if len(value) > MAX_ANSWER:
                raise Wrong(f'The answer to "{question.words}" can have at most {MAX_ANSWER} characters.', question.key)
        kept[question.key] = value
    return kept


def given(reply: Reply, asked: list[Question]) -> dict[str, str]:
    """The answers a household has to the questions that are asked now, in order."""
    held = {answer.question_id: answer.value for answer in reply.answers.all()}
    return {question.key: held[question.id] for question in asked if question.id in held}


def shown(reply: Reply, asked: list[Question]) -> dict[str, str]:
    """The same, as a page shows them: a household that is not coming shows none, and keeps them."""
    return given(reply, asked) if reply.coming else {}


# ---- The host changes the questions. ----


def _families(number: int) -> str:
    return "1 family" if number == 1 else f"{number} families"


def locked(answered: int) -> str | None:
    """Why a question's kind and choices cannot change, in words for the host; None when they can.
    A question that families answered keeps them: an answer would no longer fit."""
    return f"{_families(answered)} answered this question. Remove it to change its kind." if answered else None


def _words(words: str) -> str:
    text = typed.text(words)
    if not text:
        raise Refused("Please type the question.")
    if len(text) > MAX_WORDS:
        raise Refused(f"A question can have at most {MAX_WORDS} characters.")
    return text


def _choices(kind: str, sent: list[str]) -> str:
    """The choices of a question of this kind, as the row holds them. Only a multiple-choice question has any."""
    if kind != Question.CHOICE:
        return ""
    # A choice is one line.
    lines = [line for line in (" ".join(typed.text(choice).split()) for choice in sent) if line]
    if not MIN_CHOICES <= len(lines) <= MAX_CHOICES:
        raise Refused(f"A multiple-choice question needs {MIN_CHOICES} to {MAX_CHOICES} choices, one on a line.")
    if any(len(line) > MAX_CHOICE for line in lines):
        raise Refused(f"A choice can have at most {MAX_CHOICE} characters.")
    if len({line.casefold() for line in lines}) != len(lines):
        raise Refused("Two choices are the same.")
    return "\n".join(lines)


def _kind(kind: str) -> str:
    if kind not in (Question.YES_NO, Question.TEXT, Question.CHOICE):
        raise Refused("That is not a kind of question.")
    return kind


def change(
    event: Event, what: str, *, key: str = "", words: str = "", on: bool = False, need: str = "", kind: str = "", choices: tuple[str, ...] | list[str] = (), by: int = 0
) -> None:
    """One change to the questions, as one step: add, words, need, ask, require, kind, move, or remove.

    `need` sets both switches by one word, as the panel shows them: "required", "optional", or "not asked".

    It takes the event's lock, as a reply does: a reply is checked against the questions as they are before the
    change, or as they are after it, never against half of it."""
    with transaction.atomic():
        Event.objects.select_for_update().get(pk=event.pk)
        rows = list(event.questions.all())
        mine = [question for question in _in_order(rows) if not question.built_in]
        if what == "add":
            if len(mine) >= MAX_OWN:
                raise Refused(f"There can be at most {MAX_OWN} questions of your own.")
            # A key that is never made from the words, and never comes again: an answer on an older page must
            # not land on another question.
            Question.objects.create(
                event=event,
                key=f"q-{secrets.token_hex(4)}",
                words=_words(words),
                kind=_kind(kind),
                choices=_choices(kind, list(choices)),
                place=max((question.place for question in rows), default=0) + 1,
            )
            return
        question = next((row for row in rows if row.key == key), None)
        if question is None:
            raise Refused("That question is no longer in the list.")
        if what == "words":
            question.words = _words(words)
            question.save(update_fields=["words"])
        elif what == "ask":
            question.asked = on
            question.save(update_fields=["asked"])
        elif what == "require":
            question.required = on
            question.save(update_fields=["required"])
        elif what == "need":
            if need not in ("required", "optional", "not asked"):
                raise Refused("The change was not understood. Please reload the page, then try again.")
            question.asked = need != "not asked"
            if question.asked:
                # A question that is not asked keeps whether it must be answered, for when it is asked again.
                question.required = need == "required"
            question.save(update_fields=["asked", "required"])
        elif what == "move":
            if question.key == FIRST:
                raise Refused(STAYS_FIRST)
            # One place up or down among every question but the first. The ends stay.
            movable = [row for row in _in_order(rows) if row.key != FIRST]
            at = movable.index(question)
            to = at + by
            if 0 <= to < len(movable):
                movable[at], movable[to] = movable[to], movable[at]
                for place, row in enumerate(movable, start=1):
                    if row.place != place:
                        row.place = place
                        row.save(update_fields=["place"])
        elif question.built_in:
            # Its answer is what its key says, and the form needs it to be there to be switched on again.
            raise Refused("A built-in question can be reworded, moved, and switched off. Its kind cannot change, and it cannot be removed.")
        elif what == "kind":
            why = locked(question.answers.count())
            if why:
                raise Refused(why)
            question.kind, question.choices = _kind(kind), _choices(kind, list(choices))
            question.save(update_fields=["kind", "choices"])
        elif what == "remove":
            answered = question.answers.count()
            # `on`: the host was told how many families answered it, and means it.
            if answered and not on:
                raise Refused(f"{_families(answered)} answered this question. Press Remove again to remove it with their answers.")
            question.delete()
        else:
            raise Refused("The change was not understood. Please reload the page, then try again.")


def for_host(event: Event) -> list[dict]:
    """Every question, asked or not, in order, for the Questions panel."""
    rows = []
    for question in _in_order(event.questions.annotate(answered=Count("answers"))):
        note = None
        if question.built_in and (not question.asked or not question.required):
            note = NOTES.get(question.key)
        if question.key == "dishes" and not question.asked:
            note = DISHES_NOT_ASKED
        note = held(event, question.key) or note
        rows.append(
            {
                "key": question.key,
                "words": question.words,
                "kind": question.kind or "built_in",
                "choices": choices_of(question),
                "asked": question.asked,
                "required": question.required,
                "answered": question.answered,
                "locked": None if question.built_in else locked(question.answered),
                "note": note,
            }
        )
    return rows
