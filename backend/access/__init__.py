"""Who a request is from.

This package is the one place that reads the cookie and the code on a link. Every other part asks it and never
looks for itself; `tests/test_shape.py` fails if one does. `who()` is the admin or nobody. A guest, and the host of
one invitation, are admitted to one event by invitation, from a proof this package parses. Accounts, another kind of link, or no check at
all would be a change to this package alone.
"""

import enum
import hashlib
import hmac
from dataclasses import dataclass
from urllib.parse import quote, unquote

from django.conf import settings
from django.core import signing
from django.utils.crypto import salted_hmac


class Who(enum.Enum):
    NOBODY = "nobody"
    GUEST = "guest"
    # The admin: the site's own host link. Its value is "host" because every host cookie's mark holds it.
    ADMIN = "host"


# The names are not those of the app before this one ("invite", "host"): its cookies stay beside these.
COOKIE = "guest"
SALT = "access.guest"
HOST_COOKIE = "hosting"
HOST_SALT = "access.host"
# The host of one invitation. A cookie of its own: a browser that holds the admin's too acts as the admin.
HOST_OF_ONE_COOKIE = "hosting-one"
HOST_OF_ONE_SALT = "access.host-one"
# A guest who opened the link stays a guest in that browser for about half a year.
MAX_AGE = 60 * 60 * 24 * 200


def _mark(who_it_is: Who, code: str) -> str:
    """What a cookie says: who the browser is, and by which code it got in. A new code ends every cookie of the
    old one: a link that leaked is closed by a change of its code alone. The code is not in the cookie, and
    the mark is made with the site's own key, so a cookie cannot be used to try codes against."""
    return f"{who_it_is.value}:{salted_hmac('access.mark', code).hexdigest()[:24]}"


def _marked(request, cookie: str, salt: str, who_it_is: Who, code: str) -> bool:
    """Does this browser hold the cookie of the link with this code? A site with no code set has no such cookie."""
    if not code:
        return False
    try:
        said = request.get_signed_cookie(cookie, salt=salt, max_age=MAX_AGE)
    except (KeyError, signing.BadSignature):
        return False
    return hmac.compare_digest(said.encode(), _mark(who_it_is, code).encode())


def who(request) -> Who:
    """The admin, or nobody. A guest, or the host of one invitation, is admission to one event, from invitation, not from here."""
    if _marked(request, HOST_COOKIE, HOST_SALT, Who.ADMIN, settings.HOST_CODE):
        return Who.ADMIN
    return Who.NOBODY


# A primary key is a bigint. A longer run of digits is not one, and must not reach the database.
_PK_MAX = 2**63 - 1


def _is_mark(value: str, who_it_is: Who) -> bool:
    """A mark as `_mark` makes one: the kind of browser, a colon, and 24 hex digits."""
    head, sep, tail = value.partition(":")
    return bool(sep) and head == who_it_is.value and len(tail) == 24 and all(c in "0123456789abcdef" for c in tail)


def _is_guest_mark(value: str) -> bool:
    """The mark this app has always put in the guest cookie: `guest:` and 24 hex digits."""
    return _is_mark(value, Who.GUEST)


@dataclass(frozen=True)
class GuestProof:
    """A guest cookie whose signature and age already checked out. Not an admission.

    `pk` is None only for a cookie minted before event ids: the value is the mark alone. The mark stays in
    this object. invitation is the caller.
    """

    pk: int | None
    mark: str

    def fits(self, pk: int, guest_code: str | None) -> bool:
        """True when this proof was made from this code, and its pk is this pk or absent.

        An empty code is false. A proof that names a different pk is false. This does not look at any other row.
        """
        if self.pk is not None and self.pk != pk:
            return False
        if not guest_code:
            return False
        return _same(self.mark, _mark(Who.GUEST, guest_code))


def guest_proof(request) -> GuestProof | None:
    """The signed guest cookie, or None when it is missing, expired, or not one of the two shapes.

    A new value is `{pk}:{mark}`. An old value is the mark alone. The mark itself contains a colon, so a new
    value is split on the first colon only.
    """
    try:
        said = request.get_signed_cookie(COOKIE, salt=SALT, max_age=MAX_AGE)
    except (KeyError, signing.BadSignature):
        return None
    if _is_guest_mark(said):
        return GuestProof(pk=None, mark=said)
    pk_text, sep, mark = said.partition(":")
    if not sep or not pk_text.isdigit() or not _is_guest_mark(mark):
        return None
    pk = int(pk_text)
    if pk > _PK_MAX:
        return None
    return GuestProof(pk=pk, mark=mark)


