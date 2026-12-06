import { afterEach, expect, test } from "bun:test";
import { changeMenu, getHost, holdTabEvent, saveDraft, sendAnswers, sendFeedback, sendHostReply, sendPractice, sendReply } from "./client";

// The server's answer, as the browser gives it. `null`: no answer at all (no connection).
const real = globalThis.fetch;
function answers(status: number | null, body?: unknown) {
  globalThis.fetch = (async () => {
    if (status === null) throw new TypeError("Failed to fetch");
    return new Response(body === undefined ? "not json" : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
}
afterEach(() => {
  globalThis.fetch = real;
  holdTabEvent(null);
});
const REPLY = { coming: false, household: "Birch", stamp: "made-up-mark" };
const SAVED = {
  reply: { household: "Birch", coming: false },
  table: [],
  event: { name: "Harvest Supper" },
  calendar: { google: "made-up" },
};

test("a reply that the server keeps is saved; every other end is a reply not saved, with the server's number", async () => {
  answers(200, SAVED);
  expect(await sendReply(REPLY)).toEqual({ saved: SAVED } as never);
  // Refused by the server, with its words and its number.
  answers(409, { error: "Salad is already taken by the Rowan family." });
  expect(await sendReply(REPLY)).toMatchObject({ refused: "Salad is already taken by the Rowan family.", status: 409 });
  // No answer at all: the number is 0.
  answers(null);
  expect(await sendReply(REPLY)).toMatchObject({ status: 0 });
  // The server failed, and said nothing that can be read.
  answers(500);
  expect(await sendReply(REPLY)).toMatchObject({ status: 500 });
});

test("an answer of 200 that does not hold the reply is a reply not saved, not a saved one", async () => {
  for (const body of [
    { reply: null, table: [] },
    { reply: "saved", table: [] },
    { reply: { household: "Birch" } },
    // The answer of a server from before a saved reply held the event as it is now.
    { reply: { household: "Birch" }, table: [] },
    {},
    null,
  ]) {
    answers(200, body);
    const got = await sendReply(REPLY);
    expect("saved" in got, JSON.stringify(body)).toBe(false);
    expect(got).toMatchObject({ status: 200 });
  }
  for (const body of [{ reply: null }, { reply: 1 }, {}]) {
    answers(200, body);
    const got = await sendAnswers({ "q-stay": "no" }, "made-up-mark");
    expect("reply" in got, JSON.stringify(body)).toBe(false);
    expect(got).toMatchObject({ status: 200 });
  }
  answers(200, { reply: { household: "Birch", answers: { "q-stay": "no" } } });
  expect(await sendAnswers({ "q-stay": "no" }, "made-up-mark")).toEqual({
    reply: { household: "Birch", answers: { "q-stay": "no" } },
  } as never);
});

test("a refusal about one question names it, whoever sends the reply: a guest, the host for a family, a practice run", async () => {
  answers(400, { error: "Please type a number of people from 1 to 99.", field: "headcount" });
  for (const send of [sendReply, sendPractice, sendHostReply])
    expect(await send(REPLY)).toMatchObject({ refused: "Please type a number of people from 1 to 99.", field: "headcount" });
  // About no one question: no field.
  answers(400, { error: "The reply was not understood. Please reload the page, then try again." });
  expect((await sendReply(REPLY)) as { field?: string }).toMatchObject({ field: undefined });
});

test("a tab names the invitation it holds on every change, the draft's form too, and on the host's data", async () => {
  const headers: (string | null)[] = [];
  const asking = async (_: unknown, init?: RequestInit) => {
    headers.push(new Headers(init?.headers).get("X-Hosting-Event"));
    return new Response("{}", { status: 200 });
  };
  globalThis.fetch = asking as unknown as typeof fetch;
  await getHost();
  expect(headers).toEqual([null]);
  holdTabEvent(12);
  await getHost();
  await changeMenu({ change: "add", label: "Pie" });
  await sendReply(REPLY);
  await saveDraft({ name: "Supper" }, null);
  expect(headers).toEqual([null, "12", "12", "12", "12"]);
});

test("a tab that another tab moved the selection under gets the server's words", async () => {
  answers(409, { error: "This tab was showing Christmas." });
  expect(await getHost()).toEqual({ refused: "This tab was showing Christmas.", stale: true });
  expect(await changeMenu({ change: "add", label: "Pie" })).toEqual({ refused: "This tab was showing Christmas." });
  expect(await saveDraft({ name: "Supper" }, null)).toEqual({ refused: "This tab was showing Christmas.", field: "" });
});

const GENERIC = "This page is out of date. Nothing was changed. Open the link you were sent, then try again.";
const SAYS_NAME =
  "This page shows Winter Tea, but another invitation was opened in this browser after it. Nothing was changed. Open your link to Winter Tea, then try again.";

test("a guest's tab whose invitation is no longer the browser's says the invitation it shows, on each write", async () => {
  holdTabEvent(7, "Winter Tea");
  answers(409, { error: GENERIC, stale: true });
  expect(await sendReply(REPLY)).toMatchObject({ refused: SAYS_NAME, status: 409 });
  expect(await sendAnswers({}, "mark")).toMatchObject({ refused: SAYS_NAME, status: 409 });
  expect(await sendFeedback({ text: "A note", size: "phone" })).toEqual({ refused: SAYS_NAME });
});

test("a guest's other refusals keep the server's words, and a page with no name to say keeps them too", async () => {
  holdTabEvent(7, "Winter Tea");
  answers(409, { error: "The questions have just changed." });
  expect(await sendReply(REPLY)).toMatchObject({ refused: "The questions have just changed." });
  holdTabEvent(7, "  ");
  answers(409, { error: GENERIC, stale: true });
  expect(await sendReply(REPLY)).toMatchObject({ refused: GENERIC });
});
