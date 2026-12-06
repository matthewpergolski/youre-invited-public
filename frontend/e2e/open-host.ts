import { execFileSync } from "node:child_process";
import { expect, type Page, request } from "@playwright/test";
import { DATABASE, HOST_CODE } from "../playwright.config";
import { onThisMachine } from "./fresh";

// The host link always opens on the list, with no panels, and a tap on a row opens that invitation.
export async function openList(page: Page) {
  await page.goto(`/?host=${HOST_CODE}`);
  await expect(page.getByRole("heading", { name: "Your invitations" })).toBeVisible();
  await expect(page.getByText("Host mode", { exact: true })).toBeHidden();
}

export async function openAsHost(page: Page, name: string | RegExp = /^Harvest Supper/) {
  await openList(page);
  await page.getByRole("button", { name }).click();
  await expect(page.getByText("Host mode", { exact: true })).toBeVisible();
}

// What a direct post from a guest's tab sends besides its body, as the page does.
export async function guestHeaders(page: Page): Promise<Record<string, string>> {
  const { invitation } = await (await page.request.get("/api/invite")).json();
  return { Origin: new URL(page.url()).origin, "X-Hosting-Event": String(invitation) };
}

// What a direct post from a host's tab sends besides its body, as the page does.
export async function hostHeaders(page: Page): Promise<Record<string, string>> {
  const host = await (await page.request.get("/api/host")).json();
  return { Origin: new URL(page.url()).origin, "X-Hosting-Event": String(host.id) };
}

// A second invitation, Winter Tea in the Santa look, made as the admin makes one; its guest link, made up; and its host
// link, as the admin shares it. The link never shows on the screen: a story may not show the Links panel.
export const WINTER_GUEST = "/?k=made-up-code-for-winter-tea";

export async function aSecondInvitationAndItsHostLink(baseURL: string): Promise<string> {
  const admin = await request.newContext({ baseURL });
  await admin.get(`/?host=${HOST_CODE}`);
  const made = await admin.post("/api/host/invitations", { data: { from: "copy", id: 1 }, headers: { Origin: baseURL } });
  const { id } = (await made.json()).host;
  const set = `update events_event set name = 'Winter Tea', theme = 'christmas-santa', dates_set = true, guest_code = '${WINTER_GUEST.slice(4)}' where id = ${id}`;
  execFileSync("psql", ["--quiet", DATABASE, "--command", set], { env: onThisMachine(), stdio: "pipe" });
  const shared = await admin.post("/api/host/host-link", { data: { id }, headers: { Origin: baseURL, "X-Hosting-Event": String(id) } });
  const { link } = await shared.json();
  await admin.dispose();
  return new URL(link).search;
}