@dataclass(frozen=True)
class HostProof:
    """A cookie of one invitation's host link whose signature and age already checked out. Not an admission: the
    caller loads the row `pk` names and asks `fits` with that row's host code."""

    pk: int
    mark: str

    def fits(self, pk: int, host_code: str | None) -> bool:
        """True when this proof names this pk and was made from this code. An empty code is false."""
        return self.pk == pk and bool(host_code) and _same(self.mark, _mark(Who.ADMIN, host_code))


def host_proof(request) -> HostProof | None:
    """The signed cookie of one invitation's host link, `{pk}:{mark}`, or None when it is missing, expired, or not that shape."""
    try:
        said = request.get_signed_cookie(HOST_OF_ONE_COOKIE, salt=HOST_OF_ONE_SALT, max_age=MAX_AGE)
    except (KeyError, signing.BadSignature):
        return None
    pk_text, sep, mark = said.partition(":")
    if not sep or not _is_mark(mark, Who.ADMIN):
        return None
    pk = _a_pk(pk_text)
    return None if pk is None else HostProof(pk=pk, mark=mark)


def remember_host_of_one(response, pk: int, host_code: str) -> None:
    """Mark this browser as the host of this invitation alone: its id and the mark of its host code."""
    _write(response, HOST_OF_ONE_COOKIE, f"{pk}:{_mark(Who.ADMIN, host_code)}")


def bootstrap_code() -> str:
    """The site setting, used only to find the row a mark-only cookie belongs to.

    Not a code that opens a link. `by_guest_code` does not call this. Empty when the setting is empty.
    """
    return settings.INVITE_CODE


def _code(request, name: str) -> str | None:
    """The code on the end of the link this request came by, or None when it came by no such link.

    A link with more than one code is a link with a wrong code: which one counts must not depend on their order.
    """
    codes = request.GET.getlist(name)
    if not codes:
        return None
    return codes[0] if len(codes) == 1 else ""


def _same(code: str | None, expected: str) -> bool:
    """A site with no code set opens for nobody."""
    return bool(expected) and bool(code) and hmac.compare_digest(code.encode(), expected.encode())


def link_code(request) -> str | None:
    """The guest link's code on this request, or None."""
    return _code(request, "k")


def host_code(request) -> str | None:
    """The host link's code on this request, or None."""
    return _code(request, "host")


def confirm_code(request) -> str | None:
    """The code on the end of the link in a confirm email (`host_email`), or None. The page's own buttons send it back
    in the form."""
    codes = request.POST.getlist("code") if request.method == "POST" else request.GET.getlist("code")
    if not codes:
        return None
    return codes[0] if len(codes) == 1 else ""


def opens_host(code: str | None) -> bool:
    """Is this the admin link's code? A site with no host code has no admin."""
    return _same(code, settings.HOST_CODE)


def remember_host(response) -> None:
    """Mark this browser as the admin's."""
    _write(response, HOST_COOKIE, _mark(Who.ADMIN, settings.HOST_CODE))


EVENT_COOKIE = "hosting-event"
EVENT_SALT = "access.host-event"
TAB_HEADER = "X-Hosting-Event"


def selected_event_pk(request) -> int | None:
    """The invitation the admin chose from the list. The host of one invitation has no list."""
    if who(request) is not Who.ADMIN:
        return None
    try:
        said = request.get_signed_cookie(EVENT_COOKIE, salt=EVENT_SALT, max_age=MAX_AGE)
    except (KeyError, signing.BadSignature):
        return None
    return _a_pk(said)


def _a_pk(said: str) -> int | None:
    if not (said.isascii() and said.isdigit()):
        return None
    pk = int(said)
    return pk if 1 <= pk <= _PK_MAX else None


def tab_event_pk(request) -> int | None:
    """The invitation this tab of the page was loaded for, or None. A host's selection and a guest's cookie are each one
    for the whole browser, so another tab can move them; this header is what lets a change be refused when one has moved."""
    return _a_pk(request.headers.get(TAB_HEADER, ""))


def remember_event(response, pk: int) -> None:
    _write(response, EVENT_COOKIE, str(pk), max_age=None)


def forget_event(response) -> None:
    response.delete_cookie(EVENT_COOKIE, path="/", samesite="Lax")


