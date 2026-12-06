import type { InvitationRow } from "../api/client";

// Put text on the clipboard. False when the browser will not: the host then copies by hand.
export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// The system's own sheet for sending, where the browser has one; else the clipboard. The words are what the host should
// hear next: none after the sheet, which speaks for itself, or when the host closes it. `copied`: the words after a copy,
// which a link that must stay private needs its own.
export async function shareLink(
  { link, message }: NonNullable<InvitationRow["share"]>,
  notCopied = "This browser did not copy the link. Open the invitation, then go to Links.",
  copied = "Copied. Paste it where you like.",
): Promise<string> {
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: message.subject, text: message.text, url: link });
      return "";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "";
    }
  }
  return (await copy(`${message.text} ${link}`)) ? copied : notCopied;
}

// What a share of one invitation's host link says after a copy: it is for that invitation's host alone.
export const COPIED_HOST_LINK = "Copied. Send it only to this invitation's host.";

// The words that go with one invitation's host link, to the person who will host it.
export function hostMessage(name: string): NonNullable<InvitationRow["share"]>["message"] {
  const called = name.trim() || "this invitation";
  return { subject: `Host link: ${called}`, text: `This link opens ${called} in host mode, and no other invitation. Keep it to yourself.` };
}

// The words that go with the admin link. It opens every invitation, so they say so.
export const ADMIN_MESSAGE: NonNullable<InvitationRow["share"]>["message"] = {
  subject: "Admin link",
  text: "This link opens every invitation, with every guest's reply. Keep it to yourself.",
};
