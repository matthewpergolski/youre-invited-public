"""The page a guest's browser loads: an empty root, and the frontend's built files.

The build (`bun run build` in ../frontend) writes hashed files and a manifest that says which they are.
"""

import json
from dataclasses import dataclass
from string import Template

from django.conf import settings
from django.templatetags.static import static
from django.utils.html import escape

from .sun import TimeOfDay
from .theme_list import THEMES

ENTRY = "src/main.tsx"

# The look of the card: the choice saved on this device, or else the device's own setting. It is set here, in
# the head and before the styles, so that the page is never drawn in the wrong look first. The button that
# changes it is the page's own (frontend/src/look.ts); both use the name "look" for the saved choice.
LOOK = """<script>
(function () {
  var saved = null;
  try {
    saved = localStorage.getItem("look");
  } catch (err) {
    saved = null;
  }
  var device = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)").matches : false;
  var dark = saved === "dark" || (saved !== "light" && device);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
})();
</script>"""

# A host's page only. The theme of the draft kept in this tab for this event (frontend/src/kept-draft.ts, the same
# key), worn before the first paint: a reload in a Christmas draft does not show the saved theme first. The tab's
# storage is not trusted: a value that is no theme leaves the page as the server drew it. The page's code reads the
# root (`drawnTheme`), and the server checks the kept draft again as it comes back (HostMode). The draft's art is asked
# for here too, beside the page's code. The saved theme's art, named later in the head, is then not used.
KEPT_DRAFT = Template("""<script>
(function () {
  var themes = $themes;
  var theme = null;
  try {
    theme = JSON.parse(sessionStorage.getItem($key)).tried.theme;
  } catch (err) {
    return;
  }
  if (typeof theme !== "string" || !Object.prototype.hasOwnProperty.call(themes, theme)) return;
  document.documentElement.dataset.eventTheme = theme;
  document.documentElement.dataset.occasion = themes[theme].occasion;
  var link = document.querySelector('link[rel="icon"]');
  if (link) link.href = themes[theme].tab;
  themes[theme].art.forEach(function (href) {
    var art = document.createElement("link");
    art.rel = "modulepreload";
    art.href = href;
    document.head.appendChild(art);
  });
})();
</script>""")

# The tab of a page with no theme: no invitation is behind it. Same value in frontend/src/themes/index.ts.
NO_THEME_TAB = "\u2709\ufe0f"


def tab_address(emoji: str) -> str:
    """An SVG that draws the emoji, as an address. Same form as the app before this one."""
    encoded = "".join(f"%{byte:02X}" for byte in emoji.encode())
    return f"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Ctext y='.9em' font-size='90'%3E{encoded}%3C/text%3E%3C/svg%3E"


def art_files(manifest: dict, occasion: str) -> list[str]:
    """The addresses of an occasion's art: its own built files, without what the page's main bundle already brings."""

    def reached(name: str) -> set[str]:
        built = manifest.get(name)
        return {name}.union(*map(reached, built.get("imports", []))) if built else set()

    return [static(manifest[name]["file"]) for name in sorted(reached(f"src/themes/{occasion}/index.tsx") - reached(ENTRY))]


def kept_draft(event_id: int | None, manifest: dict) -> str:
    if event_id is None:
        return ""
    themes = {key: {"occasion": listed["occasion"], "tab": tab_address(listed["tab"]), "art": art_files(manifest, listed["occasion"])} for key, listed in THEMES.items()}
    return KEPT_DRAFT.substitute(themes=json.dumps(themes), key=json.dumps(f"event-draft:{event_id}"))


def flight_marks(page: int | str, *, had_the_old_mark: bool, host: bool = False) -> list[str]:
    """The names in the browser's storage that say this page's opening was seen (frontend/src/flight.ts): first its
    own, which the page writes, then "flight", which only a browser from before each invitation had its own holds.
    That mark meant the one opening there was, so it counts only for the page that opening belonged to.
    `host`: the host of one invitation has a mark of its own, so that neither uses up the other's opening. The old
    mark was a guest's, so it does not count for the host."""
    if host:
        return [f"flight-host:{page}"]
    return [f"flight:{page}", *(["flight"] if had_the_old_mark else [])]


@dataclass(frozen=True)
class LinkCard:
    """What an app shows for a link: its title, and the full address of its picture. An address holds no code."""

    title: str
    picture: str