def forget_host_of_one(response) -> None:
    """Put host mode of one invitation away in this browser. Its entry on Your invitations is the caller's."""
    response.delete_cookie(HOST_OF_ONE_COOKIE, path="/", samesite="Lax")


def forget_host(response) -> None:
    """Leave host mode in this browser. The host cookie of the app before goes too: it would make a host of the
    browser again at the next visit."""
    response.delete_cookie(HOST_COOKIE, path="/", samesite="Lax")
    response.delete_cookie(HOST_OF_ONE_COOKIE, path="/", samesite="Lax")
    response.delete_cookie(OLD_HOST, path="/", samesite="Lax")
    forget_event(response)


def _site(request) -> str:
    return f"{request.scheme}://{request.get_host()}"


def links(request, guest_code: str | None, host_code: str | None = None) -> dict[str, str]:
    """An event's two links, for a host alone: the address the request came to, with each of its codes. A link is
    empty while the event has no such code."""
    site = _site(request)
    return {"guest": f"{site}/?k={guest_code}" if guest_code else "", "host": f"{site}/?host={host_code}" if host_code else ""}


def admin_link(request) -> str:
    """The site's own host link, for the admin alone."""
    return f"{_site(request)}/?host={settings.HOST_CODE}"


def remember_guest(response, pk: int, guest_code: str | None) -> None:
    """Mark this browser as a guest of this event, so that the code need not stay in the address bar.

    The cookie is the event's id and the mark of its code. An empty code sets nothing.
    """
    if not guest_code:
        return
    _write(response, COOKIE, f"{pk}:{_mark(Who.GUEST, guest_code)}")


def forget_guest(response) -> None:
    """This browser is no guest of the invitation its guest cookie named. The guest cookie of the app before goes too:
    it would name that invitation again at the next visit. Its replies stay, and so does its tie to them."""
    response.delete_cookie(COOKIE, path="/", samesite="Lax")
    response.delete_cookie(OLD_GUEST, path="/", samesite="Lax")


# The invitations this browser opened, each by its link: Your invitations. An entry is a guest proof (a guest link) or
# a host proof (one invitation's own host link), so it admits nothing by itself: a caller keeps one only while it fits
# its row's code of that kind as it is now. The guest cookie and the host cookie stay the ones that are open now.
OPENED_COOKIE = "invited"
OPENED_SALT = "access.invited"
MOST_OPENED = 20
# Not a comma: a browser's cookie may not hold one bare, and a quoted value is read differently by different browsers.
_BETWEEN = "|"

type Entry = GuestProof | HostProof


def opened(request) -> list[Entry]:
    """The invitations this browser opened, newest first, at most MOST_OPENED, with at most one entry of each kind for
    each. None when the cookie is missing, expired, or holds one entry that is not `{pk}:{mark}`: only this app signs
    it, so such a cookie is not trusted at all."""
    try:
        said = request.get_signed_cookie(OPENED_COOKIE, salt=OPENED_SALT, max_age=MAX_AGE)
    except (KeyError, signing.BadSignature):
        return []
    entries: list[Entry] = []
    for text in said.split(_BETWEEN) if said else []:
        pk_text, sep, mark = text.partition(":")
        pk = _a_pk(pk_text)
        if not sep or pk is None:
            return []
        if _is_guest_mark(mark):
            entry: Entry = GuestProof(pk=pk, mark=mark)
        elif _is_mark(mark, Who.ADMIN):
            entry = HostProof(pk=pk, mark=mark)
        else:
            return []
        if not any(_same_kind(held, entry) for held in entries):
            entries.append(entry)
    return entries[:MOST_OPENED]


def guest_entry(pk: int, guest_code: str) -> GuestProof:
    """The entry of this invitation's guest link."""
    return GuestProof(pk=pk, mark=_mark(Who.GUEST, guest_code))


def host_entry(pk: int, host_code: str) -> HostProof:
    """The entry of this invitation's own host link: the proof its host cookie holds, put away."""
    return HostProof(pk=pk, mark=_mark(Who.ADMIN, host_code))


def _same_kind(held: Entry, entry: Entry) -> bool:
    return type(held) is type(entry) and held.pk == entry.pk


def on_top(entries: list[Entry], entry: Entry) -> list[Entry]:
    """These entries with this one first, in place of the one of its kind for its invitation."""
    return [entry, *(held for held in entries if not _same_kind(held, entry))]


