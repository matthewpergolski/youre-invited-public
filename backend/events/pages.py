"""The one page: the invitation for a guest, the locked page for anyone else."""

import sys
from pathlib import Path
from string import Template

from django.http import HttpResponse, HttpResponseNotFound, HttpResponseRedirect
from django.utils.html import escape

import access

from . import (
    calendar,
    host_email,
    invitation,
    invites,
    mail,
    picture,
    record,
    replies,
    shell,
    sun,
    townmap,
    towns,
    zones,
)
from .api import site_address
from .models import Event
from .theme_list import THEMES


def page(request):
    """The invitation, the ended page, or the locked page. The outcome decides. This does not check a code."""
    host = access.host_code(request)
    code = access.link_code(request)
    outcome = invitation.link_outcome(host, code) if host is not None or code is not None else invitation.showing(request)
    if isinstance(outcome, invitation.EnterHost):
        response = HttpResponseRedirect("/")
        access.remember_host(response)
        # The host link always opens on the list. Not in `remember_host`: a page that upgrades an old cookie calls that too.
        access.forget_event(response)
        return response
    if isinstance(outcome, invitation.EnterHostOfOne):
        # As a guest's link: an app that shows the link as a card gets this invitation's card.
        response = _entering(request, outcome.event)
        access.remember_host_of_one(response, outcome.event.pk, outcome.event.host_code)
        # Host mode of another invitation is put away: it stays on Your invitations.
        entries = invitation.put_away(invitation.host_of(request), access.opened(request))
        access.keep_opened(response, access.on_top(entries, access.host_entry(outcome.event.pk, outcome.event.host_code)))
        # A browser that is the admin's too stays the admin's, and opens on the invitation this link names.
        access.remember_event(response, outcome.event.pk)
        return response
    if isinstance(outcome, invitation.EnterGuest):
        response = _entering(request, outcome.event)
        _guest_link(request, response, outcome.event)
        return response
    if isinstance(outcome, invitation.HostList):
        response = HttpResponse(shell.html("Your invitations", _card(request)))
        access.remember_as_before(request, response, guest=None)
        return response
    if isinstance(outcome, invitation.Shell):
        # The address is frontend/src/picture.ts's `photoAt`, which the page goes on with after a change.
        mark, framing = picture.shown(outcome.event)
        photo = f"url(/api/photo?v={mark or 'built-in'})"
        link = _card(request, None if outcome.for_host else outcome.event)
        # The guest and the host of one invitation each see its opening once, by marks of their own. The admin's host
        # mode opens with its welcome alone.
        admin = isinstance(outcome.host, invitation.Admin)
        flight = None if admin else shell.flight_marks(outcome.event.pk, had_the_old_mark=outcome.migrated, host=outcome.for_host)
        time_of_day = sun.time_of_day(outcome.event.starts_at, outcome.event.town_lat, outcome.event.town_lon)
        response = HttpResponse(shell.html(_tab_title(outcome.event), link, outcome.event.theme, photo=photo, framing=picture.framed(framing), hosting=outcome.event.pk if outcome.for_host else None, flight=flight, time_of_day=time_of_day, gathering=outcome.event.gathering))
        # A host shell does not write a guest cookie.
        access.remember_as_before(request, response, guest=None if outcome.for_host else (outcome.event.pk, outcome.event.guest_code))
        # The invitation a guest, or the host of one invitation, has open is on Your invitations, also when it was opened
        # before that list was kept, or held it.
        entries = access.opened(request)
        if outcome.host is None:
            kept = access.on_the_list(entries, access.guest_entry(outcome.event.pk, outcome.event.guest_code))
        else:
            kept = invitation.put_away(outcome.host, entries)
        if kept != entries:
            access.keep_opened(response, kept)
        # Each reply cookie from before replies were named by row is settled at this visit, in the order the invitation
        # reads them: the first that names a reply today gets that reply's row, and each read before it is forgotten.
        # Those after it are not read while it holds the row. A cookie that names a row stays as it is.
        for proof, cookie in access.unsettled_households(request, outcome.event.pk, migrated=outcome.migrated):
            reply = replies.own(outcome.event, proof)
            if reply:
                access.remember_household(response, outcome.event.pk, reply.pk, reply.household_key)
                break
            access.forget_reply_cookie(response, cookie)
        return response
    if isinstance(outcome, invitation.Over):
        if code is not None:
            # Its guest link: the page says it has come and gone, and the cookies change as for an open one's.
            response = over(request, outcome.event, by_link=True)
            _guest_link(request, response, outcome.event)
            return response
        if _gives_way(request, outcome.event):
            return HttpResponseRedirect(YOUR_INVITATIONS)
        return over(request, outcome.event)
    if isinstance(outcome, invitation.Hidden):
        return closed(request, outcome.event)
    if host is not None or code is not None:
        return _notice(request, invitation.OPENS_NOTHING, 403)
    # A guest whose open invitation is gone, or who has none open, and who opened others by their links.
    if invitation.listed(request):
        return HttpResponseRedirect(YOUR_INVITATIONS)
    return locked(request)


