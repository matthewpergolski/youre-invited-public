// The one place the page talks to the server. The types come from the API's own description
// (schema.d.ts is generated: `bun run api`), so a route and this file cannot disagree without a check failing.

import type { Framed } from "../picture";
import type { components } from "./schema";

type Schemas = components["schemas"];
export type Invite = Schemas["InviteOut"];
export type Event = Schemas["EventOut"];
export type Town = Schemas["TownOut"];
export type Question = Schemas["QuestionOut"];
export type Dish = Schemas["DishOut"];
export type Seat = Schemas["SeatOut"];
export type Reply = Schemas["ReplyOut"];
export type Calendar = Schemas["CalendarOut"];
export type ReplyToSend = Schemas["ReplyIn"];
export type Saved = Schemas["SavedOut"];
// What the host's panels show, and one household in the host's list.
export type Host = Schemas["HostOut"];
export type Household = Schemas["HouseholdOut"];
export type HostReply = Schemas["HostReplyOut"];
export type InvitedChange = Schemas["InvitedIn"];
export type MenuDish = Schemas["MenuDishOut"];
export type HostQuestion = Schemas["HostQuestionOut"];
export type FeedbackNote = Schemas["FeedbackNoteOut"];
export type FeedbackIn = Schemas["FeedbackIn"];
// One tile of a guest's own Your invitations: an invitation this browser opened by its link.
export type OpenedRow = Schemas["OpenedRowOut"];
// One change to the questions. Only `change` must be named.
export type QuestionsChange = Pick<Schemas["QuestionsIn"], "change"> & Partial<Omit<Schemas["QuestionsIn"], "change">>;
// One change to the menu. Only `change` must be named; the rest have their own defaults.
export type MenuChange = Pick<Schemas["MenuIn"], "change"> & Partial<Omit<Schemas["MenuIn"], "change">>;

export type InviteAnswer = { invite: Invite } | { list: true } | { refused: string };
// What a reply can be told: that it is saved, or why not. When another household was first, or the host
// changed the menu or the questions, the refusal carries the table, the dishes, and the questions as they are now.
export type Now = { table?: Seat[]; dishes?: Dish[]; questions?: Question[]; stamp?: string };
// `status`: the number the server answered with, or 0 when no answer came. It is counted; the words are not.
// A refused reply: the words, and the question they are about (`field`, its key), when they are about one.
// `taken`: the last name has a reply already, and the form asks whether this is that household.
export type Taken = Schemas["TakenOut"];
export type ReplyAnswer = { saved: Saved } | ({ refused: string; status?: number; field?: string; taken?: Taken } & Now);
export type AnswersAnswer = { reply: Reply } | ({ refused: string; status?: number } & Now);
// What a change by the host can be told: the host's view as it is now, or why not.
export type HostAnswer = { host: Host; note?: string } | { refused: string };
// A read that a host does not wait for. Its other failures stay quiet; `stale` is the one to say: this tab no longer
// holds the selected invitation, and the words say what to do.
export type HostRead = { host: Host } | { refused: string; stale?: boolean };

export const NOT_LOADED = "The invitation did not load. Check your connection, then open the link again.";
export const NOT_SAVED = "Something went wrong. Please try again.";
export const ANSWERS_NOT_SAVED = "Your answers were not saved. Please try again.";

export async function getInvite(): Promise<InviteAnswer> {
  let response: Response;
  try {
    response = await fetch("/api/invite", { credentials: "same-origin", headers: { Accept: "application/json" } });
  } catch {
    return { refused: NOT_LOADED };
  }
  if (response.status === 204) return { list: true };
  const body: unknown = await response.json().catch(() => null);
  if (response.ok && isInvite(body)) return { invite: body };
  // The server's own words when it refuses (a locked invitation); otherwise, that it did not load.
  const said = (body as Schemas["ErrorOut"] | null)?.error;
  return { refused: response.status === 403 && typeof said === "string" ? said : NOT_LOADED };
}

