import { expect, type Locator, type Page } from "@playwright/test";

// The look picker (src/components/LookPicker.tsx): its button says "Look: <name>", in the Practice bar and in the
// host's Event panel.
export const lookButton = (where: Page | Locator) => where.getByRole("button", { name: /^Look: / });

const exactly = (words: string) => new RegExp(`: ${words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);

// Picks a look by its name, as a person does: from the short list of the common looks when it is there, otherwise
// from every look. `from` makes the way plain, for a test of that way.
export async function pickLook(where: Page | Locator, name: string, { from }: { from?: "short list" | "every look" } = {}) {
  await lookButton(where).click();
  const menu = where.getByRole("menu");
  await expect(menu).toBeVisible();
  const row = menu.getByRole("menuitemradio", { name, exact: true });
  if (from === "short list" || (from !== "every look" && (await row.count()) > 0)) await row.click();
  else {
    await menu.getByRole("menuitem", { name: /^All looks \(\d+\)$/ }).click();
    const dialog = where.getByRole("dialog", { name: "Choose a look" });
    await dialog.getByRole("button", { name, exact: true }).click();
    await expect(dialog).toBeHidden();
  }
  await expect(lookButton(where)).toHaveAccessibleName(exactly(name));
}