def _guest_link(request, response, event) -> None:
    """What an invitation's guest link writes, whether the invitation is open or over: this browser is its guest, and
    it goes to the top of Your invitations. Host mode of another invitation is put away: it stays on Your invitations.
    The admin's stays on, and so does host mode of this invitation ("See it as a guest" is the way to its guest view).
    The invitation of the guest cookie this replaces stays on the list too: a cookie from before the list is on none."""
    access.remember_guest(response, event.pk, event.guest_code)
    held = invitation.guest_entry(request)
    entries = access.opened(request) if held is None else access.on_the_list(access.opened(request), held)
    host = invitation.host_of(request)
    if isinstance(host, invitation.HostOfOne) and host.event.pk != event.pk:
        entries = invitation.put_away(host, entries)
        access.forget_host_of_one(response)
    access.keep_opened(response, access.on_top(entries, access.guest_entry(event.pk, event.guest_code)))


YOUR_INVITATIONS = "/invitations"
# The address a tap on a tile that is over loads (frontend/src/components/YourInvitations.tsx).
FROM_THE_LIST = "list"


def _gives_way(request, event) -> bool:
    """After its last day, the open invitation gives way to the others this browser opened, so none needs its link. A
    tap on its own tile there (`?from=list`) shows its page instead, but only for a row on that list: the flag opens
    nothing the signed cookies do not already open."""
    listed = [row.event.pk for row in invitation.listed(request)]
    if request.GET.get("from") == FROM_THE_LIST and event.pk in listed:
        return False
    return any(pk != event.pk for pk in listed)


def your_invitations(request):
    """This browser's own list: the invitations it opened by their links, a guest's and a host's (frontend/src/main.tsx
    draws it). A browser that opened none, or none that still opens, gets the locked page. The admin goes to the bare
    address: the admin's own list holds every invitation."""
    if isinstance(invitation.host_of(request), invitation.Admin):
        return HttpResponseRedirect("/")
    if not invitation.listed(request):
        return locked(request)
    return HttpResponse(shell.html("Your invitations", _card(request)))


def calendar_file(request, pk: int):
    """The event as a calendar entry, for a guest, at the address its page was given (`calendar.address`). A tab whose
    browser has opened another invitation since gets no file: the address names its own, and the cookie the other."""
    event = invitation.event_for(request)
    if event is None:
        return locked(request)
    if event.pk != pk:
        # The words name nothing: the address can name any invitation. This page has no button, so it says what to open.
        sys.stderr.write(f"calendar: stale tab refused: {request.method} {request.path}\n")
        return _notice(request, invites.OLD_TAB_CALENDAR, 409)
    # The household this browser's cookie names, as `/api/invite` reads it: its entry says what it brings. A host's
    # browser is tied to no reply.
    mine = None if invitation.host_of(request) else replies.own(event, access.household(request, event.pk))
    return HttpResponse(calendar.file(event, mine), content_type="text/calendar; charset=utf-8")


PICTURES = Path(__file__).parent / "private"
# The flight's ground pictures of Decatur: one for each of these levels, in each of these sizes (tools/fetch_map.py
# made them; frontend/src/flight.ts asks for them). A name that is not one of these is no file's name. Another
# town's pictures are kept in the database (`townmap.py`), in the sizes s and m.
MAP_SIZES = ("s", "m", "l")
MAP_LEVELS = (0, 2, 4, 6, 8, 10, 12, 14)


def _picture(request, file: Path):
    """One of the site's own pictures, for a browser that came through a link. Anyone else gets the locked page.

    Not kept by the browser or by any cache, as the page itself is not (config/middleware.py): a browser that
    no longer has the link must not still have the picture. Today's app lets a browser keep them."""
    if invitation.event_for(request) is None:
        return locked(request)
    try:
        return HttpResponse(file.read_bytes(), content_type="image/jpeg")
    except OSError:
        # A site that was built without the picture: the page goes on without it (the flight has a path for that).
        return HttpResponseNotFound()


def photo(request):
    """The picture that is behind the card: the host's own when the event has one, else the built-in one."""
    event = invitation.event_for(request)
    own = picture.of(event) if event else None
    return HttpResponse(own, content_type="image/jpeg") if own else _picture(request, PICTURES / "house.jpg")