function isInvite(body: unknown): body is Invite {
  const invite = body as Invite | null;
  return (
    typeof invite?.event?.name === "string" &&
    typeof invite.event.when_line === "string" &&
    Array.isArray(invite.questions) &&
    Array.isArray(invite.dishes) &&
    Array.isArray(invite.table)
  );
}

// An answer holds a reply only when the reply is a thing with parts: anything else is a reply that was not saved.
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

// The invitation this tab was loaded for: one for the whole page load, from the first `getHost`, or a guest's from
// the invitation. The selection and the guest's cookie are each one for the whole browser, so another tab can move
// them; this id is how the server refuses this tab then. `name`: a guest's page, by the name it shows.
let tabEvent: number | null = null;
let tabName = "";
export function holdTabEvent(id: number | null, name = "") {
  tabEvent = id;
  tabName = name.trim();
}
// Reloading would show the other invitation, so the words send the guest to the link. The page says the name, and
// not the server: a request can name any invitation.
const openItsLink = (name: string) =>
  `This page shows ${name}, but another invitation was opened in this browser after it. Nothing was changed. Open your link to ${name}, then try again.`;
const tabHeader = (): Record<string, string> => (tabEvent === null ? {} : { "X-Hosting-Event": String(tabEvent) });

// What came back from a request to save: the server's answer, as `post` reads it.
export type Answered = { ok: boolean; status: number; body: Record<string, unknown> | null };
// Who answers a request to save, in place of the server: the practice page (practice.ts), whose answers are made in the
// page, so that nothing leaves it. Null on every other page.
export type Answerer = (path: string, body: unknown) => Promise<Answered>;
let answerer: Answerer | null = null;
export function answerInThePage(answers: Answerer | null) {
  answerer = answers;
}

// Send something to save. The answer's body, or null when nothing came back that can be read.
async function post(path: string, body: unknown, signal?: AbortSignal): Promise<Answered> {
  if (answerer) return answerer(path, body);
  return toServer(path, body, signal);
}

// To the server, also from the practice page: only for a request that ends the page, as its way back does.
async function toServer(path: string, body: unknown, signal?: AbortSignal): Promise<Answered> {
  try {
    const response = await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json", ...tabHeader() },
      body: JSON.stringify(body),
      signal,
    });
    const answer = await response.json().catch(() => null);
    return {
      ok: response.ok,
      status: response.status,
      body: answer?.stale && tabName ? { ...answer, error: openItsLink(tabName) } : answer,
    };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

// Why something was not saved, with what the server says the page should now have.
function refusal(
  body: Record<string, unknown> | null,
  otherwise: string,
  status?: number,
): { refused: string; status?: number; field?: string; taken?: Taken } & Now {
  const said = body as Schemas["RefusedOut"] | null;
  return {
    refused: typeof said?.error === "string" ? said.error : otherwise,
    status,
    field: typeof said?.field === "string" ? said.field : undefined,
    table: said?.table ?? undefined,
    dishes: said?.dishes ?? undefined,
    questions: said?.questions ?? undefined,
    stamp: said?.stamp ?? undefined,
    taken: said?.taken ?? undefined,
  };
}

// A guest's page takes the event and its calendar links from the answer: they are as the server has them now.
export async function sendReply(reply: ReplyToSend): Promise<ReplyAnswer> {
  const { ok, status, body } = await post("/api/reply", reply);
  if (ok && body && isObject(body.reply) && Array.isArray(body.table) && isObject(body.event) && isObject(body.calendar))
    return { saved: body as Saved };
  return refusal(body, NOT_SAVED, status);
}

// `stamp`: the mark of the questions that the page has.
export async function sendAnswers(answers: Record<string, string>, stamp: string): Promise<AnswersAnswer> {
  const { ok, status, body } = await post("/api/answers", { answers, stamp });
  if (ok && body && isObject(body.reply)) return { reply: body.reply as Reply };
  return refusal(body, ANSWERS_NOT_SAVED, status);
}

// ---- The host's calls. A browser that is not the host's is refused on each, as a stranger is. ----

