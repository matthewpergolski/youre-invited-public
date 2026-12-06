import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { OpenedRow } from "../api/client";
import { YourInvitations } from "./YourInvitations";

const realFetch = globalThis.fetch;
let went: ReturnType<typeof spyOn<Location, "assign">>;
beforeEach(() => {
  went = spyOn(window.location, "assign").mockImplementation(() => {});
});
afterEach(() => {
  globalThis.fetch = realFetch;
  went.mockRestore();
});

const HARVEST: OpenedRow = {
  id: 4,
  name: "Harvest Supper",
  day: "Friday, October 3, 2031, at 6 pm Central",
  theme: "thanksgiving",
  over: false,
  hosted: false,
  reply: { coming: true, headcount: 3 },
};
const WINTER: OpenedRow = {
  id: 7,
  name: "Winter Tea",
  day: "Wednesday, December 24, 2031, at 5 pm Central",
  theme: "christmas-santa",
  over: false,
  hosted: false,
  reply: { coming: false, headcount: 0 },
};
const SPRING: OpenedRow = {
  id: 9,
  name: "Spring Picnic",
  day: "Sunday, April 6, 2031, at noon Central",
  theme: "easter-spring",
  over: true,
  hosted: false,
  reply: null,
};
// An invitation this browser hosts, by its own host link: the server ties it to no reply.
const BRUNCH: OpenedRow = {
  id: 11,
  name: "Birthday Brunch",
  day: "Saturday, March 1, 2031, at 10 am Central",
  theme: "birthday",
  over: false,
  hosted: true,
  reply: null,
};