def earth(request):
    """The picture of Earth that the flight's globe is drawn from."""
    return _picture(request, PICTURES / "earth.jpg")


def map_picture(request, size: str, level: int):
    """One ground picture of the flight: the event's town, from one height. The pictures show the town, never the
    house. Until a town's pictures are fetched, none is found: the flight goes on without them."""
    event = invitation.event_for(request)
    if event is None:
        return locked(request)
    if size not in MAP_SIZES or level not in MAP_LEVELS:
        return HttpResponseNotFound()
    if event.town == towns.BUILT_IN:
        return _picture(request, PICTURES / "map" / size / f"{level}.jpg")
    kept = townmap.picture(event.town, size, level)
    return HttpResponseNotFound() if kept is None else HttpResponse(kept, content_type="image/jpeg")


def email_setup(request):
    """The help page for the site's mail settings. Only the admin gets it; anyone else gets the locked page."""
    host = invitation.host_of(request)
    if not isinstance(host, invitation.Admin) or invitation.hosts_event(request, host) is None:
        return locked(request)
    return HttpResponse((Path(__file__).parent / "private" / "email-setup.html").read_bytes())


def _is_admin(request) -> bool:
    return isinstance(invitation.host_of(request), invitation.Admin)


def practice(request):
    """The admin's practice invitation (frontend/src/components/PracticePage.tsx): the guest's whole path in any look,
    with made-up data that the page holds. Anyone else gets the locked page. It names no invitation, writes no cookie,
    and shows no picture behind the card: the house photo is a real invitation's."""
    if not _is_admin(request):
        return locked(request)
    return HttpResponse(shell.html("Practice invitation", _card(request), next(iter(THEMES)), photo="none"))


# The longest name the practice page may give its sample email: an invitation's own name is never longer.
PRACTICE_NAME_MOST = record.LONGEST["name"]


def practice_email(request):
    """The reply email of one look, as the test email shows it: its moving picture and its colours, from a sample reply
    to the practice invitation (`?look=`, `?name=`; `?meal=none`: with no food). For the admin alone. Nothing is sent. The practice page shows it in
    a frame, so this page alone may be framed, and by this site alone."""
    if not _is_admin(request):
        return locked(request)
    name = request.GET.get("name", "")[:PRACTICE_NAME_MOST]
    email = mail.sample_email(name, theme=request.GET.get("look", ""), site=site_address(request), food=request.GET.get("meal") != Event.NO_FOOD)
    response = HttpResponse(email.html())
    response["Content-Security-Policy"] = "frame-ancestors 'self'"
    response["X-Frame-Options"] = "SAMEORIGIN"
    return response


def email_confirm(request):
    """The page a confirm email links to: it asks, and only a press of its button confirms, so a mail app that opens
    links by itself confirms nothing. It shows the invitation's name and the hidden address, and no guest's data. The
    code is its one key, and it opens nothing else."""
    code = access.confirm_code(request)
    if request.method != "POST":
        outcome = host_email.look(code)
    elif not access.from_own_page(request):
        outcome = host_email.Unknown()
    else:
        choice = request.POST.get("choice")
        outcome = host_email.confirm(code) if choice == "yes" else host_email.stop(code) if choice == "not-me" else host_email.Unknown()
    if isinstance(outcome, host_email.Unknown):
        return _confirm_page(host_email.UNKNOWN, 403)
    name = escape(outcome.event.name.strip() or "this invitation")
    not_me = _confirm_form(code, ("not-me", "No, this was not me", "quiet"))
    # The same way out once the owner has said yes, in words that are true for them.
    stop = _confirm_form(code, ("not-me", "Stop these emails", "quiet"))
    if isinstance(outcome, host_email.Asking):
        question = f"Send the replies to {name} to {escape(outcome.to)}?"
        return _confirm_page(question, 200, _confirm_form(code, ("yes", "Yes, send them here", ""), ("not-me", "No, this was not me", "quiet")))
    if isinstance(outcome, host_email.Done):
        return _confirm_page(f"Replies to {name} now come to you.", 200, stop)
    if isinstance(outcome, host_email.Used):
        return _confirm_page(f"{host_email.USED} Replies to {name} come to you.", 410, stop)
    if isinstance(outcome, host_email.Expired):
        return _confirm_page(host_email.EXPIRED, 410, not_me)
    return _confirm_page(f"Done. Nothing more about {name} comes to this address.", 200)


