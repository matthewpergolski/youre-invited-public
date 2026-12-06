import { useState } from "react";
import type { Host, HostAnswer } from "../api/client";

// The foot of Replies for the host of one invitation: an address of the host's own for the email about a reply.
// Saving it sends one confirm email there, and nothing else goes there until its owner presses Confirm in it. The
// server sends the address with most of it hidden, and decides every step.
export function HostEmail({
  legend,
  replyTo,
  save,
  clear,
  onChanged,
}: {
  // What the part asks, in the gathering's words.
  legend: string;
  replyTo: Host["reply_to"];
  save: (address: string) => Promise<HostAnswer>;
  clear: () => Promise<HostAnswer>;
  onChanged: (host: Host) => void;
}) {
  const [changing, setChanging] = useState(false);
  const [typed, setTyped] = useState("");
  // The browser's own check of an email box: the button is the amber one only for an address that passes it.
  const [valid, setValid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const typing = replyTo.state === "none" || changing;

  async function act(step: () => Promise<HostAnswer>, done: string) {
    setBusy(true);
    setNote("");
    const answer = await step();
    setBusy(false);
    if ("refused" in answer) {
      setNote(answer.refused);
      return;
    }
    setChanging(false);
    setTyped("");
    setValid(false);
    setNote(done);
    onChanged(answer.host);
  }

  const send = () => act(() => save(typed), "The confirm email went. Open it, and press Confirm.");
  const stop = () => act(clear, "No more emails go to that address.");

  return (
    <fieldset className="host-email" aria-labelledby="host-email-title">
      <legend id="host-email-title">{legend}</legend>
      {!replyTo.ready ? (
        <p className="help">Email is not set up on this site.</p>
      ) : (
        <>
          {replyTo.state === "confirmed" && !changing && <p className="where">Each reply comes to {replyTo.to}.</p>}
          {replyTo.state === "waiting" && !changing && (
            <p className="where">
              {replyTo.expired
                ? `The confirm email to ${replyTo.to} has expired. Type the address again to send a new one.`
                : `A confirm email went to ${replyTo.to}. Open it, and press Confirm. Nothing else goes there until then.`}
            </p>
          )}
          {typing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
            >
              <label className="host-email-label" htmlFor="host-email-address">
                Your email address
              </label>
              <input
                id="host-email-address"
                type="email"
                autoComplete="email"
                inputMode="email"
                required
                value={typed}
                onChange={(e) => {
                  setTyped(e.target.value);
                  setValid(e.target.value !== "" && e.target.validity.valid);
                }}
                disabled={busy}
              />
              <span className="help">One email goes there first, to confirm it. Nothing else comes until you do.</span>
              <div className="send-row">
                {/* Outlined until the address is valid, and not greyed out: a press with an empty or a wrong box lets the
                    browser say what is missing. */}
                <button type="submit" className={valid ? "copy" : "open"} disabled={busy}>
                  Send the confirm email
                </button>
                {changing && (
                  <button type="button" className="open" disabled={busy} onClick={() => setChanging(false)}>
                    Keep the address
                  </button>
                )}
              </div>
            </form>
          ) : (
            <div className="send-row">
              <button type="button" className="open" disabled={busy} onClick={() => setChanging(true)}>
                Change the address
              </button>
              <button type="button" className="open" disabled={busy} onClick={stop}>
                Stop the emails
              </button>
            </div>
          )}
        </>
      )}
      {/* Said aloud when it changes. Not a second "status" of the panel: the panel has one, for its list. */}
      <p className="help email-note" aria-live="polite">
        {note}
      </p>
    </fieldset>
  );
}
