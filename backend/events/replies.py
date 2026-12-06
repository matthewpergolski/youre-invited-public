"""A household's reply: what it must hold, and how it is saved. Each rule of a reply is here, and only here."""

from django.db import transaction

import access

from . import menu, names, questions, table, typed, words
from .models import Answer, Event, Reply

# The longest text a guest may send in each box.
MAX_HOUSEHOLD = 60
MAX_NAMES = 200
MAX_OTHER = 100
MAX_NOTE = 500
MAX_PEOPLE = 99

NOT_COMING_HAS_NO_ANSWERS = "A family that is not coming has no answers."
QUESTIONS_CHANGED = "The questions have just changed. Please look at your answers, then send again."
# A reply with no last name. Its key starts with a sign that no typed name folds to (`names.key` gives letters and
# digits only): a household that types a name can never be taken for it, and the invited list can never match it.
GUEST = "Guest"
NO_NAME = "~"
MENU_CHANGED = "The list of dishes has just changed. Please pick again."


class Refused(Exception):
    """A reply or an answer is not taken. The words are for the guest. `status` 409: something changed under
    the guest (a dish went, a household replied), and the page gets the table as it is now. `field`: the question
    the words are about, by its key, so that the form can go back to it; none when they are about no one question.
    `taken`: the last name has a reply already (`_taken`), and the page asks whether this is that household."""

    def __init__(self, words: str, status: int = 400, field: str = "", taken: dict | None = None):
        super().__init__(words)
        self.words = words
        self.status = status
        self.field = field
        self.taken = taken


def own(event: Event, mine: access.HouseholdProof | None) -> Reply | None:
    """The reply this browser's cookie names, while the cookie fits it."""
    reply = Reply.objects.filter(event=event, household_key=mine.key).first() if mine else None
    return reply if reply and mine.fits(reply.pk, reply.household_key) else None


def _text(value: str | None, limit: int, missing: str | None, what: str, field: str) -> str:
    value = typed.text(value)
    if not value and missing:
        raise Refused(missing, field=field)
    if len(value) > limit:
        raise Refused(f"{what} can have at most {limit} characters.", field=field)
    return value


def _guest(event: Event) -> Reply:
    """A new reply with no last name: "Guest", and from the second on "Guest 2", "Guest 3". Run under the event's
    lock, so two that arrive in the same instant get two numbers."""
    taken = [int(key[len(NO_NAME) :]) for key in event.replies.filter(household_key__startswith=NO_NAME).values_list("household_key", flat=True)]
    number = max(taken, default=0) + 1
    return Reply(event=event, household=GUEST if number == 1 else f"{GUEST} {number}", household_key=f"{NO_NAME}{number}")


def _taken(event: Event, earlier: Reply, as_host: bool) -> dict:
    """What the page needs to ask "Is that you?" about the household that has this last name: its name, the names
    that the table shows every guest for it (none when it is not at the table), and the host's name. The host also
    gets the reply's key, to view it. Two households of one last name are then told apart by their first names
    (the host, 2026-10-23)."""
    seat = next((seat for seat in table.of(event) if not seat["host"] and seat["household"] == earlier.household), None)
    return {"household": earlier.household, "names": seat and seat["names"], "host": event.host_name, "key": earlier.household_key if as_host else None}


def _whose(event: Event, sent, ask: dict, mine: access.HouseholdProof | None, as_host: bool, key: str | None = None) -> Reply:
    """The reply that this one is: the one its household has, or a new one that is not saved yet.

    Refused: another browser's reply. With no last name (the question is not asked, or it may be left empty and
    was), the reply is this browser's own, or a new "Guest". `key`: the host changes a reply from the list, and
    names it by its key, because two replies can show one name ("Guest" with no name, and a family named Guest).
    Run under the event's lock."""
    name = typed.text(sent.household)
    asked, required = ask["household"]
    if as_host and key:
        reply = Reply.objects.filter(event=event, household_key=key).first()
        if reply is None:
            raise Refused("That reply is no longer there.", 409)
        if asked and name and name != reply.household:
            # Another spelling of the same name is taken. Another name would be another household.
            if reply.household_key.startswith(NO_NAME) or names.key(name) != reply.household_key:
                raise Refused("A reply keeps its family. To give it another name, delete it, then reply for the family again.", field="household")
            reply.household = name
        return reply
    if not asked:
        # A value for a question that is not asked is ignored.
        name = ""
    its_own = None if as_host else own(event, mine)
    if not name:
        if asked and required:
            raise Refused("Please type your last name.", field="household")
        return its_own or _guest(event)
    key = names.key(name)
    if len(name) > MAX_HOUSEHOLD:
        raise Refused(f"A last name can have at most {MAX_HOUSEHOLD} characters.", field="household")
    if not key:
        raise Refused("Please type your last name.", field="household")
    # Some letters fold to several (one "ﬃ" is "ffi"), so a name of 60 can have a longer key than the table holds.
    if len(key) > MAX_HOUSEHOLD:
        raise Refused(f"A last name can have at most {MAX_HOUSEHOLD} characters.", field="household")
    earlier = Reply.objects.filter(event=event, household_key=key).first()
    # The host changes a reply by its key alone: by its name, the host's reply would replace one that the household
    # sent while the host's form was open.
    if earlier and as_host:
        raise Refused(f"{words.called(event, earlier.household, start=True)} has a reply already.", 409, "household", _taken(event, earlier, as_host))
    if earlier and earlier != its_own:
        raise Refused(f"{words.called(event, earlier.household, start=True)} has already replied. To change that reply, use the phone or computer that sent it, or ask {event.host_name}.", 409, "household", _taken(event, earlier, as_host))
    # A household that replied with no name, and gives one now: its reply takes the name.
    reply = earlier or (its_own if its_own and its_own.household_key.startswith(NO_NAME) else None) or Reply(event=event)
    reply.household, reply.household_key = name, key
    return reply