def _confirm_form(code: str | None, *choices: tuple[str, str, str]) -> str:
    buttons = "".join(f'<button type="submit" name="choice" value="{value}" class="{kind}">{words}</button>' for value, words, kind in choices)
    return f'<form method="post" action="/email/confirm"><input type="hidden" name="code" value="{escape(code or "")}">{buttons}</form>'


def _confirm_page(words: str, status: int, form: str = "") -> HttpResponse:
    response = HttpResponse(CONFIRM_PAGE.replace("{form}", form).replace("{words}", words), status=status)
    # The site's "no-referrer" makes a browser name no origin on a form's post ("null"), and the post is refused as
    # another site's. "same-origin" names this site to itself, and still sends nothing to another site.
    response["Referrer-Policy"] = "same-origin"
    return response


# Not a folder named "public": the host serves such a folder by itself and leaves it out of the app
# (`tests/test_shape.py` holds this).
PUBLIC = Path(__file__).parent / "open"


def preview(request):
    """The picture of the card that an app shows for a link that names no event. Open to anyone, as the card's lines
    are: it is the same for every site. A fetcher may keep it."""
    return _open_picture(PUBLIC / "preview.png")


def theme_preview(request, key: str):
    """The picture of the card for a guest's link, one for each theme (`tests/browser/preview.mjs` makes them).
    Open to anyone: it shows a theme, and no event."""
    return _open_picture(PUBLIC / "themes" / f"{key}.png") if key in THEMES else HttpResponseNotFound()


def theme_motion(request, key: str):
    """The moving picture at the top of an email, one for each theme: its link picture, with the mascot's move
    (`tests/browser/preview.mjs` makes them). Open to anyone, as the link picture is."""
    return _open_picture(PUBLIC / "themes" / f"{key}.gif", "image/gif") if key in THEMES else HttpResponseNotFound()


def _open_picture(file: Path, kind: str = "image/png"):
    try:
        response = HttpResponse(file.read_bytes(), content_type=kind)
    except OSError:
        # A site that was built without the picture: the card then shows without one.
        return HttpResponseNotFound()
    response["Cache-Control"] = "public, max-age=0, must-revalidate"
    return response


def robots(request):
    """What a search engine reads first: no page of this site may be listed. Open to anyone."""
    return HttpResponse("User-agent: *\nDisallow: /\n", content_type="text/plain; charset=utf-8")


def _card(request, event=None) -> shell.LinkCard:
    """The card for a page. An event only for a guest who has that event's link or cookie: a stranger, a closed event,
    the host, and an event with no name get the plain card, which shows no occasion, date, hour, or place. A day appears
    only when the host has set it. An app that shows the card asks for its picture from outside, so the address is a
    full one."""
    name = event.name.strip() if event else ""
    if not name:
        return shell.LinkCard("You're invited", request.build_absolute_uri("/preview.png"))
    title = name
    if event.dates_set:
        day = event.starts_at.astimezone(zones.of(event.time_zone))
        title = f"{name} · {day.strftime('%A, %B')} {day.day}"
    address = f"/preview/{event.theme}.png" if event.theme in THEMES else "/preview.png"
    return shell.LinkCard(title, request.build_absolute_uri(address))


def _tab_title(event) -> str:
    return f"{event.name.strip() or 'New'} Invitation"


def _entering(request, event):
    """The first answer to a guest's link. A fetcher that shows the link as a card keeps no cookie and runs no script,
    so a redirect would bring it to the locked page: this answer holds the card itself, and sends a person on.
    The script takes the code out of the address and out of the history, as a redirect does. No `meta refresh`: a
    fetcher may follow that one, and lose the card."""
    return HttpResponse(ENTERING_PAGE.substitute(card=shell.card(_card(request, event), event.theme), title=escape(_tab_title(event))))


def _notice(request, words: str, status: int, theme: str | None = None, way: str = ""):
    """A page of one line, for a browser that gets no invitation. `way` is a link under it, or nothing."""
    return HttpResponse(NOTICE_PAGE.replace("{card}", shell.card(_card(request), theme)).replace("{way}", way).replace("{words}", words), status=status)


def locked(request):
    # A stranger's locked page has the envelope and the plain card: neither may suggest an occasion, or say which is open.
    return _notice(request, f"{invitation.LOCKED} Open the host's message and tap the link again. If it still does not open, ask the host for yours.", 403)


def _way_to_the_others(request, event, *, by_link: bool = False) -> str:
    """The way to Your invitations, when it lists another invitation: a list of only this one would lead back here. On
    a page its guest link answers, the invitation of the guest cookie that link replaces counts too: `_guest_link` puts
    it on the list this answer writes."""
    listed = {row.event.pk for row in invitation.listed(request)}
    if by_link and (kept := invitation.guest_row(request)):
        listed.add(kept.pk)
    another = bool(listed - {event.pk})
    return f'<p class="way"><a href="{YOUR_INVITATIONS}">Your invitations</a></p>' if another else ""