def on_the_list(entries: list[Entry], entry: Entry) -> list[Entry]:
    """These entries with this one among them: where it is when it is there, else first."""
    return entries if entry in entries else on_top(entries, entry)


def keep_opened(response, entries: list[Entry]) -> None:
    """Write this browser's Your invitations as these entries, in this order. None of them leaves the cookie empty.
    The one function that writes the cookie: a response makes its list once, and writes it once."""
    if not entries:
        response.delete_cookie(OPENED_COOKIE, path="/", samesite="Lax")
        return
    value = _BETWEEN.join(f"{entry.pk}:{entry.mark}" for entry in entries[:MOST_OPENED])
    _write(response, OPENED_COOKIE, value)


HOUSEHOLD_COOKIE = "household"
HOUSEHOLD_SALT = "access.household"

# Every cookie this site writes, with the salt of its signature. `_write` writes no other, and
# tests/test_cookie_flags.py checks each one: `from_own_page` is safe only while no cookie goes with another site's request.
WRITTEN = {COOKIE: SALT, HOST_COOKIE: HOST_SALT, HOST_OF_ONE_COOKIE: HOST_OF_ONE_SALT, EVENT_COOKIE: EVENT_SALT, OPENED_COOKIE: OPENED_SALT, HOUSEHOLD_COOKIE: HOUSEHOLD_SALT}


def _write(response, kind: str, value: str, *, of: int | None = None, max_age: int | None = MAX_AGE) -> None:
    """The one place that writes a cookie: one of WRITTEN, named for one invitation when `of` is its id. None for
    `max_age` keeps it until the browser closes."""
    name = kind if of is None else f"{kind}-{of}"
    response.set_signed_cookie(name, value, salt=WRITTEN[kind], max_age=max_age, httponly=True, samesite="Lax", secure=settings.COOKIE_SECURE, path="/")


def _household_cookie(request, name: str) -> str:
    try:
        return request.get_signed_cookie(name, salt=HOUSEHOLD_SALT, max_age=MAX_AGE)
    except (KeyError, signing.BadSignature):
        return ""


@dataclass(frozen=True)
class HouseholdProof:
    """A reply cookie whose signature and age already checked out. Not ownership: the caller loads the reply and asks
    `fits` with that row.

    `row` is the reply's primary key, which never comes back after a delete, so a deleted reply's cookie fits no reply
    that later gets its key. It is None for a cookie from before rows were named: that one fits any row with its key,
    as it did then, until a page visit gives it the row (`remember_household`) or forgets it (`forget_reply_cookie`)."""

    key: str
    row: int | None

    def fits(self, row: int, key: str) -> bool:
        return self.key == key and (self.row is None or self.row == row)


def household(request, event_pk: int) -> HouseholdProof | None:
    """The reply this browser sent to this invitation, as its cookie names it, or None. Only the browser that sent a
    reply may change it: a typed name is not proof of who is asking.

    Each invitation has a cookie of its own: a reply to one cannot take the place of a reply to another, two tabs
    cannot overwrite each other's, and the browser's limit on one cookie's size is not shared. The cookie is
    `{row}:{key}`; one from before is the key alone. A browser that replied before that has one `household` cookie,
    `{pk}:{key}`, and that reply stays its own. A quoted key holds no colon."""
    held = _household_cookie(request, f"{HOUSEHOLD_COOKIE}-{event_pk}")
    if held:
        row_text, sep, key = held.partition(":")
        if not sep:
            return HouseholdProof(key=unquote(held), row=None)
        row = _a_pk(row_text)
        return HouseholdProof(key=unquote(key), row=row) if row is not None and key else None
    number, _, key = _household_cookie(request, HOUSEHOLD_COOKIE).partition(":")
    return HouseholdProof(key=key, row=None) if number == str(event_pk) and key else None


def remember_household(response, event_pk: int, row: int, household_key: str) -> None:
    """Tie this browser to the reply it sent to this invitation: its row and its key. A key keeps the letters of any
    language, and a cookie carries only plain ones: quoted, the longest key is under 800 bytes."""
    _write(response, HOUSEHOLD_COOKIE, f"{row}:{quote(household_key, safe='')}", of=event_pk)