def cleaned(sent, ask: dict, reply: Reply) -> dict:
    """What a reply holds but its name, from what the page sent and the settings of the built-in questions.

    - A question that is not asked: what was sent for it is ignored. The reply keeps what it had; a new one has nothing.
    - A question that may be left empty, and was: nothing for it. For "Can you make it?", a reply then means yes.
    - A No holds nothing more, whatever came with it.
    `dishes` is None when the reply's dishes stay as they are."""
    had = reply.pk is not None
    asked, required = ask["coming"]
    if asked and sent.coming is None and required:
        raise Refused("Please choose Yes or No.", field="coming")
    coming = True if not asked or sent.coming is None else sent.coming
    if not coming:
        if sent.answers:
            raise Refused(NOT_COMING_HAS_NO_ANSWERS)
        return {"coming": False, "headcount": 0, "names": "", "dishes": [], "other_detail": "", "food_note": ""}
    kept = had and reply.coming

    asked, required = ask["headcount"]
    if not asked:
        headcount = reply.headcount if kept else 0
    elif sent.headcount is None:
        if required:
            raise Refused("Please type how many are coming, as a number.", field="headcount")
        headcount = 0
    elif sent.headcount < 1:
        raise Refused("Please type how many are coming, as a number.", field="headcount")
    elif sent.headcount > MAX_PEOPLE:
        raise Refused(f"Please type a number of people from 1 to {MAX_PEOPLE}.", field="headcount")
    else:
        headcount = sent.headcount

    asked, required = ask["names"]
    who = _text(sent.names, MAX_NAMES, "Please type who is coming." if required else None, "The names", "names") if asked else (reply.names if kept else "")

    asked, required = ask["dishes"]
    if not asked:
        dishes, other_detail = (None, "") if kept else ([], "")
    else:
        if not sent.dishes and required:
            raise Refused("Please pick what your family is bringing.", field="dishes")
        dishes = list(dict.fromkeys(sent.dishes or []))
        # What "Other" is, kept only with "Other".
        other_detail = _text(sent.other_detail, MAX_OTHER, None, "What you are bringing", "dishes") if menu.OTHER in dishes else ""

    asked, required = ask["food_note"]
    note = _text(sent.food_note, MAX_NOTE, "Please type the note for the cook." if required else None, "The note for the cook", "food_note") if asked else (reply.food_note if kept else "")
    return {"coming": True, "headcount": headcount, "names": who, "dishes": dishes, "other_detail": other_detail, "food_note": note}


def _same_questions(event: Event, seen: str) -> None:
    """Refuse what a page sends when the questions changed after it was opened."""
    if seen != questions.stamp(event):
        raise Refused(QUESTIONS_CHANGED, 409)


