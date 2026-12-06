import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { hasWayToYours, toTheAdminsList } from "./your-invitations";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("a guest and the host of one get the way to this browser's list from two invitations; the admin always gets it", () => {
  for (const viewer of ["guest", "host of one"] as const) {
    expect([0, 1, 2, 99].map((opened) => hasWayToYours(viewer, opened))).toEqual([false, false, true, true]);
  }
  expect([0, 1].map((opened) => hasWayToYours("admin", opened))).toEqual([true, true]);
});

test("the admin's way ends the choice of an invitation, then loads the list; a refusal or no answer loads nothing, and says why", async () => {
  const assign = spyOn(window.location, "assign").mockImplementation(() => {});
  const sent: string[] = [];
  try {
    globalThis.fetch = mock(async (input: RequestInfo | URL) => {
      sent.push(String(input));
      return Response.json({ invitations: [] });
    }) as unknown as typeof fetch;
    expect(await toTheAdminsList()).toBeNull();
    expect(sent).toEqual(["/api/host/deselect"]);
    expect(assign.mock.calls).toEqual([["/"]]);
    globalThis.fetch = mock(async () => Response.json({}, { status: 500 })) as unknown as typeof fetch;
    expect(await toTheAdminsList()).toBe("Your invitations did not open. Check your connection, then try again.");
    globalThis.fetch = mock(async () => Promise.reject(new TypeError("offline"))) as unknown as typeof fetch;
    expect(await toTheAdminsList()).toBe("Your invitations did not open. Check your connection, then try again.");
    expect(assign).toHaveBeenCalledTimes(1);
  } finally {
    assign.mockRestore();
  }
});