def over(request, event, *, by_link: bool = False):
    """The page after an event's last day, for a browser that came by its link: the event is named and the guest is
    thanked. A stranger gets the locked page, which names no event. A browser whose Your invitations lists another
    invitation gets the way to it."""
    return _notice(request, f"{escape(event.name)} has come and gone. Thank you for being part of it.", 410, event.theme, _way_to_the_others(request, event, by_link=by_link))


def closed(request, event):
    """The page of a hidden invitation, for a browser that came by its link or holds its cookie, a guest's or its host's.
    After its last day it is the page of one that has come and gone."""
    if not event.still_on(invitation.now()):
        return over(request, event)
    name = escape(event.name.strip() or "This invitation")
    return _notice(request, f"{name} is no longer open. Ask the host if you have a question.", 410, event.theme, _way_to_the_others(request, event))


# A Template: one pass over the page, so a name cannot fill a slot that comes after it. The dark background is the
# night behind the card (`--night`, styles.css), where the guest lands next.
ENTERING_PAGE = Template("""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
$card
<title>$title</title>
<style>html { background: #07080c; }</style>
<script>location.replace("/");</script>
</head>
<body><noscript><p><a href="/">Open your invitation</a></p></noscript></body>
</html>
""")

# The neutral look (`:root:not([data-occasion])`, styles.css). It has no script, so it follows the device's own setting.
# An ended page names its event in words and in its tab, and wears no colours of its theme either.
NOTICE_PAGE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
{card}
<title>An invitation</title>
<style>
  :root { --night: #e7e9ec; --words: #20262e; --paper: #ffffff; --flap: #d5d9df; --fold: #b4bbc4; color-scheme: light; }
  @media (prefers-color-scheme: dark) { :root { --night: #171b21; --words: #eef0f3; --paper: #eef0f3; --flap: #d5d9df; --fold: #9aa3ae; color-scheme: dark; } }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: var(--night); color: var(--words); font: 1.15rem/1.5 "Iowan Old Style", Palatino, "Palatino Linotype", Georgia, serif; }
  main { max-width: 28ch; margin: 0 24px; text-align: center; }
  p { margin: 0; }
  .envelope { display: block; width: 72px; height: 50px; margin: 0 auto 20px; }
  .envelope .paper { fill: var(--paper); stroke: var(--fold); stroke-width: 1.5; }
  .envelope .flap { fill: var(--flap); }
  .envelope .fold { fill: none; stroke: var(--fold); stroke-width: 2; stroke-linecap: round; }
  .way a { display: inline-block; margin-top: 12px; padding: 10px 6px; color: inherit; text-underline-offset: 3px; }
  .way a:focus-visible { outline: 3px solid var(--words); outline-offset: 2px; border-radius: 4px; }
</style>
</head>
<body><main><svg class="envelope" viewBox="0 0 72 50" aria-hidden="true" focusable="false"><rect class="paper" x="1" y="1" width="70" height="48" rx="5"/><path class="fold" d="M4 46 L28 27 M68 46 L44 27"/><path class="flap" d="M3.5 2.2 H68.5 L39.6 24.6 Q36 27.4 32.4 24.6 Z"/></svg><p>{words}</p>{way}</main></body>
</html>
"""

# The neutral look of NOTICE_PAGE, with the confirm's buttons. No script, and no picture to fetch.
CONFIRM_PAGE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Replies by email</title>
<style>
  :root { --night: #e7e9ec; --words: #20262e; --button: #20262e; --on-button: #ffffff; color-scheme: light; }
  @media (prefers-color-scheme: dark) { :root { --night: #171b21; --words: #eef0f3; --button: #eef0f3; --on-button: #171b21; color-scheme: dark; } }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: var(--night); color: var(--words); font: 1.15rem/1.5 "Iowan Old Style", Palatino, "Palatino Linotype", Georgia, serif; }
  main { max-width: 30ch; margin: 0 24px; text-align: center; }
  form { display: grid; gap: 12px; margin-top: 24px; }
  button { font: inherit; font-size: 1.05rem; min-height: 48px; padding: 10px 20px; border-radius: 999px; border: 2px solid var(--button); background: var(--button); color: var(--on-button); cursor: pointer; }
  button.quiet { background: transparent; color: var(--words); }
  button:focus-visible { outline: 3px solid var(--words); outline-offset: 3px; }
</style>
</head>
<body><main><p role="status">{words}</p>{form}</main></body>
</html>
"""
