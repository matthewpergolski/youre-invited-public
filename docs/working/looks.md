# Building a new look

The lessons for a new look (a theme), for the lead to paste into a look builder's brief (`.claude/skills/implement-feature/BRIEF.md`). Each one cost a fix round on an earlier look. Add a new lesson here, not in a brief.

## Read before you build

- The look pattern: `memory-bank/notes/specs/2026-11-06-new-occasions.md` ("Today" lists what a look has).
- The newest walking look in `frontend/src/themes/`, and its `frontend/e2e/<key>.spec.ts` and `.demo.ts`, as the model.
- `frontend/src/themes/theme.ts` (crosser options: `flies`, `glides`, `wide`, `rolls`; and `drawnWords`), `frontend/src/drawing.tsx`, `src/themes/themes.test.tsx`, `e2e/moving-parts.spec.ts`, `e2e/drawn-words.spec.ts`, `e2e/mascot.spec.ts`.
- `bun run themes` writes the generated files. Never edit a generated file by hand.

## The art

- **"Thank you" reads at small size.** Render the art alone (no house photo) at 256, 128, and 58 px, and look. Then show only those pictures to a fresh subagent that has not seen the code or the brief: ask what it is a picture of, and what else it could be. Change the art until it names what you meant. The baseball mitt read as a basket, then as a turkey's tail.
- **No turkey's tail.** On this Thanksgiving site, a round brown fan, a half disc, or rays behind an animal reads as a turkey's fanned tail (#194). Draw none.
- **Colours.** Measure the CIE76 distance of the card, titles, lines, button, and tile pair to every other look in `colours.generated.css`, and put the table in the pull request. Keep clear of another look's palette (football's turf green above all).
- A drawn stripe or seam stays inside the shape it sits on.

## The motion

- **On the ground.** A crosser's feet (or body, in a slide) sit on the page's ground line: test the position on the page, not in the drawing. A crosser that must not rock sets `rolls`.
- **No sliding feet.** Moving legs come from the distance run, per frame, with the shared `EachFrame` and `legStep` in `frontend/src/drawing.tsx` (#193). Write no new frame loop. In the opening flight the crosser moves about 3 times faster: keep the motion readable there, and say what you chose.
- **Falling drawings drift by their place in the list** (`Scene.tsx`: nth = index + 8, drift = side * (18 + (nth % 5) * 14)). Moving an item in the list moves it sideways. Measure a bubble against the corner and the card at 320, 360, 390, and 1280 px for the whole fall.
- Each loop in the corner fits the corner's turn. A move timed to the pass happens while the crosser is on screen at 320, 390, and 1280 px.

## The tests

- **The 26 s restart.** The page starts the walk again every 26 s (`Scene.tsx`). A test that samples the crosser past 26 s uses `frontend/e2e/held-walk.ts` (#197). Keep a slow test under its time limit: read only what moves at each moment.
- **Relations.** A character that holds, sits in, or stands on a prop needs a test of that relation: painted order and position, read from the rendered SVG. A puff, dust, or a drop that must touch something needs a test that it does.
- **Joins** (a part turns on its root, a puff leaves its source) read the drawing's own points from the rendered SVG, not typed numbers.
- **On top** is tested by `elementsFromPoint` at the part's middle, not by its opacity.
- **The corner** part must be big enough to see in the phone's 58 px corner: test its size on screen at 320 and 390 px wide. A corner test that waits for a full turn needs `test.slow()`, or it times out in Safari under load.
- Body facts (video lengths, chunk sizes, test counts, steps a second at 320, 390, and 1280 px) are measured at the final head.

## The checks

- `uv run tools/check.py`. Browser: the look's own spec and story; the shared specs `moving-parts`, `drawn-words`, `tile-contrast`, `mascot`, `look`, and `words-on-picture` with `-g "<key>"`; and `theme-art.spec.ts` in full. Chrome and Safari (`SAFARI=1`), phone and desktop. A change to `drawing.tsx` also runs every walking look's spec in full.
- The link picture and GIF: `node tests/browser/preview.mjs <key>`.

## Two looks at once

A look says in its own folder whether its crosser rolls (`crosser.rolls`) and whether its drawings show words (`drawnWords`). `bun run themes` copies both into the registry, and `mascot.spec.ts` and `drawn-words.spec.ts` read them there. So a new look edits no shared spec. Two looks built at once still both change the generated files: the second builder merges `dev` in, runs `bun run themes`, and commits what it writes.