def save(event: Event, sent, mine: access.HouseholdProof | None, *, as_host: bool = False, key: str | None = None) -> Reply:
    """Check a reply and save it, as one step. `mine` is this browser's reply cookie, if it has one.
    `as_host`: the host replies for a household; `key` names the reply the host changes. With no key, the host's
    reply is a new one.

    One reply at a time for an event (a lock on the event's row), so a dish goes to the first household that picks
    it, also when many reply in the same instant. Refused: another browser's reply, a dish that is taken or gone,
    and a reply from a page that has older questions.
    Everything the decision reads from the database (the questions, the menu, the other replies) is read under the lock.
    """
    with transaction.atomic():
        Event.objects.select_for_update().get(pk=event.pk)
        _same_questions(event, sent.stamp)
        ask = questions.built_in(event)
        reply = _whose(event, sent, ask, mine, as_host, key)
        came_back = reply.pk is not None and not reply.coming
        asked = questions.own(event)
        # What the reply held before this save, for whoever tells the host of a change. None for a new reply.
        was = for_guest(Reply.objects.get(pk=reply.pk), asked) if reply.pk else None
        fields = cleaned(sent, ask, reply)
        if fields["coming"] and event.gathering == Event.ONE:
            # The event is for one person, and the form does not ask how many: the one who replies is coming.
            fields["headcount"] = 1
        answers = None
        if fields["coming"]:
            # Answers that are left out stay as they were. They are checked all the same: a question that must
            # be answered may have none.
            had = questions.given(reply, asked) if reply.pk else {}
            checked = _checked(had if sent.answers is None else sent.answers, asked)
            answers = None if sent.answers is None else checked
        dishes = None if fields["dishes"] is None else _picked(event, fields["dishes"], reply)
        reply.coming, reply.headcount = fields["coming"], fields["headcount"]
        reply.names, reply.food_note = fields["names"], fields["food_note"]
        if dishes is not None:
            reply.other, reply.other_detail = menu.OTHER in fields["dishes"], fields["other_detail"]
        reply.save()
        if dishes is not None:
            reply.dishes.set(dishes)
        if answers is not None:
            # A household that was not coming gets back the answers it gave before; what it sends now goes over them.
            _keep(reply, answers, [] if came_back else asked)
    reply.was = was
    return reply


def _checked(sent: dict, asked: list) -> dict[str, str]:
    try:
        return questions.check(sent, asked)
    except questions.Wrong as wrong:
        raise Refused(str(wrong), field=wrong.key) from wrong


def _picked(event: Event, keys: list[str], reply: Reply) -> list:
    """The dishes of a reply, as rows. Run under the event's lock: the menu and the other replies cannot change here."""
    visible = {dish.key: dish for dish in menu.on_the_menu(event)}
    picked = []
    for key in keys:
        if key == menu.OTHER:
            continue
        dish = visible.get(key)
        if dish is None:
            raise Refused(MENU_CHANGED, 409, "dishes")
        if not menu.offered(dish):
            raise Refused(f"{dish.label} is already taken by {words.called(event, event.host_household)}. Please pick something else.", 409, "dishes")
        if not dish.shared:
            holder = dish.replies.filter(coming=True).exclude(pk=reply.pk).first()
            if holder:
                raise Refused(f"{dish.label} is already taken by {words.called(event, holder.household)}. Please pick something else.", 409, "dishes")
        picked.append(dish)
    return picked


def _keep(reply: Reply, answers: dict[str, str], cleared: list) -> None:
    """Store the answers given. Each question in `cleared` that has no answer now loses the one it had.
    Run under the event's lock, with answers that were checked under it."""
    by_key = {question.key: question for question in reply.event.questions.all()}
    for key, value in answers.items():
        Answer.objects.update_or_create(reply=reply, question=by_key[key], defaults={"value": value})
    reply.answers.filter(question__in=[question for question in cleared if question.key not in answers]).delete()


def save_answers(event: Event, sent: dict, mine: access.HouseholdProof | None, seen: str) -> Reply:
    """Save a household's answers to the host's own questions, and nothing else of its reply.
    `seen`: the mark of the questions that the page has."""
    with transaction.atomic():
        Event.objects.select_for_update().get(pk=event.pk)
        _same_questions(event, seen)
        asked = questions.own(event)
        answers = _checked(sent, asked)
        reply = own(event, mine)
        if reply is None:
            raise Refused("Send your reply first. It is the phone or computer that sent it that adds answers to it.", 409)
        if not reply.coming:
            raise Refused(NOT_COMING_HAS_NO_ANSWERS)
        # The reply as it was, for whoever tells the host of a change (as `save` keeps it).
        was = for_guest(reply, asked)
        _keep(reply, answers, asked)
        # The reply's date moves, as it does when the rest of a reply changes: `updated_at` is when any of it last changed.
        reply.save(update_fields=["updated_at"])
    reply.was = was
    return reply


def delete(event: Event, household_key: str) -> bool:
    """Remove a household's reply. Its dishes are free again. False when it had none."""
    with transaction.atomic():
        Event.objects.select_for_update().get(pk=event.pk)
        removed, _ = Reply.objects.filter(event=event, household_key=household_key).delete()
    return bool(removed)


def for_guest(reply: Reply | None, asked: list | None = None) -> dict | None:
    """A household's own reply, as its page needs it. `asked`: the host's own questions, when the caller has them."""
    if reply is None:
        return None
    return {
        "household": reply.household,
        "coming": reply.coming,
        "headcount": reply.headcount,
        "names": reply.names or None,
        "dishes": [dish.key for dish in reply.dishes.all()] + ([menu.OTHER] if reply.other else []),
        "other_detail": reply.other_detail or None,
        "food_note": reply.food_note or None,
        "answers": questions.shown(reply, questions.own(reply.event) if asked is None else asked),
    }
