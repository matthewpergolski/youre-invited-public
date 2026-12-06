import { expect, mock, test } from "bun:test";
import { fireEvent, render, screen } from "@testing-library/react";
import { HostBar, type Panel } from "./HostBar";

function bar(open: Panel | null = null, eventName = "Harvest Supper", admin = true) {
  const onOpen = mock((_panel: Panel | null) => {});
  const { container } = render(
    <HostBar site="dev" version="v0.1.0 · 5915efc" admin={admin} eventName={eventName} open={open} onOpen={onOpen} />,
  );
  return { onOpen, container };
}
const pressed = () =>
  [...document.querySelectorAll(".host-panel")].map((button) => [button.textContent, button.getAttribute("aria-expanded")]);

test("the bar names the invitation, still names the site, and has a button for each of its five panels", () => {
  const { container } = bar();
  expect(container.querySelector(".host-title")?.textContent).toBe("Host mode · Harvest Supper");
  expect(container.querySelector(".host-site")?.textContent).toBe("dev");
  expect(screen.getByText("v0.1.0 · 5915efc")).toBeTruthy();
  expect(container.querySelector(".feedback-open")).toBeNull();
  expect(pressed()).toEqual([
    ["Event", "false"],
    ["Links", "false"],
    ["Replies", "false"],
    ["Menu", "false"],
    ["Questions", "false"],
  ]);
});

test("the host of one invitation sees no site and no version: they are for the admin", () => {
  const { container } = bar(null, "Harvest Supper", false);
  expect(container.querySelector(".host-title")?.textContent).toBe("Host mode · Harvest Supper");
  expect(container.textContent).not.toContain("dev");
  expect(container.textContent).not.toContain("v0.1.0");
  expect(container.querySelector(".host-version-row")).toBeNull();
});

test("a new invitation with no name yet is called that", () => {
  const { container } = bar(null, "  ");
  expect(container.querySelector(".host-title")?.textContent).toBe("Host mode · New invitation");
});

test("a panel's button is filled exactly while its panel is open: a tap opens it, a second tap closes it", () => {
  const { onOpen } = bar("replies");
  expect(pressed().slice(0, 3)).toEqual([
    ["Event", "false"],
    ["Links", "false"],
    ["Replies", "true"],
  ]);
  fireEvent.click(screen.getByRole("button", { name: "Replies" }));
  expect(onOpen.mock.calls[0][0]).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Links" }));
  expect(onOpen.mock.calls[1][0]).toBe("links");
});
