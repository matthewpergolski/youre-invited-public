import { expect, mock, test } from "bun:test";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { WayBack } from "./WayBack";

// What a person and a screen reader find: the one control's role, its name, and where it goes.
const found = () =>
  [...document.querySelectorAll(".way-back a, .way-back button")].map((one) => [one.tagName, one.textContent, one.getAttribute("href")]);

test("a way with an address is a link named Your invitations, with no count, that goes there", () => {
  render(<WayBack way={{ to: "/invitations" }} />);
  expect(found()).toEqual([["A", "Your invitations", "/invitations"]]);
  expect(screen.getByRole("link", { name: "Your invitations" })).toBeTruthy();
});

test("the admin's way is a button with the same name and look: it has no address, so a new tab cannot open it", () => {
  render(<WayBack way={{ go: async () => null }} />);
  expect(found()).toEqual([["BUTTON", "Your invitations", null]]);
  expect(document.querySelector(".way-back button")?.getAttribute("type")).toBe("button");
});

test("following the link runs its step first; a click that opens another tab does not, since this page stays", () => {
  const onFollow = mock(() => {});
  render(<WayBack way={{ to: "/invitations", onFollow }} />);
  const link = screen.getByRole("link", { name: "Your invitations" });
  fireEvent.click(link, { metaKey: true });
  fireEvent.click(link, { ctrlKey: true });
  fireEvent.click(link, { shiftKey: true });
  expect(onFollow).toHaveBeenCalledTimes(0);
  fireEvent.click(link);
  expect(onFollow).toHaveBeenCalledTimes(1);
});

test("a refused tap says why under the way; the next tap takes the words away while it tries, and a second refusal says it again", async () => {
  let answer = (_why: string | null) => {};
  const go = mock(() => new Promise<string | null>((resolve) => (answer = resolve)));
  render(<WayBack way={{ go }} />);
  const button = screen.getByRole("button", { name: "Your invitations" });
  fireEvent.click(button);
  answer("The list did not open.");
  expect((await screen.findByRole("alert")).textContent).toBe("The list did not open.");
  fireEvent.click(button);
  await waitFor(() => expect(screen.queryAllByRole("alert").length).toBe(0));
  answer("The list did not open.");
  expect((await screen.findByRole("alert")).textContent).toBe("The list did not open.");
  expect(go).toHaveBeenCalledTimes(2);
});

test("a tap that opens the list says nothing", async () => {
  const go = mock(async () => null);
  render(<WayBack way={{ go }} />);
  fireEvent.click(screen.getByRole("button", { name: "Your invitations" }));
  await waitFor(() => expect(go).toHaveBeenCalledTimes(1));
  expect(screen.queryAllByRole("alert").length).toBe(0);
});