export const HOST_NOT_LOADED = "Host mode did not load. Open the host link again.";

export async function getHost(): Promise<HostRead> {
  try {
    const response = await fetch("/api/host", { credentials: "same-origin", headers: { Accept: "application/json", ...tabHeader() } });
    const body: unknown = await response.json().catch(() => null);
    if (response.ok && Array.isArray((body as Host | null)?.households)) return { host: body as Host };
    if (response.status === 409) return { refused: (body as Schemas["ErrorOut"]).error, stale: true };
  } catch {
    // Said below.
  }
  return { refused: HOST_NOT_LOADED };
}

function hostAnswer(ok: boolean, body: Record<string, unknown> | null): HostAnswer {
  if (ok && body && "host" in body)
    return typeof body.note === "string" ? { host: body.host as Host, note: body.note } : { host: body.host as Host };
  const said = (body as Schemas["RefusedOut"] | null)?.error;
  return { refused: typeof said === "string" ? said : NOT_SAVED };
}

// The host replies for a household. The answer is a guest's, with the host's view as it is now. `key`: the
// reply the host changes, from the list. Two replies can show one name, so the name does not say which.
// The answer has the saved reply's key in the host's list.
export async function sendHostReply(reply: ReplyToSend, key?: string): Promise<ReplyAnswer & { host?: Host; key?: string }> {
  const { ok, body } = await post("/api/host/reply", { ...reply, key } satisfies Schemas["HostReplyIn"]);
  if (ok && body && "reply" in body && "host" in body) {
    const host = body.host as Host;
    return {
      saved: { reply: body.reply as Reply, table: host.table, event: body.event as Event, calendar: body.calendar as Calendar },
      host,
      key: body.key as string,
    };
  }
  return refusal(body, NOT_SAVED);
}

// A practice run: the reply is checked as a real one, and nothing is saved. The answer is what a guest would get.
// `draft`: the food and the gathering of the host's draft, when the run is of the draft's form (`EventTried`).
export async function sendPractice(reply: ReplyToSend, draft?: Pick<Event, "meal" | "gathering">): Promise<ReplyAnswer> {
  const { ok, body } = await post("/api/host/practice", draft ? { ...reply, ...draft } : reply);
  if (ok && body && isObject(body.reply) && Array.isArray(body.table)) return { saved: body as Saved };
  return refusal(body, NOT_SAVED);
}

// The reminder picture the host sends, made by the server for this tab's invitation: for every guest, or for one
// household that said Yes (`key`). The server's own words when it refuses one.
export const REMINDER_NOT_MADE = "The reminder picture did not load. Check your connection, then try again.";
export async function getReminder(key?: string): Promise<{ file: File } | { refused: string }> {
  try {
    const response = await fetch(`/api/host/reminder.gif${key === undefined ? "" : `?key=${encodeURIComponent(key)}`}`, {
      credentials: "same-origin",
      headers: tabHeader(),
    });
    if (!response.ok) {
      const said = ((await response.json().catch(() => null)) as Schemas["ErrorOut"] | null)?.error;
      return { refused: typeof said === "string" ? said : REMINDER_NOT_MADE };
    }
    return { file: new File([await response.blob()], "reminder.gif", { type: "image/gif" }) };
  } catch {
    return { refused: REMINDER_NOT_MADE };
  }
}

export async function deleteReply(key: string): Promise<HostAnswer> {
  const { ok, body } = await post("/api/host/delete", { key });
  return hostAnswer(ok, body);
}

export async function changeInvited(change: InvitedChange): Promise<HostAnswer> {
  const { ok, body } = await post("/api/host/invited", change);
  return hostAnswer(ok, body);
}

// How many people the host's own household is; null takes the number away.
export async function setOwnHousehold(headcount: number | null): Promise<HostAnswer> {
  const { ok, body } = await post("/api/host/own", { headcount });
  return hostAnswer(ok, body);
}

