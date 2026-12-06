import { useRef, useState } from "react";
import { getReminder } from "../api/client";
import { copy } from "./shareLink";

type Picture = { file: File } | { refused: string };

// What the host is told after a choice, where the phone's sheet did not open: the picture is downloaded, and with the
// message, the line and the link are on the clipboard.
export const DOWNLOADED = "The picture is downloaded. Send it from your phone or your email.";
export const DOWNLOADED_AND_COPIED = "The picture is downloaded, and the message with the link is copied. Paste it with the picture.";
export const notCopied = (message: string) =>
  `The picture is downloaded. This browser did not copy the message. Copy it by hand: ${message}`;

// Save the picture where the browser keeps downloads.
function download(file: File) {
  const address = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = address;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(address), 1000);
}

// "Send a reminder": the moving reminder picture, alone or with the line and the guest link, to the phone's own sheet
// for sending. The picture is asked for when the choices open, so that a tap on one finds it ready: a phone opens its
// sheet only straight from a tap. Where the browser cannot send a file, it downloads the picture, and copies the
// message. `forWhom`: one household, as its buttons name it ("the Birch family"); none for every guest.
export function ReminderButton({
  label,
  forWhom,
  householdKey,
  line,
  link,
  say,
  picture = getReminder,
}: {
  label: string;
  forWhom?: string;
  householdKey?: string;
  line: string;
  link: string;
  // `failed`: the words say that the send did not work.
  say: (words: string, failed?: boolean) => void;
  picture?: (key?: string) => Promise<Picture>;
}) {
  const [open, setOpen] = useState(false);
  // One choice at a time: a second tap while the picture loads, or while the sheet is open, would send it twice.
  const busy = useRef(false);
  const asked = useRef<Promise<Picture> | null>(null);

  function flip() {
    if (!open) asked.current = picture(householdKey);
    setOpen(!open);
  }

  async function send(withMessage: boolean) {
    if (busy.current) return;
    busy.current = true;
    try {
      await sendOnce(withMessage);
    } finally {
      busy.current = false;
    }
  }

  async function sendOnce(withMessage: boolean) {
    const got = await (asked.current ?? picture(householdKey));
    if ("refused" in got) {
      asked.current = null;
      setOpen(false);
      say(got.refused, true);
      return;
    }
    const message = `${line} ${link}`;
    const data: ShareData = withMessage ? { files: [got.file], text: message } : { files: [got.file] };
    if (typeof navigator.canShare === "function" && navigator.canShare(data)) {
      try {
        await navigator.share(data);
        say("");
        setOpen(false);
        return;
      } catch (error) {
        // The host closed the sheet: nothing to say, and the choices stay.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    download(got.file);
    if (!withMessage) return say(DOWNLOADED);
    if (await copy(message)) say(DOWNLOADED_AND_COPIED);
    else say(notCopied(message), true);
  }

  const named = (choice: string) => (forWhom ? `${choice}, for ${forWhom}` : undefined);
  return (
    <div className="reminder">
      <button
        type="button"
        className="open"
        aria-expanded={open}
        aria-label={forWhom ? `Send ${forWhom} their reminder` : undefined}
        onClick={flip}
      >
        {label}
      </button>
      {open && (
        <fieldset className="send-row reminder-choices" aria-label={forWhom ? `The reminder for ${forWhom}` : "The reminder"}>
          <button type="button" className="open" aria-label={named("Picture only")} onClick={() => send(false)}>
            Picture only
          </button>
          <button type="button" className="open" aria-label={named("Picture and message")} onClick={() => send(true)}>
            Picture and message
          </button>
        </fieldset>
      )}
    </div>
  );
}