def unsettled_households(request, event_pk: int, *, migrated: bool) -> list[tuple[HouseholdProof, str]]:
    """This browser's reply cookies from before replies were named by row that this invitation reads, each with the
    cookie's name, in the order it reads them: `household-{pk}` with the key alone, the one `household` cookie when it
    names this invitation, and on the invitation of a site that moved from the app before (`migrated`) that app's
    `family` cookie. Each is read only once those before it are gone. None once `household-{pk}` names a row."""
    name = f"{HOUSEHOLD_COOKIE}-{event_pk}"
    held = _household_cookie(request, name)
    if ":" in held:
        return []
    old = [(HouseholdProof(key=unquote(held), row=None), name)] if held else []
    number, _, key = _household_cookie(request, HOUSEHOLD_COOKIE).partition(":")
    if number == str(event_pk) and key:
        old.append((HouseholdProof(key=key, row=None), HOUSEHOLD_COOKIE))
    was = was_household(request) if migrated else None
    if was:
        old.append((was, OLD_HOUSEHOLD))
    return old


def forget_reply_cookie(response, name: str) -> None:
    """Forget a reply cookie from before replies were named by row (`unsettled_households`) once it fits no reply: it
    names a key alone, and must not own the next reply that gets that key."""
    response.delete_cookie(name, path="/", samesite="Lax")


# ---- The app before this one ----
# It gave a browser three cookies, signed with its own key (`sign` in invite/app.py): "invite" for the link,
# "host" for the host link, "family" for the reply the browser sent. A site that moved from that app has its key
# in OLD_COOKIE_KEY: such a browser is still known here, and gets this app's cookies at its next visit. The old
# cookies are left in place: if the site goes back to that app, the browser is still known there. A "family" cookie
# whose reply is gone here is the one that goes (`forget_reply_cookie`).
# A site without the key knows no old cookie.
OLD_GUEST = "invite"
OLD_HOST = "host"
OLD_HOUSEHOLD = "family"


def _old_sign(message: str) -> str | None:
    key = settings.OLD_COOKIE_KEY
    return hmac.new(key.encode(), message.encode(), hashlib.sha256).hexdigest() if key else None


def _same_as_old(held: str, message: str) -> bool:
    signed = _old_sign(message)
    return signed is not None and hmac.compare_digest(held.encode(), signed.encode())


def _was(request, cookie: str, what: str, code: str) -> bool:
    """Does this browser hold the app before's cookie of the link with this code?"""
    return bool(code) and _same_as_old(request.COOKIES.get(cookie, ""), f"{what}:{code}")


def was(request) -> Who:
    """Who this browser was to the app before this one."""
    if _was(request, OLD_HOST, "host", settings.HOST_CODE):
        return Who.ADMIN
    return Who.GUEST if _was(request, OLD_GUEST, "link", settings.INVITE_CODE) else Who.NOBODY


def was_household(request) -> HouseholdProof | None:
    """The household this browser replied as in the app before this one, by its folded name. None when it sent
    no reply there. That app signed the name together with the guest link's code."""
    hexed, _, signature = request.COOKIES.get(OLD_HOUSEHOLD, "").partition(".")
    try:
        key = bytes.fromhex(hexed).decode()
    except ValueError:
        return None
    return HouseholdProof(key=key, row=None) if key and settings.INVITE_CODE and _same_as_old(signature, f"family:{settings.INVITE_CODE}:{key}") else None


def remember_as_before(request, response, *, guest: tuple[int, str | None] | None) -> None:
    """Give a browser this app's host cookie when the app before knew it as the host.

    `guest` is the event a guest shell is showing, as (its id, its code). A guest cookie that is only the mark,
    or a guest cookie of the app before, is rewritten to name that event when it fits that code. A cookie that
    already names the event is left as it is. A cookie for another code is left as it is. A host shell passes
    None and writes no guest cookie.
    """
    if not _marked(request, HOST_COOKIE, HOST_SALT, Who.ADMIN, settings.HOST_CODE) and _was(request, OLD_HOST, "host", settings.HOST_CODE):
        remember_host(response)
    if guest is None:
        return
    pk, code = guest
    if not code:
        return
    proof = guest_proof(request)
    if proof is not None:
        if proof.pk is None and proof.fits(pk, code):
            remember_guest(response, pk, code)
        return
    if _was(request, OLD_GUEST, "link", code):
        remember_guest(response, pk, code)


def from_own_page(request) -> bool:
    """Was the request sent by this site's own page, and not by another site's page in a guest's browser?

    A browser names the page's origin on every request that another site makes it send, so that one is refused.
    A request that names none is from no page at all: a program that holds the cookie itself."""
    origin = request.headers.get("Origin")
    return origin is None or origin == f"{request.scheme}://{request.get_host()}"