// The switch for the email about a reply. Turning it on sends a test email first.
export async function setEmail(on: boolean): Promise<HostAnswer> {
  const { ok, body } = await post("/api/host/email", { on });
  return hostAnswer(ok, body);
}

// The address of the host of one invitation for the email about a reply. Saving it sends one confirm email there;
// nothing else goes there until its owner confirms. The admin may only clear it.
export async function setReplyTo(address: string): Promise<HostAnswer> {
  const { ok, body } = await post("/api/host/reply-to", { address });
  return hostAnswer(ok, body);
}

export async function clearReplyTo(): Promise<HostAnswer> {
  const { ok, body } = await post("/api/host/reply-to/clear", {});
  return hostAnswer(ok, body);
}

// Send the host one test email. Nothing when it went; otherwise the reason, in the server's words.
export async function sendTestEmail(): Promise<string | null> {
  const { ok, body } = await post("/api/host/email/test", {});
  if (ok && body?.sent === true) return null;
  const said = (body as Schemas["RefusedOut"] | null)?.error;
  return typeof said === "string" ? said : NOT_SAVED;
}

export async function changeMenu(change: MenuChange): Promise<HostAnswer> {
  const { ok, body } = await post("/api/host/menu", change);
  return hostAnswer(ok, body);
}

export async function changeQuestions(change: QuestionsChange): Promise<HostAnswer> {
  const { ok, body } = await post("/api/host/questions", change);
  return hostAnswer(ok, body);
}

// The event as the Event panel's form holds it. A change names the fields that the host changed: the rest
// stay as they are on the server, so that a second tab with an older form puts no older words back.
export type EventRecord = Schemas["EventRecordOut"];
export type EventForm = Required<{ [Field in keyof Schemas["EventIn"]]: string }>;
export type EventChange = Partial<EventForm>;
// The draft of the event is saved (the answer has the host's view, and the card and the calendar links that are
// made from the event), or it is refused with the field of the form that the words are about ("picture" for the
// picture; none when they are about no field: the connection, or a page that is out of date).
export type EventSaved = { host: Host; event: Event; calendar: Calendar };
export type EventAnswer = EventSaved | { refused: string; field: string };

// A change to the draft of the event: the draft's changes before it, and the new one. Nothing is saved. The answer
// is the event as it would be, as the Event panel's form holds it and as a card says it, with the form, its mark, and
// the table as they would be (the food changes them); or a refusal.
export type EventTried = Pick<Schemas["EventTriedOut"], "record" | "event" | "asked" | "stamp" | "table">;
export type EventTryAnswer = EventTried | { refused: string; field: string };

// `signal`: a caller that stops waiting ends the request (host mode, when it brings a kept draft back).
export async function tryEvent(tried: EventChange, change: EventChange, signal?: AbortSignal): Promise<EventTryAnswer> {
  const { ok, body } = await post("/api/host/event/try", { tried, change }, signal);
  if (ok && body && isObject(body.record) && isObject(body.event) && Array.isArray(body.asked) && Array.isArray(body.table))
    return body as EventTried;
  const said = body as Partial<Schemas["EventRefusedOut"]> | null;
  return { refused: typeof said?.error === "string" ? said.error : NOT_SAVED, field: typeof said?.field === "string" ? said.field : "" };
}

// "Save changes": every change of the draft, and its picture: a chosen one with its framing, a new framing of the
// picture in use alone, or the built-in one again, or none when the picture does not change. The server saves all of
// them, or none.
export async function saveDraft(tried: EventChange, picture: Framed | "built-in" | null): Promise<EventAnswer> {
  const form = new FormData();
  form.append("changes", JSON.stringify(tried));
  if (picture === "built-in") form.append("built_in", "true");
  else if (picture) {
    if (picture.picture) form.append("picture", picture.picture, "picture.jpg");
    form.append("framing", JSON.stringify(picture.framing));
  }
  try {
    // The browser names the form's own kind of content, with its boundary: no header is set here.
    const response = await fetch("/api/host/event/use", {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json", ...tabHeader() },
      body: form,
    });
    const body = await response.json().catch(() => null);
    if (response.ok && body && isObject(body.host) && isObject(body.event) && isObject(body.calendar))
      return { host: body.host as Host, event: body.event as Event, calendar: body.calendar as Calendar };
    const said = body as Partial<Schemas["EventRefusedOut"]> | null;
    return { refused: typeof said?.error === "string" ? said.error : NOT_SAVED, field: typeof said?.field === "string" ? said.field : "" };
  } catch {
    return { refused: NOT_SAVED, field: "" };
  }
}

