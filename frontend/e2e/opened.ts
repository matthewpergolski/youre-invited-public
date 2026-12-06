import { execFileSync } from "node:child_process";
import { expect, type Page, request } from "@playwright/test";
import { DATABASE, GUEST_CODE, HOST_CODE } from "../playwright.config";
import { onThisMachine } from "./fresh";
import { guestHeaders } from "./open-host";

// Made-up invitations for Your invitations, beside the made-up Harvest Supper: their guest links never show on a screen.
export const WINTER = "made-up-code-for-winter-tea";
export const SPRING = "made-up-code-for-spring-picnic";

// Another invitation, made as the admin makes one, then named, dressed, and given a made-up guest code.
export async function anotherInvitation(baseURL: string, name: string, theme: string, code: string) {
  const admin = await request.newContext({ baseURL });
  await admin.get(`/?host=${HOST_CODE}`);
  const made = await admin.post("/api/host/invitations", { data: { from: "copy", id: 1 }, headers: { Origin: baseURL } });
  const { id } = (await made.json()).host;
  await admin.dispose();
  const set = `update events_event set name = '${name}', theme = '${theme}', dates_set = true, guest_code = '${code}' where id = ${id}`;
  execFileSync("psql", ["--quiet", DATABASE, "--command", set], { env: onThisMachine(), stdio: "pipe" });
  return id as number;
}

// The invitation of this name had its last day two days ago.
export function isOver(name: string) {
  const set = `update events_event set starts_at = now() - interval '3 days', last_day = current_date - 2 where name = '${name}'`;
  execFileSync("psql", ["--quiet", DATABASE, "--command", set], { env: onThisMachine(), stdio: "pipe" });
}

export async function opens(page: Page, code: string, name: string) {
  await page.goto(`/?k=${code}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
}

// A reply as the page sends one, to the invitation open now.
export async function replies(page: Page, body: Record<string, unknown>) {
  const { stamp } = await (await page.request.get("/api/invite")).json();
  const sent = await page.request.post("/api/reply", { data: { ...body, stamp }, headers: await guestHeaders(page) });
  expect(sent.status(), await sent.text()).toBe(200);
}

// One browser opens three invitations by their links, and replies to two: yes for three people, then no.
export async function threeOpened(page: Page, baseURL = "") {
  await anotherInvitation(baseURL, "Winter Tea", "christmas-santa", WINTER);
  await anotherInvitation(baseURL, "Spring Picnic", "easter-spring", SPRING);
  await opens(page, GUEST_CODE, "Harvest Supper");
  await replies(page, { coming: true, household: "Birch", headcount: 3, names: "Ada, Ben and Cy", dishes: ["salad"] });
  await opens(page, WINTER, "Winter Tea");
  await replies(page, { coming: false, household: "Birch" });
  await opens(page, SPRING, "Spring Picnic");
}

// One invitation's own host link, as the admin shares it: only its query, so that no code shows on a screen.
export async function hostLinkOf(baseURL: string, id: number): Promise<string> {
  const admin = await request.newContext({ baseURL });
  await admin.get(`/?host=${HOST_CODE}`);
  const shared = await admin.post("/api/host/host-link", { data: { id }, headers: { Origin: baseURL } });
  const { link } = await shared.json();
  await admin.dispose();
  return new URL(link).search;
}

// The made-up event of every test: Harvest Supper.
export const HARVEST = 1;
