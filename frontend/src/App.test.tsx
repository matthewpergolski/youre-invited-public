import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "./App";
import { aHost, anInvite, aReply, hostSeat, seat, supper } from "./made-up";
import { aLookByTimeOfDay, BY_TIME_OF_DAY, cornerShown } from "./themes/made-up-look";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  localStorage.clear();
});

// The server's answers, by address. Each call is kept: its address, and what was sent.
function server(answers: Record<string, [number, unknown]>) {
  const calls: { path: string; sent: unknown }[] = [];
  globalThis.fetch = mock(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    calls.push({ path, sent: init?.body ? JSON.parse(String(init.body)) : undefined });
    const [status, body] = answers[path] ?? [404, {}];
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  }) as unknown as typeof fetch;
  return calls;
}
const name = () => screen.getByRole("heading", { level: 1 }).textContent;

test("the page asks for the invitation once and shows the event's card with the reply form", async () => {
  const calls = server({ "/api/invite": [200, anInvite()] });
  render(<App />);
  await waitFor(() => expect(name()).toBe("Harvest Supper"));
  expect(calls.map((call) => call.path)).toEqual(["/api/invite"]);
  expect(screen.getByText("Can you make it?")).toBeTruthy();
  expect(screen.queryByText("Thank you")).toBeNull();
});

