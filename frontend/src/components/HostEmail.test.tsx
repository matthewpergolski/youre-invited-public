import { expect, mock, test } from "bun:test";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Host, HostAnswer } from "../api/client";
import { aHost } from "../made-up";
import { HostEmail } from "./HostEmail";
import { LinksPanel } from "./LinksPanel";

const NONE: Host["reply_to"] = { ready: true, state: "none", to: "", expired: false };
const WAITING: Host["reply_to"] = { ready: true, state: "waiting", to: "a•••@family.example", expired: false };
const CONFIRMED: Host["reply_to"] = { ...WAITING, state: "confirmed" };

function shown(replyTo: Host["reply_to"], answer: HostAnswer = { host: aHost({ admin: false, reply_to: WAITING }) }) {
  const save = mock(async (_address: string): Promise<HostAnswer> => answer);
  const clear = mock(async (): Promise<HostAnswer> => ({ host: aHost({ admin: false, reply_to: NONE }) }));
  const onChanged = mock((_host: Host) => {});
  const view = render(
    <HostEmail legend="Email me when a family replies" replyTo={replyTo} save={save} clear={clear} onChanged={onChanged} />,
  );
  return { save, clear, onChanged, view };
}
const note = () => document.querySelector(".email-note")?.textContent;
const box = () => screen.getByLabelText("Your email address") as HTMLInputElement;

test("with no address the host types one and sends the confirm email; the page then shows it waiting", async () => {
  const { save, onChanged } = shown(NONE);
  expect(screen.getByRole("group", { name: "Email me when a family replies" })).toBeTruthy();
  const send = screen.getByRole("button", { name: "Send the confirm email" }) as HTMLButtonElement;
  // Not greyed out when empty: the box is required, and the browser says what is missing.
  expect(send.disabled).toBe(false);
  expect(box().type).toBe("email");
  expect(box().required).toBe(true);
  fireEvent.change(box(), { target: { value: "aunt@family.example" } });
  fireEvent.click(send);
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
  expect(save.mock.calls[0][0]).toBe("aunt@family.example");
  expect(note()).toBe("The confirm email went. Open it, and press Confirm.");
});

test("the confirm button is outlined until the box holds a valid address, then the amber one", () => {
  shown(NONE);
  const send = () => screen.getByRole("button", { name: "Send the confirm email" });
  const look = () => (send().classList.contains("copy") ? "filled" : send().classList.contains("open") ? "outlined" : "neither");
  expect(look()).toBe("outlined");
  for (const typed of ["aunt", "aunt@", "@family.example"]) {
    fireEvent.change(box(), { target: { value: typed } });
    expect([typed, look()]).toEqual([typed, "outlined"]);
  }
  fireEvent.change(box(), { target: { value: "aunt@family.example" } });
  expect(look()).toBe("filled");
  fireEvent.change(box(), { target: { value: "" } });
  expect(look()).toBe("outlined");
});

test("a refused address keeps the box and says why in the server's words", async () => {
  const { onChanged } = shown(NONE, { refused: "Please type one email address, such as name@example.com." });
  fireEvent.change(box(), { target: { value: "aunt@family" } });
  fireEvent.click(screen.getByRole("button", { name: "Send the confirm email" }));
  await waitFor(() => expect(note()).toBe("Please type one email address, such as name@example.com."));
  expect(onChanged).not.toHaveBeenCalled();
  expect(box().value).toBe("aunt@family");
});

test("waiting says where the confirm email went, hidden, and that nothing else goes there; expired says so", () => {
  const { view } = shown(WAITING);
  expect(
    screen.getByText("A confirm email went to a•••@family.example. Open it, and press Confirm. Nothing else goes there until then."),
  ).toBeTruthy();
  expect(screen.queryByLabelText("Your email address")).toBeNull();
  view.unmount();
  shown({ ...WAITING, expired: true });
  expect(screen.getByText("The confirm email to a•••@family.example has expired. Type the address again to send a new one.")).toBeTruthy();
});

test("a confirmed address can be changed, kept, or stopped", async () => {
  const { clear, onChanged } = shown(CONFIRMED);
  expect(screen.getByText("Each reply comes to a•••@family.example.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Change the address" }));
  expect(box()).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Keep the address" }));
  expect(screen.queryByLabelText("Your email address")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Stop the emails" }));
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
  expect(clear).toHaveBeenCalledTimes(1);
  expect(note()).toBe("No more emails go to that address.");
});

test("a site with no mail account says so and has no box", () => {
  shown({ ...NONE, ready: false });
  expect(screen.getByText("Email is not set up on this site.")).toBeTruthy();
  expect(screen.queryByLabelText("Your email address")).toBeNull();
});

test("the admin's Links shows the host's confirmed address, hidden, and can stop it; with none it shows nothing", async () => {
  const host = aHost();
  const onClear = mock(async (): Promise<string | null> => null);
  const links = (replyTo: Host["reply_to"]) => (
    <LinksPanel
      site="dev"
      links={host.links}
      message={host.message}
      when=""
      onKeepDates={async () => null}
      onGuest={() => {}}
      replyTo={replyTo}
      onClearReplyTo={onClear}
    />
  );
  const view = render(links(NONE));
  expect(screen.queryByRole("button", { name: "Stop the host's emails" })).toBeNull();
  view.rerender(links(CONFIRMED));
  expect(screen.getByText("Each reply also goes to this invitation's host, at a•••@family.example.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Stop the host's emails" }));
  await waitFor(() => expect(onClear).toHaveBeenCalledTimes(1));
  view.rerender(links(NONE));
  expect(screen.getByText("The host's emails are stopped. That address gets no more.")).toBeTruthy();
});

// A new host link keeps a confirmed address: after a leak, the admin must see that replies still go there.
test("Make a new host link names the host's confirmed address, and can stop it there", async () => {
  const host = aHost();
  const onClear = mock(async (): Promise<string | null> => null);
  const links = (replyTo: Host["reply_to"]) => (
    <LinksPanel
      site="dev"
      links={host.links}
      message={host.message}
      when=""
      onKeepDates={async () => null}
      onGuest={() => {}}
      onHostLink={async () => ({ link: "https://supper.example/?host=a-new-made-up-code" })}
      replyTo={replyTo}
      onClearReplyTo={onClear}
    />
  );
  const LINE = "Replies to this invitation also go to a•••@family.example.";
  const view = render(links(WAITING));
  fireEvent.click(screen.getByRole("button", { name: "Make a new host link" }));
  let question = screen.getByRole("group", { name: /^Make a new host link\?/ });
  expect(within(question).queryByText(LINE)).toBeNull();
  view.rerender(links(CONFIRMED));
  question = screen.getByRole("group", { name: /^Make a new host link\?/ });
  expect(within(question).getByText(LINE)).toBeTruthy();
  fireEvent.click(within(question).getByRole("button", { name: "Stop the host's emails" }));
  await waitFor(() => expect(onClear).toHaveBeenCalledTimes(1));
  view.rerender(links(NONE));
  question = screen.getByRole("group", { name: /^Make a new host link\?/ });
  expect(within(question).queryByText(LINE)).toBeNull();
  expect(within(question).getByRole("button", { name: "Make the new link" })).toBeTruthy();
  expect(
    within(screen.getByRole("region", { name: "Links" }))
      .getAllByRole("status")
      .map((one) => one.textContent),
  ).toContain("The host's emails are stopped. That address gets no more.");
});
