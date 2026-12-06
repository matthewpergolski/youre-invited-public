# Accessibility and observability

Two things that are easy to leave out, because the feature works without them on the day it is built. Read this before you build a screen or an endpoint. The rules fit any project; a project's own places (its tests, its logs, its counts) are in its notes.

## Accessibility: every person can use it

- **Each control has a name** that a screen reader can say, and that says what the control does. Two controls in one view do not share a name: "Copy" four times is four unknowns. The word on a button can be short when its full name is given (`aria-label`).
- **Controls that belong together are a named group** (`fieldset`, or `role="group"` with a name).
- **Text can be read:** 4.5 to 1 against what is behind it, in every look the product has. Measure it; do not judge it by eye.
- **A keyboard alone is enough.** Every control can be reached and used, and the place of the focus can be seen.
- **What appears is said.** A message that comes after an action has `role="status"`; one that stops the person has `role="alert"`.
- **A box on a phone has text of 16px or more,** or the phone zooms the page in.
- **Less motion when the person asked for it** (`prefers-reduced-motion`).
- **Tests find a control by its role and its name,** not by its place in the page. Such a test fails when a name is lost.
- Not covered by a test, and to say so each time: a real screen reader, and a real phone.

## Observability: what happened can be seen later

- **A spec says how the feature's use and its failures can be seen later,** and where. "Later" is the day after, by a person who was not there.
- **A request that is refused, or that fails, leaves one line that says why:** what kind of thing was asked, what came out, and how long it took when that matters.
- **Never in that line:** a secret, the code of a link, or anything a person typed (a name, an answer, a note). Say the kind of thing, not the thing.
- **A line needs a place that keeps it.** Where the service that runs the app keeps its log for a short time only, count instead: a count of each kind of event lasts, and holds nothing of a person.
- **Test that the line or the count is written,** and that it holds none of the values above.
- An action that worked needs no line of its own when a count already shows it.