test("before the answer comes, the page shows no event and no error", () => {
  globalThis.fetch = mock(() => new Promise<Response>(() => {})) as unknown as typeof fetch;
  const { container } = render(<App />);
  expect(container.querySelector("h1")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("when the server says the invitation is locked, the page says so in the server's words", async () => {
  server({ "/api/invite": [403, { error: "This invitation opens from its link." }] });
  render(<App />);
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("This invitation opens from its link."));
  expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
});

test("when the request fails, the page says that it could not load, and how to try again", async () => {
  globalThis.fetch = mock(async () => {
    throw new TypeError("network down");
  }) as unknown as typeof fetch;
  render(<App />);
  await waitFor(() =>
    expect(screen.getByRole("alert").textContent).toBe("The invitation did not load. Check your connection, then open the link again."),
  );
});

test("an answer that is not the invitation is not shown as one", async () => {
  server({ "/api/invite": [200, { event: anInvite().event }] });
  render(<App />);
  await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
  expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
});

test("a reply is sent to the server, and the thanks takes the form's place with the table as it is now", async () => {
  const mine = seat("Rowan", "Karl", [["salad", "Salad"]], true);
  const calls = server({
    "/api/invite": [200, anInvite()],
    "/api/reply": [
      200,
      {
        reply: aReply({ household: "Rowan", coming: false, headcount: 0, names: null, dishes: [] }),
        table: [hostSeat, mine],
        event: anInvite().event,
        calendar: anInvite().calendar,
      },
    ],
  });
  render(<App />);
  await waitFor(() => expect(name()).toBe("Harvest Supper"));
  fireEvent.click(screen.getByLabelText("No"));
  fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Rowan" } });
  fireEvent.click(screen.getByRole("button", { name: "Reply" }));
  await waitFor(() => expect(screen.getByText("Thank you")).toBeTruthy());
  expect(calls[1]).toEqual({ path: "/api/reply", sent: { coming: false, household: "Rowan", stamp: "made-up-mark" } });
  expect(document.getElementById("thanks-line")?.textContent).toBe("We received your reply. We'll miss you this year.");
  expect(screen.queryByText("Can you make it?")).toBeNull();
});

test("a browser that has replied sees the thanks at once, can open the form to change the reply, and can keep it", async () => {
  const mine = seat("Birch", "Karl and Ute", [["salad", "Salad"]], true);
  server({ "/api/invite": [200, anInvite({ reply: aReply(), table: [hostSeat, mine] })] });
  render(<App />);
  await waitFor(() => expect(screen.getByText("Thank you")).toBeTruthy());
  expect(document.getElementById("thanks-line")?.textContent).toBe("We have you down. Looking forward to Harvest Supper.");
  expect(screen.getByRole("list", { name: "Your reply" }).textContent).toBe("The Birch family · 2 comingKarl and UteBringing: Salad");
  expect(screen.getAllByRole("button", { name: /Show who is coming/ }).length).toBe(3);

  fireEvent.click(screen.getByRole("button", { name: "Change your reply" }));
  expect((screen.getByLabelText("Last name") as HTMLInputElement).value).toBe("Birch");
  expect(screen.queryByText("Thank you")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Keep my reply as it is" }));
  expect(screen.getByText("Thank you")).toBeTruthy();
});

test("a guest's page has the event's theme: its colours, and its mascots by the thanks and the maker's line", async () => {
  const mine = seat("Birch", "Karl and Ute", [["salad", "Salad"]], true);
  const icon = document.createElement("link");
  icon.rel = "icon";
  icon.href = "data:image/svg+xml,turkey";
  document.head.append(icon);
  server({ "/api/invite": [200, anInvite({ event: { ...supper, theme: "christmas-santa" }, reply: aReply(), table: [hostSeat, mine] })] });
  render(<App />);
  await waitFor(() => expect(screen.getByText("Thank you")).toBeTruthy());
  expect(document.documentElement.dataset.occasion).toBe("christmas");
  expect(decodeURIComponent(icon.href)).toContain("🎅");
  const says = [...document.querySelectorAll(".mini-turkey .speech")].map((one) => one.textContent);
  expect(says).toEqual(["Ho! Ho! Ho!", "Merry Christmas!", "Let it snow!"]);
});

test("a guest's page in the angel's theme has the small angel and the star, and the colours go when the page does", async () => {
  const mine = seat("Birch", "Karl and Ute", [["salad", "Salad"]], true);
  server({ "/api/invite": [200, anInvite({ event: { ...supper, theme: "christmas-angel" }, reply: aReply(), table: [hostSeat, mine] })] });
  const { unmount } = render(<App />);
  await waitFor(() => expect(screen.getByText("Thank you")).toBeTruthy());
  const says = [...document.querySelectorAll(".mini-turkey .speech")].map((one) => one.textContent);
  expect(says).toEqual(["Glory!", "Glory!", "Peace on earth"]);
  unmount();
  expect(document.documentElement.dataset.occasion).toBeUndefined();
});

test("before the invitation answers, the page wears the theme the server drew into it", () => {
  document.documentElement.dataset.eventTheme = "christmas-santa";
  globalThis.fetch = mock(() => new Promise<Response>(() => {})) as unknown as typeof fetch;
  render(<App />);
  delete document.documentElement.dataset.eventTheme;
  expect(document.documentElement.dataset.occasion).toBe("christmas");
  expect(document.querySelector(".strutter")?.classList.contains("wide")).toBe(true);
});

// Every corner the page shows while it runs, in order: a corner that flips shows up here.
function cornersSeen() {
  const seen = [cornerShown()];
  const watch = new MutationObserver(() => {
    if (seen.at(-1) !== cornerShown()) seen.push(cornerShown());
  });
  watch.observe(document.body, { subtree: true, childList: true, attributes: true });
  return { seen, stop: () => watch.disconnect() };
}
const asJson = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

test("before the invitation answers, the page draws the corner of the time of day the server drew into it, and keeps it", async () => {
  const { leave } = await aLookByTimeOfDay();
  const root = document.documentElement.dataset;
  try {
    Object.assign(root, { eventTheme: BY_TIME_OF_DAY, timeOfDay: "evening" });
    let answer = (_: Response) => {};
    globalThis.fetch = mock(() => new Promise<Response>((resolve) => (answer = resolve))) as unknown as typeof fetch;
    const corners = cornersSeen();
    render(<App />);
    expect(cornerShown()).toBe("evening");
    answer(asJson(anInvite({ event: { ...supper, theme: BY_TIME_OF_DAY, time_of_day: "evening" } })));
    await waitFor(() => expect(name()).toBe("Harvest Supper"));
    corners.stop();
    expect(corners.seen).toEqual([null, "evening"]);
  } finally {
    delete root.eventTheme;
    delete root.timeOfDay;
    leave();
  }
});

test("a page whose root names no time of day, from before, draws the look's own corner, then the invitation's", async () => {
  const { leave } = await aLookByTimeOfDay();
  try {
    document.documentElement.dataset.eventTheme = BY_TIME_OF_DAY;
    server({ "/api/invite": [200, anInvite({ event: { ...supper, theme: BY_TIME_OF_DAY, time_of_day: "evening" } })] });
    render(<App />);
    expect(cornerShown()).toBe("day");
    await waitFor(() => expect(name()).toBe("Harvest Supper"));
    expect(cornerShown()).toBe("evening");
  } finally {
    delete document.documentElement.dataset.eventTheme;
    leave();
  }
});

test("the host's page draws the draft's time of day before the save, and Discard draws the saved one again", async () => {
  const { leave } = await aLookByTimeOfDay();
  try {
    const event = { ...supper, theme: BY_TIME_OF_DAY, time_of_day: "evening" as const };
    const record = { ...aHost().event, theme: BY_TIME_OF_DAY };
    // The server's try: the draft moves the start to 1 pm, which is day.
    const tried = {
      record: { ...record, name: "Autumn Feast", time: "13:00" },
      event: { ...event, name: "Autumn Feast", time_of_day: "day" },
    };
    server({
      "/api/invite": [200, anInvite({ host: true, event })],
      "/api/host": [200, aHost({ event: record })],
      "/api/host/event/try": [200, { ...tried, asked: aHost().asked, stamp: aHost().stamp, table: aHost().table }],
    });
    render(<App />);
    await waitFor(() => expect(screen.getByText("Host mode")).toBeTruthy());
    await waitFor(() => expect(cornerShown()).toBe("evening"));
    fireEvent.click(screen.getByRole("button", { name: "Event" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: /^Name/ }));
    const box = await screen.findByLabelText("Name");
    fireEvent.change(box, { target: { value: "Autumn Feast" } });
    fireEvent.blur(box);
    await waitFor(() => expect(name()).toBe("Autumn Feast"));
    // The name and the time of day come together in the try's answer; the corner follows one effect later
    // (HostMode passes the draft's time to App through onTheme), so wait for it.
    await waitFor(() => expect(cornerShown()).toBe("day"));
    fireEvent.click(screen.getByRole("button", { name: "Event" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    await waitFor(() => expect(name()).toBe("Harvest Supper"));
    expect(cornerShown()).toBe("evening");
  } finally {
    leave();
  }
});

// What the walker at the foot of the page says on its first pass.
const walkerSays = () => document.querySelector(".strutter .speech")?.textContent;

test("on a friends' get-together for one person, the walker says Saved you a seat!; for friends, Room for one more!", async () => {
  for (const [gathering, says] of [
    ["one", "Saved you a seat!"],
    ["friends", "Room for one more!"],
  ] as const) {
    server({ "/api/invite": [200, anInvite({ event: { ...supper, theme: "get-together", gathering } })] });
    const { unmount } = render(<App />);
    await waitFor(() => expect(walkerSays()).toBe(says));
    unmount();
  }
});

// Each line the walker says while the page runs, in order: words that change mid-walk show up here.
function wordsSaid() {
  const said: string[] = [];
  const watch = new MutationObserver(() => {
    const now = walkerSays();
    if (now && said.at(-1) !== now) said.push(now);
  });
  watch.observe(document.body, { subtree: true, childList: true, characterData: true });
  return { said, stop: () => watch.disconnect() };
}

test("before the invitation answers, the walker says the words of the gathering the server drew into the root, and keeps them", async () => {
  const root = document.documentElement.dataset;
  try {
    Object.assign(root, { eventTheme: "get-together", gathering: "one" });
    let answer = (_: Response) => {};
    globalThis.fetch = mock(() => new Promise<Response>((resolve) => (answer = resolve))) as unknown as typeof fetch;
    const words = wordsSaid();
    render(<App />);
    await waitFor(() => expect(walkerSays()).toBe("Saved you a seat!"));
    answer(asJson(anInvite({ event: { ...supper, theme: "get-together", gathering: "one" } })));
    await waitFor(() => expect(name()).toBe("Harvest Supper"));
    words.stop();
    expect(words.said).toEqual(["Saved you a seat!"]);
  } finally {
    delete root.eventTheme;
    delete root.gathering;
  }
});

test("a root that names no gathering, or a word that is none, gives the look's words for a group until the invitation answers", async () => {
  const root = document.documentElement.dataset;
  try {
    for (const drawn of [undefined, "couples"]) {
      Object.assign(root, { eventTheme: "get-together", gathering: drawn });
      if (drawn === undefined) delete root.gathering;
      globalThis.fetch = mock(() => new Promise<Response>(() => {})) as unknown as typeof fetch;
      const { unmount } = render(<App />);
      await waitFor(() => expect(walkerSays()).toBe("Room for one more!"));
      unmount();
    }
  } finally {
    delete root.eventTheme;
    delete root.gathering;
  }
});

test("the host's page has the walker say the draft's words for one person before the save, and Discard brings the saved ones back", async () => {
  const event = { ...supper, theme: "get-together" };
  const record = { ...aHost().event, theme: "get-together" };
  server({
    "/api/invite": [200, anInvite({ host: true, event })],
    "/api/host": [200, aHost({ event: record })],
    "/api/host/event/try": [
      200,
      {
        record: { ...record, gathering: "one" },
        event: { ...event, gathering: "one" },
        asked: aHost().asked,
        stamp: aHost().stamp,
        table: aHost().table,
      },
    ],
  });
  render(<App />);
  // A failure before Discard leaves the draft kept in the tab, which the next host test would bring back: forget it here.
  try {
    await waitFor(() => expect(screen.getByText("Host mode")).toBeTruthy());
    await waitFor(() => expect(walkerSays()).toBe("Room for one more!"));
    fireEvent.click(screen.getByRole("button", { name: "Event" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: /^Who's invited/ }));
    fireEvent.change(await screen.findByLabelText("Who's invited"), { target: { value: "one" } });
    await waitFor(() => expect(walkerSays()).toBe("Saved you a seat!"));
    fireEvent.click(screen.getByRole("button", { name: "Event" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    await waitFor(() => expect(walkerSays()).toBe("Room for one more!"));
  } finally {
    cleanup();
    sessionStorage.clear();
  }
});

test("the list keeps its envelope and no colours when the invitation cannot be asked for", async () => {
  document.head.querySelector('link[rel="icon"]')?.remove();
  const icon = document.head.appendChild(document.createElement("link"));
  icon.rel = "icon";
  globalThis.fetch = mock(() => Promise.reject(new TypeError("no network"))) as unknown as typeof fetch;
  render(<App />);
  await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
  const worn = [document.documentElement.dataset.occasion, decodeURIComponent(icon.href).includes("\u2709")];
  icon.remove();
  expect(worn).toEqual([undefined, true]);
});

test("a page that is refused names no event, also after the server drew a theme into it", async () => {
  document.documentElement.dataset.eventTheme = "christmas-angel";
  server({ "/api/invite": [403, { error: "This invitation opens from its link." }] });
  render(<App />);
  delete document.documentElement.dataset.eventTheme;
  await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
  // It names no event, and wears none: no occasion, and no mascot or shower.
  expect(document.documentElement.dataset.occasion).toBeUndefined();
  expect(document.querySelector(".scene")).toBeNull();
});

test("a guest's page in Thanksgiving's theme has Thanksgiving's colours and turkeys", async () => {
  document.documentElement.dataset.occasion = "christmas";
  server({ "/api/invite": [200, anInvite()] });
  render(<App />);
  await waitFor(() => expect(name()).toBe("Harvest Supper"));
  expect(document.documentElement.dataset.occasion).toBe("thanksgiving");
  const says = [...document.querySelectorAll(".mini-turkey .speech")].map((one) => one.textContent);
  expect(says).toEqual(["Goble! Goble!", "gobble gobble"]);
});

test("when another household was first to a dish, the form shows the server's words and the table as it is now", async () => {
  const birch = seat("Birch", "Karl", [["salad", "Salad"]]);
  server({
    "/api/invite": [
      200,
      anInvite({
        reply: aReply({ household: "Rowan", dishes: ["rolls"] }),
        table: [hostSeat, seat("Rowan", "Tom", [["rolls", "Rolls and butter"]], true)],
      }),
    ],
    "/api/reply": [409, { error: "Salad is already taken by the Birch family. Please pick something else.", table: [hostSeat, birch] }],
  });
  render(<App />);
  await waitFor(() => expect(screen.getByText("Thank you")).toBeTruthy());
  fireEvent.click(screen.getByRole("button", { name: "Change your reply" }));
  fireEvent.click(screen.getByLabelText(/Salad/));
  fireEvent.click(screen.getByRole("button", { name: "Reply" }));
  await waitFor(() =>
    expect(document.querySelector(".error")?.textContent).toBe("Salad is already taken by the Birch family. Please pick something else."),
  );
  expect((screen.getByLabelText(/Salad/) as HTMLInputElement).disabled).toBe(true);
  expect(screen.queryByText("Thank you")).toBeNull();
});

test("when a reply gets no answer that can be read, the form says to try again", async () => {
  server({ "/api/invite": [200, anInvite()], "/api/reply": [500, "boom"] });
  render(<App />);
  await waitFor(() => expect(name()).toBe("Harvest Supper"));
  fireEvent.click(screen.getByLabelText("No"));
  fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Rowan" } });
  fireEvent.click(screen.getByRole("button", { name: "Reply" }));
  await waitFor(() => expect(document.querySelector(".error")?.textContent).toBe("Something went wrong. Please try again."));
});

test("the host link opens on the list, and choosing an invitation opens its panels", async () => {
  const row = {
    id: 7,
    name: "Harvest Supper",
    day: "Friday, October 3, 2031, at 6 pm Central",
    theme: "thanksgiving",
    open: true,
    ready: true,
    share: null,
    replied: 0,
    people: 0,
    not_coming: 0,
    no_number: 0,
    still_to_reply: 0,
  };
  const went = spyOn(window.location, "assign").mockImplementation(() => {});
  const calls: { path: string; sent: unknown }[] = [];
  globalThis.fetch = mock(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    const sent = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ path, sent });
    if (path === "/api/invite") return new Response(null, { status: 204 });
    if (path === "/api/host/invitations") return new Response(JSON.stringify({ invitations: [row], suggestions: [] }), { status: 200 });
    if (path === "/api/host/select") return new Response(JSON.stringify(aHost({ id: 7 })), { status: 200 });
    return new Response("{}", { status: 404 });
  }) as unknown as typeof fetch;
  render(<App />);
  await waitFor(() => expect(screen.getByRole("heading", { name: "Your invitations" })).toBeTruthy());
  // The heading comes first; the tiles follow when the list has answered, each in its look's picture.
  const tile = await screen.findByRole("button", { name: /^Harvest Supper/ });
  expect(tile.querySelector("img")?.getAttribute("src")).toBe("/preview/thanksgiving.png");
  expect(screen.getByText("Open")).toBeTruthy();
  expect(screen.queryByText("Host mode")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /^Harvest Supper/ }));
  await waitFor(() => expect(went).toHaveBeenCalledWith("/"));
  expect(calls.some((call) => call.path === "/api/host/select" && (call.sent as { id: number }).id === 7)).toBe(true);
  went.mockRestore();
});

test("the host's browser gets host mode, and asks for the host's data; a guest's browser never asks for it", async () => {
  const calls = server({ "/api/invite": [200, anInvite({ host: true })], "/api/host": [200, aHost()] });
  render(<App />);
  await waitFor(() => expect(screen.getByText("Host mode")).toBeTruthy());
  expect(calls.map((call) => call.path)).toEqual(["/api/invite", "/api/host"]);
  expect(screen.queryByText("Can you make it?")).toBeNull();
});

test("a guest whose browser holds two or more invitations gets a link to Your invitations, the card's first line", async () => {
  server({ "/api/invite": [200, anInvite({ opened: 3 })] });
  render(<App />);
  const link = await screen.findByRole("link", { name: "Your invitations" });
  expect(link.getAttribute("href")).toBe("/invitations");
  expect(document.querySelector("section.card > :first-child")?.contains(link)).toBe(true);
});

test("a guest with one invitation gets no link to Your invitations", async () => {
  server({ "/api/invite": [200, anInvite({ opened: 1 })] });
  const { unmount } = render(<App />);
  await waitFor(() => expect(name()).toBe("Harvest Supper"));
  expect(screen.queryByRole("link", { name: /Your invitations/ })).toBeNull();
  unmount();
});

test("a guest of an invitation for one person replies by name, with no number and no names, and a No is told Maybe another time", async () => {
  const one = anInvite({
    event: { ...supper, gathering: "one" },
    questions: anInvite().questions.filter((q) => !["headcount", "names"].includes(q.key)),
  });
  const calls = server({
    "/api/invite": [200, one],
    "/api/reply": [
      200,
      {
        reply: aReply({ household: "Rowan", coming: false, headcount: 0, names: null, dishes: [] }),
        table: [hostSeat],
        event: one.event,
        calendar: one.calendar,
      },
    ],
  });
  render(<App />);
  await waitFor(() => expect(name()).toBe("Harvest Supper"));
  fireEvent.click(screen.getByLabelText("No"));
  fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Rowan" } });
  fireEvent.click(screen.getByRole("button", { name: "Reply" }));
  await waitFor(() => expect(screen.getByText("Thank you")).toBeTruthy());
  expect(calls[1].sent).toEqual({ coming: false, household: "Rowan", stamp: "made-up-mark" });
  expect(document.getElementById("thanks-line")?.textContent).toBe("We received your reply. Maybe another time.");
});
