import { useState } from "react";
import type { Host, HostAnswer } from "../api/client";

// The foot of Replies: the admin's switch for one email at each new or changed reply. Turning it on sends a
// test email first, and the switch goes on only when that email went. A site with no mail settings has the
// switch locked, and says so. The email goes to the site's own address, the admin's inbox: only the admin has the switch.
export function EmailSwitch({
  label,
  email,
  set,
  test,
  onChanged,
}: {
  // What the switch asks, in the gathering's words.
  label: string;
  email: NonNullable<Host["email"]>;
  set: (on: boolean) => Promise<HostAnswer>;
  // Send one test email: nothing when it went, or the reason why not.
  test: () => Promise<string | null>;
  onChanged: (host: Host) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function flip(on: boolean) {
    setBusy(true);
    setNote(on ? "Sending a test email first..." : "");
    const answer = await set(on);
    setBusy(false);
    if ("refused" in answer) {
      setNote(`${answer.refused} The switch stays off.`);
      return;
    }
    setNote(on ? "The test email went. The switch is on." : "");
    onChanged(answer.host);
  }

  async function tryIt() {
    setBusy(true);
    setNote("Sending a test email...");
    const why = await test();
    setBusy(false);
    setNote(why ?? "The test email went.");
  }

  return (
    <div className="email-switch">
      <label className="switch">
        <input type="checkbox" checked={email.on} disabled={busy || !email.ready} onChange={(e) => flip(e.target.checked)} />
        {label}
      </label>
      {email.ready ? (
        <p className="help">
          To {email.to}.{" "}
          <button type="button" className="link" disabled={busy} onClick={tryIt}>
            Send a test email
          </button>
        </p>
      ) : (
        <p className="help">Email is not set up on this site.</p>
      )}
      {/* Said aloud when it changes. Not a second "status" of the panel: the panel has one, for its list. */}
      <p className="help email-note" aria-live="polite">
        {note}
      </p>
      <p className="help">
        <a href="/host/email-setup" target="_blank" rel="noopener">
          How to set up the email
        </a>
      </p>
    </div>
  );
}
