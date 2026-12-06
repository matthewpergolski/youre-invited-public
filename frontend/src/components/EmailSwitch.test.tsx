import { expect, mock, test } from "bun:test";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Host, HostAnswer } from "../api/client";
import { aHost } from "../made-up";
import { EmailSwitch } from "./EmailSwitch";

const READY = { ready: true, on: false, to: "h•••@example.com" };

function shown(email: NonNullable<Host["email"]> = READY, answer?: HostAnswer, tested: string | null = null) {
  const on = aHost({ email: { ...email, on: true } });
  const set = mock(async (_on: boolean): Promise<HostAnswer> => answer ?? { host: on });
  const test = mock(async () => tested);
  const onChanged = mock((_host: Host) => {});
  render(<EmailSwitch label="Email me when a family replies" email={email} set={set} test={test} onChanged={onChanged} />);
  return { set, test, onChanged };
}
const box = () => screen.getByLabelText("Email me when a family replies") as HTMLInputElement;
const note = () => document.querySelector(".email-note")?.textContent;

test("the switch shows where the mail goes, with the address hidden, and a link to the help page", () => {
  shown();
  expect([box().checked, box().disabled]).toEqual([false, false]);
  expect(screen.getByText(/^To h•••@example\.com\./)).toBeTruthy();
  const help = screen.getByRole("link", { name: "How to set up the email" });
  expect([help.getAttribute("href"), help.getAttribute("target")]).toEqual(["/host/email-setup", "_blank"]);
});

test("turning it on asks the server, which sends a test email first; the page then has the switch on", async () => {
  const { set, onChanged } = shown();
  fireEvent.click(box());
  expect(note()).toBe("Sending a test email first...");
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
  expect(set.mock.calls[0][0]).toBe(true);
  expect(onChanged.mock.calls[0][0].email?.on).toBe(true);
  expect(note()).toBe("The test email went. The switch is on.");
});

test("when the test email fails the switch stays off, and says why in the server's words", async () => {
  const { onChanged } = shown(READY, { refused: "The mail server refused the user name or the password." });
  fireEvent.click(box());
  await waitFor(() => expect(note()).toBe("The mail server refused the user name or the password. The switch stays off."));
  expect(box().checked).toBe(false);
  expect(onChanged).not.toHaveBeenCalled();
});

test("turning it off is asked for at once, with no test email", async () => {
  const off = aHost({ email: READY });
  const { set, onChanged } = shown({ ...READY, on: true }, { host: off });
  expect(box().checked).toBe(true);
  fireEvent.click(box());
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
  expect(set.mock.calls[0][0]).toBe(false);
  expect(note()).toBe("");
});

test("send a test email says whether it went", async () => {
  const { test: tried, set } = shown();
  fireEvent.click(screen.getByRole("button", { name: "Send a test email" }));
  await waitFor(() => expect(note()).toBe("The test email went."));
  expect(tried).toHaveBeenCalledTimes(1);
  expect(set).not.toHaveBeenCalled();
  document.body.replaceChildren();
  shown(READY, undefined, "The mail server did not answer.");
  fireEvent.click(screen.getByRole("button", { name: "Send a test email" }));
  await waitFor(() => expect(note()).toBe("The mail server did not answer."));
});

test("a site with no mail settings has the switch locked, and says so; the help link is still there", () => {
  const { set } = shown({ ready: false, on: false, to: "" });
  expect([box().checked, box().disabled]).toEqual([false, true]);
  expect(screen.getByText("Email is not set up on this site.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Send a test email" })).toBeNull();
  fireEvent.click(box());
  expect(set).not.toHaveBeenCalled();
  expect(screen.getByRole("link", { name: "How to set up the email" })).toBeTruthy();
});
