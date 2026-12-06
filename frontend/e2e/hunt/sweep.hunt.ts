import { expect, test } from "@playwright/test";
import { aFreshEvent } from "../fresh";
import { pageChecks } from "../page-checks";
import { KEYS } from "../themes";
import { type Look, openAs, type Visitor, wearing } from "./kit";

// A bug hunt's first pass: each visitor, in each theme, in both looks, at the size and in the engine of the project,
// with the page-wide checks. A cell that fails is a lead, not yet a find: a find has a test of its own, which shows
// the one fault, and fails three times in a row. Its pages are not masked as a find's are: the photo is part of what it
// checks. Runs only for a hunt: HUNT=1 bunx playwright test e2e/hunt/sweep.hunt.ts

test.beforeEach(aFreshEvent);

// The admin's list and a stranger's page wear no theme: one cell for each look is enough.
const THEMELESS: Visitor[] = ["admin's list", "stranger"];
const THEMED: Visitor[] = ["guest", "guest who says yes", "admin in an invitation", "host of one invitation"];
const LOOKS: Look[] = ["light", "dark"];
const RINGS = process.env.HUNT_RINGS !== "0";

const cells: Array<[Visitor, string | null, Look]> = [
  ...THEMELESS.flatMap((visitor) => LOOKS.map((look): [Visitor, null, Look] => [visitor, null, look])),
  ...THEMED.flatMap((visitor) => KEYS.flatMap((key) => LOOKS.map((look): [Visitor, string, Look] => [visitor, key, look]))),
];

for (const [visitor, theme, look] of cells) {
  test(`sweep: the ${visitor}${theme ? `, in ${theme}` : ""}, ${look}`, async ({ page, browser, baseURL }) => {
    if (theme) wearing(theme);
    let checks: ReturnType<typeof pageChecks> | undefined;
    const shown = await openAs(visitor, page, browser, baseURL, look, (opening) => {
      checks = pageChecks(opening);
    });
    expect(await checks?.problems({ rings: RINGS })).toEqual([]);
    if (shown !== page) await shown.context().close();
  });
}