// The host keeps the dates a new invitation started with, so that its guest link can open.
export async function keepDates(): Promise<HostAnswer> {
  const { ok, body } = await post("/api/host/dates", {});
  return hostAnswer(ok, body);
}

// The towns whose name starts with what the host typed, for the flight's place: up to 8, none for fewer than 3
// letters. Null when the list did not come.
export type TownFound = Schemas["TownFoundOut"];
// What the host typed goes in the request's body, never in its address: an address can be kept in a log.
export async function searchTowns(typed: string): Promise<TownFound[] | null> {
  const { ok, body } = await post("/api/host/towns", { typed });
  return ok && Array.isArray(body) ? (body as unknown as TownFound[]) : null;
}

// The flight's pictures of the saved town: the server fetches them once for each town, and keeps them.
export const MAP_NOT_FETCHED = "The map pictures could not be fetched. Try again later.";
export async function fetchMap(): Promise<HostRead> {
  const { ok, status, body } = await post("/api/host/map", {});
  if (ok && body && "host" in body) return { host: body.host as Host };
  const said = (body as Schemas["ErrorOut"] | null)?.error;
  return { refused: typeof said === "string" ? said : MAP_NOT_FETCHED, stale: status === 409 };
}

export async function leaveHost(): Promise<boolean> {
  return (await post("/api/host/leave", {})).ok;
}

export type InvitationRow = Schemas["InvitationRowOut"];
// One hidden invitation, under Hidden on the admin's list.
export type HiddenRow = Schemas["HiddenRowOut"];
export type ThemeStart = Schemas["ThemeStartOut"];
export type Invitations = Schemas["InvitationsOut"];

export async function getInvitations(): Promise<Invitations | { refused: string }> {
  try {
    const response = await fetch("/api/host/invitations", { credentials: "same-origin", headers: { Accept: "application/json" } });
    const body = (await response.json().catch(() => null)) as Partial<Invitations> | null;
    if (response.ok && Array.isArray(body?.invitations) && Array.isArray(body?.suggestions)) return withHidden(body as Invitations);
  } catch {
    return { refused: HOST_NOT_LOADED };
  }
  return { refused: HOST_NOT_LOADED };
}

const withHidden = (body: Invitations): Invitations => ({ ...body, hidden: Array.isArray(body.hidden) ? body.hidden : [] });

// Hide one invitation, bring a hidden one back, or delete a hidden one for good by its typed name. Each answer is the
// list as it is now, or why not.
async function changeList(path: string, body: unknown): Promise<Invitations | { refused: string }> {
  const { ok, body: got } = await post(path, body);
  if (ok && Array.isArray(got?.invitations) && Array.isArray(got?.suggestions)) return withHidden(got as unknown as Invitations);
  const said = (got as Schemas["ErrorOut"] | null)?.error;
  return { refused: typeof said === "string" ? said : NOT_SAVED };
}

export const hideInvitation = (id: number) => changeList("/api/host/invitations/hide", { id });
export const showInvitation = (id: number) => changeList("/api/host/invitations/show", { id });
export const deleteInvitation = (id: number, name: string) => changeList("/api/host/invitations/delete", { id, name });

export async function selectInvitation(id: number): Promise<HostAnswer> {
  const { ok, body } = await post("/api/host/select", { id });
  if (ok && body && Array.isArray((body as Partial<Host>).households)) return { host: body as unknown as Host };
  const said = (body as Schemas["ErrorOut"] | null)?.error;
  return { refused: typeof said === "string" ? said : NOT_SAVED };
}