// The server's answers, by address; each call is kept, with what was sent.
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
const tile = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}`) });
// Earlier starts folded: its button says how many are in it.
const openEarlier = (count: number) => fireEvent.click(screen.getByRole("button", { name: `Earlier (${count})` }));

test("each tile shows its invitation's picture, name, day, and this browser's reply", async () => {
  server({ "/api/invitations": [200, { invitations: [HARVEST, WINTER, SPRING] }] });
  const { container } = render(<YourInvitations />);
  await screen.findByText("Harvest Supper");
  openEarlier(1);
  expect(tile("Harvest Supper").textContent).toContain("You replied: coming (3)");
  expect(tile("Winter Tea").textContent).toContain("You can't make it");
  expect(tile("Spring Picnic").textContent).toContain("Not replied yet");
  expect(tile("Spring Picnic").textContent).toContain("Over");
  expect(tile("Harvest Supper").textContent).not.toContain("Over");
  expect([...container.querySelectorAll("img")].map((picture) => picture.getAttribute("src"))).toEqual([
    "/preview/thanksgiving.png",
    "/preview/christmas-santa.png",
    "/preview/easter-spring.png",
  ]);
});

// headcount 0 on a Yes is the server's sign for "no number": the host asked none, or the box was left empty.
test("a Yes that gave no number of people says coming, with no count of 0", async () => {
  server({ "/api/invitations": [200, { invitations: [{ ...HARVEST, reply: { coming: true, headcount: 0 } }] }] });
  render(<YourInvitations />);
  await screen.findByText("Harvest Supper");
  expect(tile("Harvest Supper").textContent).toContain("You replied: coming");
  expect(tile("Harvest Supper").textContent).not.toContain("(0)");
});

test("a tile of a look this page does not know shows the plain link picture, as the server's card does", async () => {
  server({ "/api/invitations": [200, { invitations: [{ ...HARVEST, theme: "no-such-look" }] }] });
  const { container } = render(<YourInvitations />);
  await screen.findByText("Harvest Supper");
  expect(container.querySelector("img")?.getAttribute("src")).toBe("/preview.png");
});

test("a tap on a tile makes it the open invitation, then loads the page that shows it", async () => {
  const calls = server({
    "/api/invitations": [200, { invitations: [HARVEST, WINTER] }],
    "/api/invitations/open": [200, { opened: 7, hosting: false }],
  });
  render(<YourInvitations />);
  await screen.findByText("Winter Tea");
  fireEvent.click(tile("Winter Tea"));
  await waitFor(() => expect(went).toHaveBeenCalledWith("/"));
  expect(calls.at(-1)).toEqual({ path: "/api/invitations/open", sent: { id: 7 } });
});

test("a tap on a tile that is over loads its page as asked for from the list", async () => {
  const calls = server({
    "/api/invitations": [200, { invitations: [HARVEST, SPRING] }],
    "/api/invitations/open": [200, { opened: 9, hosting: false }],
  });
  render(<YourInvitations />);
  await screen.findByText("Harvest Supper");
  openEarlier(1);
  fireEvent.click(tile("Spring Picnic"));
  await waitFor(() => expect(went).toHaveBeenCalledWith("/?from=list"));
  expect(calls.at(-1)).toEqual({ path: "/api/invitations/open", sent: { id: 9 } });
});

test("a refused tap says why and stays on the list", async () => {
  server({
    "/api/invitations": [200, { invitations: [HARVEST] }],
    "/api/invitations/open": [400, { error: "That invitation is not on your list." }],
  });
  render(<YourInvitations />);
  await screen.findByText("Harvest Supper");
  fireEvent.click(tile("Harvest Supper"));
  expect((await screen.findByRole("alert")).textContent).toBe("That invitation is not on your list.");
  expect(went).not.toHaveBeenCalled();
});

test("Remove from this list takes the tile away and says so", async () => {
  const calls = server({
    "/api/invitations": [200, { invitations: [HARVEST, WINTER] }],
    "/api/invitations/remove": [200, { invitations: [WINTER] }],
  });
  render(<YourInvitations />);
  fireEvent.click(await screen.findByRole("button", { name: "Remove Harvest Supper from this list" }));
  await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Harvest Supper is off this list. Your reply stays."));
  expect(screen.queryByText("Harvest Supper")).toBeNull();
  expect(calls.at(-1)).toEqual({ path: "/api/invitations/remove", sent: { id: 4 } });
  expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(1);
});

test("with the last one removed, the page goes to the bare address", async () => {
  server({ "/api/invitations": [200, { invitations: [HARVEST] }], "/api/invitations/remove": [200, { invitations: [] }] });
  render(<YourInvitations />);
  fireEvent.click(await screen.findByRole("button", { name: "Remove Harvest Supper from this list" }));
  await waitFor(() => expect(went).toHaveBeenCalledWith("/"));
});

test("two invitations with one name have two names for their buttons", async () => {
  server({ "/api/invitations": [200, { invitations: [HARVEST, { ...HARVEST, id: 5 }] }] });
  render(<YourInvitations />);
  expect(await screen.findByRole("button", { name: "Remove Harvest Supper 1 from this list" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Remove Harvest Supper 2 from this list" })).toBeTruthy();
});

test("a list that does not load says so in the server's words", async () => {
  server({ "/api/invitations": [403, { error: "This invitation opens from its link." }] });
  render(<YourInvitations />);
  expect((await screen.findByRole("alert")).textContent).toBe("This invitation opens from its link.");
});

test("a hosted tile says so in place of a reply", async () => {
  server({ "/api/invitations": [200, { invitations: [BRUNCH, WINTER] }] });
  render(<YourInvitations />);
  await screen.findByText("Birthday Brunch");
  expect(tile("Birthday Brunch").textContent).toContain("You host this");
  expect(tile("Birthday Brunch").textContent).not.toContain("Not replied yet");
  expect(tile("Winter Tea").textContent).not.toContain("You host this");
});

test("a tap on a hosted tile loads the bare address, which opens host mode, also when it is over", async () => {
  const calls = server({
    "/api/invitations": [200, { invitations: [{ ...BRUNCH, over: true }, WINTER] }],
    "/api/invitations/open": [200, { opened: 11, hosting: true }],
  });
  render(<YourInvitations />);
  await screen.findByText("Winter Tea");
  openEarlier(1);
  fireEvent.click(tile("Birthday Brunch"));
  await waitFor(() => expect(went).toHaveBeenCalledWith("/"));
  expect(calls.at(-1)).toEqual({ path: "/api/invitations/open", sent: { id: 11 } });
});

test("Remove of a hosted tile says its host link brings host mode back", async () => {
  server({ "/api/invitations": [200, { invitations: [BRUNCH, WINTER] }], "/api/invitations/remove": [200, { invitations: [WINTER] }] });
  render(<YourInvitations />);
  fireEvent.click(await screen.findByRole("button", { name: "Remove Birthday Brunch from this list" }));
  await waitFor(() =>
    expect(screen.getByRole("status").textContent).toBe("Birthday Brunch is off this list. Its host link brings host mode back."),
  );
});

// ---- Coming up and Earlier (specs 2026-11-28-past-events and 2026-11-28-earlier-folded) ----

const LONG = "Grandma Josephine's Very Long Annual Harvest Supper and Pie Night";
const namesIn = (part: RegExp) =>
  [...screen.getByRole("list", { name: part }).querySelectorAll(".invitation-name")].map((name) => name.textContent);
const headings = () => screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);

test("the invitations still on are under Coming up and the ones over under a folded Earlier, each section in the order they were opened", async () => {
  // Newest opened first, as the server sends them.
  const OLD_HOSTED = { ...BRUNCH, id: 12, name: LONG, over: true };
  server({ "/api/invitations": [200, { invitations: [SPRING, WINTER, OLD_HOSTED, HARVEST, BRUNCH] }] });
  render(<YourInvitations />);
  await screen.findByText("Harvest Supper");
  expect(headings()).toEqual(["Coming up", "Earlier (2)"]);
  expect(namesIn(/^Coming up$/)).toEqual(["Winter Tea", "Harvest Supper", "Birthday Brunch"]);
  expect(screen.queryByText("Spring Picnic")).toBeNull();
  expect(screen.queryByText("Nothing coming up.")).toBeNull();
  const toggle = screen.getByRole("button", { name: "Earlier (2)" });
  toggle.focus();
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(toggle.getAttribute("aria-controls")).toBe(screen.getByRole("list", { name: /^Earlier/ }).id);
  expect(namesIn(/^Earlier/)).toEqual(["Spring Picnic", LONG]);
  expect(document.activeElement).toBe(toggle);
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByText("Spring Picnic")).toBeNull();
  expect(document.activeElement).toBe(toggle);
});

test("with every invitation over, the list says nothing is coming up, quietly, above an Earlier that starts open", async () => {
  server({ "/api/invitations": [200, { invitations: [SPRING, { ...WINTER, over: true }] }] });
  render(<YourInvitations />);
  const nothing = await screen.findByText("Nothing coming up.");
  expect(nothing.className).toContain("help");
  expect(headings()).toEqual(["Earlier (2)"]);
  const toggle = screen.getByRole("button", { name: "Earlier (2)" });
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(namesIn(/^Earlier/)).toEqual(["Spring Picnic", "Winter Tea"]);
  expect(nothing.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test("with nothing over, the list has no empty Earlier", async () => {
  server({ "/api/invitations": [200, { invitations: [WINTER, HARVEST] }] });
  render(<YourInvitations />);
  await screen.findByText("Harvest Supper");
  expect(headings()).toEqual(["Coming up"]);
  expect(screen.queryByRole("button", { name: /^Earlier/ })).toBeNull();
  expect(screen.queryByText("Nothing coming up.")).toBeNull();
});
