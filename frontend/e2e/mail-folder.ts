import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { MAIL_FOLDER } from "../playwright.config";

export type Taken = { to: string; subject: string; text: string };

// Python writes a long line as quoted-printable; a short one as it is.
function decoded(body: string, encoding: string): string {
  if (encoding !== "quoted-printable") return body;
  const bytes = body.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
  return Buffer.from(bytes, "latin1").toString("utf8");
}

// Each email the stand-in mail server took, in order: where it went, its subject, and its plain text.
export function taken(): Taken[] {
  if (!existsSync(MAIL_FOLDER)) return [];
  return readdirSync(MAIL_FOLDER)
    .filter((name) => name.endsWith(".eml"))
    .sort()
    .map((name) => {
      const message = readFileSync(join(MAIL_FOLDER, name), "latin1");
      const part = /Content-Type: text\/plain; charset="utf-8"\r?\nContent-Transfer-Encoding: ([\w-]+)\r?\n(?:[^\r\n]+\r?\n)*\r?\n([\s\S]*?)(?:\r?\n--|$)/.exec(message);
      return {
        to: /^To: (.*)$/m.exec(message)?.[1]?.trim() ?? "",
        subject: /^Subject: (.*)$/m.exec(message)?.[1]?.trim() ?? "",
        text: part ? decoded(part[2], part[1]) : "",
      };
    });
}

// The confirm link in the newest email to this address. The test opens it as the address's owner would.
export function confirmLink(to: string): string {
  const email = taken()
    .filter((one) => one.to === to)
    .at(-1);
  const link = /https?:\/\/\S+\/email\/confirm\?code=\S+/.exec(email?.text ?? "")?.[0];
  if (!link) throw new Error("No confirm email went to that address.");
  return link;
}