// Host mode's way to the admin's list, and the practice page's: it saves nothing of the practice.
export async function deselectInvitation(): Promise<{ invitations: InvitationRow[] } | { refused: string }> {
  const { ok, body } = await toServer("/api/host/deselect", {});
  const rows = body?.invitations;
  if (ok && Array.isArray(rows)) return { invitations: rows as InvitationRow[] };
  return { refused: NOT_SAVED };
}

export async function createInvitation(
  body: { from: "copy"; id: number } | { from: "theme"; group: string; keys: string[] } | { from: "no food" },
): Promise<{ host: Host } | { refused: string }> {
  const { ok, body: got } = await post("/api/host/invitations", body);
  if (ok && got && isObject(got.host)) return { host: got.host as Host };
  const said = (got as Schemas["ErrorOut"] | null)?.error;
  return { refused: typeof said === "string" ? said : NOT_SAVED };
}

// A short note for the maker. Who and version are set on the server; the page only sends the text and context.
export const FEEDBACK_NOT_SAVED = "Something went wrong. Please try again.";
export const FEEDBACK_MAX = 1000;
export type FeedbackAnswer = { note: FeedbackNote } | { refused: string };

export async function sendFeedback(sent: FeedbackIn): Promise<FeedbackAnswer> {
  const { ok, body } = await post("/api/feedback", sent);
  if (ok && body && isObject(body.note)) return { note: body.note as FeedbackNote };
  const said = (body as Schemas["ErrorOut"] | null)?.error;
  return { refused: typeof said === "string" ? said : FEEDBACK_NOT_SAVED };
}

// One invitation's own host link, for the admin to send to that invitation's host. `fresh`: a new link, and the old one
// stops at once. Else the link it has, made now when it has none.
export async function hostLink(id: number, fresh = false): Promise<{ link: string } | { refused: string }> {
  const { ok, body } = await post(fresh ? "/api/host/host-link/new" : "/api/host/host-link", { id });
  if (ok && typeof body?.link === "string") return { link: body.link };
  const said = (body as Schemas["ErrorOut"] | null)?.error;
  return { refused: typeof said === "string" ? said : NOT_SAVED };
}

// This browser's own Your invitations: the invitations it opened by their links, a guest's and a host's. The list is
// the browser's, and no tab's: its page holds no tab's invitation, so `post` names none.
export const OPENED_NOT_LOADED = "Your invitations did not load. Check your connection, then try again.";

async function opened(answer: Promise<{ ok: boolean; body: Record<string, unknown> | null }>, otherwise: string) {
  const { ok, body } = await answer;
  if (ok && Array.isArray(body?.invitations)) return { invitations: body.invitations as OpenedRow[] };
  const said = (body as Schemas["ErrorOut"] | null)?.error;
  return { refused: typeof said === "string" ? said : otherwise };
}

export async function getYourInvitations(): Promise<{ invitations: OpenedRow[] } | { refused: string }> {
  const read = fetch("/api/invitations", { credentials: "same-origin", headers: { Accept: "application/json" } }).then(
    async (response) => ({ ok: response.ok, body: await response.json().catch(() => null) }),
    () => ({ ok: false, body: null }),
  );
  return opened(read, OPENED_NOT_LOADED);
}

export async function removeYourInvitation(id: number): Promise<{ invitations: OpenedRow[] } | { refused: string }> {
  return opened(post("/api/invitations/remove", { id }), NOT_SAVED);
}

// The page then loads again, on the bare address, which opens this one: in host mode when `hosting`.
export async function openYourInvitation(id: number): Promise<{ opened: number; hosting: boolean } | { refused: string }> {
  const { ok, body } = await post("/api/invitations/open", { id });
  if (ok && typeof body?.opened === "number") return { opened: body.opened, hosting: body.hosting === true };
  const said = (body as Schemas["ErrorOut"] | null)?.error;
  return { refused: typeof said === "string" ? said : NOT_SAVED };
}