def worn(theme: str | None) -> str | None:
    """The theme a page wears: none for none, so that only a page with no invitation behind it has no theme. A key that
    is no theme wears the page's own look, which the generator puts first."""
    return None if theme is None else theme if theme in THEMES else next(iter(THEMES))


def icon(theme: str | None = "thanksgiving") -> str:
    """The tab's favicon: an SVG that draws the theme's emoji, or the envelope on a page with no theme."""
    drawn = worn(theme)
    emoji = NO_THEME_TAB if drawn is None else THEMES[drawn]["tab"]
    return f'<link rel="icon" href="{tab_address(emoji)}">'


def card(link: LinkCard, theme: str | None = "thanksgiving") -> str:
    """What every page of the site says in its head beside its title: that it must not be listed, the icon, and
    the lines that an app reads to show a link as a card (a title, a line, a picture at a full address).
    `pages._card` decides what the card says: a guest's link names its event, and anything else names none.
    The icon follows the theme when the page knows one."""
    return f"""<meta name="robots" content="noindex, nofollow">
{icon(theme)}
<meta property="og:title" content="{escape(link.title)}">
<meta property="og:description" content="Tap to open your invitation.">
<meta property="og:image" content="{escape(link.picture)}">
<meta name="twitter:card" content="summary_large_image">"""


def html(title: str, link: LinkCard, theme: str | None = None, photo: str | None = None, framing: str = "", hosting: int | None = None, flight: list[str] | None = None, time_of_day: TimeOfDay | None = None, gathering: str | None = None) -> str:
    """The one page. `theme`: the theme of the invitation it shows, none for the list. The page's code and the styles
    read it from the root, so that the first paint is already in that theme (`worn`).
    `hosting`: the event's id, on a host's page only, where a kept draft can wear its own theme over `theme`.
    The head asks for the theme's art beside the page's code, because the code waits a moment for that art before it
    draws (`main.tsx`).
    `photo`: what stands for the picture behind the card (`--photo`, styles.css); `framing`: how it is framed on
    each screen, as `picture.framed` says it in the root's style.
    `time_of_day`: the event's (`sun.time_of_day`), on a page that shows one event, so that the first paint draws the
    corner of that time of day.
    `gathering`: whom the event is for, on the same pages, so that the first walk already says the right words. The page's
    code reads it until the invitation answers (`drawnGathering`, frontend/src/gathering.ts).
    `flight`: `flight_marks`, on a page that opens with the flight once. The page decides before it knows the invitation.
    A browser may keep what one address gave, across pages too: one invitation's picture must not be asked for by the
    address of another's. A page with no theme asks for no theme's art."""
    drawn = worn(theme)
    occasion = f' data-occasion="{escape(THEMES[drawn]["occasion"])}" data-event-theme="{escape(drawn)}"' if drawn else ""
    sun = f' data-time-of-day="{escape(time_of_day)}"' if time_of_day else ""
    whom = f' data-gathering="{escape(gathering)}"' if gathering else ""
    root = f' style="--photo:{escape(photo)}{escape(framing)}"' if photo else ""
    marks = f'<meta name="flight-marks" content="{escape(" ".join(flight))}">\n' if flight else ""
    try:
        manifest = json.loads((settings.WEB_BUILD / "manifest.json").read_text(encoding="utf-8"))
        built = manifest[ENTRY]
        styles = "".join(f'<link rel="stylesheet" href="{escape(static(name))}">' for name in built.get("css", []))
        drawing = art_files(manifest, THEMES[drawn]["occasion"]) if drawn else []
        art = "".join(f'<link rel="modulepreload" href="{escape(address)}">' for address in drawing)
        kept = kept_draft(hosting, manifest)
        head = f'{styles}{art}<script type="module" src="{escape(static(built["file"]))}"></script>'
        body = '<div id="root"></div>'
    except (OSError, KeyError, ValueError, TypeError, AttributeError, RecursionError):
        # No build here (a test, or a fresh checkout), or a manifest that makes no sense. Say so on the page; a deployed
        # site is checked for this.
        kept = kept_draft(hosting, {})
        head, body = "", '<div id="root"><p>The page\'s code is not built. Run the frontend\'s build.</p></div>'
    return f"""<!doctype html>
<html lang="en"{occasion}{sun}{whom}{root}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
{card(link, theme)}
<title>{escape(title)}</title>
{marks}{LOOK}{kept}
{head}
</head>
<body>{body}</body>
</html>
"""
