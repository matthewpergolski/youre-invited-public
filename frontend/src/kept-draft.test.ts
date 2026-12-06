import { afterEach, expect, test } from "bun:test";
import { draftKeeper } from "./kept-draft";

const real = globalThis.indexedDB;
afterEach(() => {
  sessionStorage.clear();
  globalThis.indexedDB = real;
});

test("two invitations keep two drafts, and forgetting one leaves the other", async () => {
  globalThis.indexedDB = {
    open: () => {
      throw new Error("no database");
    },
  } as unknown as IDBFactory;
  const first = draftKeeper(3);
  const second = draftKeeper(8);
  await first.keep({ tried: { name: "Christmas Eve" }, picture: null });
  await second.keep({ tried: { name: "Harvest Supper" }, picture: null });
  expect(sessionStorage.getItem("event-draft:3")).toContain("Christmas Eve");
  expect(sessionStorage.getItem("event-draft:8")).toContain("Harvest Supper");
  expect(await first.kept()).toEqual({ tried: { name: "Christmas Eve" }, picture: null });
  expect(await second.kept()).toEqual({ tried: { name: "Harvest Supper" }, picture: null });
  await first.forget();
  expect(await first.kept()).toBeNull();
  expect(await second.kept()).toEqual({ tried: { name: "Harvest Supper" }, picture: null });
});

test("words that name a picture the database cannot give just now: the answer says it could not be read, and the words stay", async () => {
  globalThis.indexedDB = {
    open: () => {
      throw new Error("no database");
    },
  } as unknown as IDBFactory;
  sessionStorage.setItem("event-draft:5", JSON.stringify({ tried: { name: "Harvest Supper" }, builtIn: false, chosen: true }));
  expect(await draftKeeper(5).kept()).toBe("unread");
  expect(sessionStorage.getItem("event-draft:5")).toContain("Harvest Supper");
});

test("words that name no picture need no database", async () => {
  globalThis.indexedDB = {
    open: () => {
      throw new Error("no database");
    },
  } as unknown as IDBFactory;
  sessionStorage.setItem("event-draft:5", JSON.stringify({ tried: { name: "Harvest Supper" }, builtIn: false, chosen: false }));
  expect(await draftKeeper(5).kept()).toEqual({ tried: { name: "Harvest Supper" }, picture: null });
});

test("a new framing of the picture in use is kept with the words alone, and comes back with no picture and no database", async () => {
  globalThis.indexedDB = {
    open: () => {
      throw new Error("no database");
    },
  } as unknown as IDBFactory;
  const framing = { phone: { x: 1, y: 0.5, zoom: 1 }, computer: { x: 0.25, y: 0.4, zoom: 2 } };
  await draftKeeper(5).keep({ tried: { name: "Harvest Supper" }, picture: { framing } });
  expect(await draftKeeper(5).kept()).toEqual({ tried: { name: "Harvest Supper" }, picture: { framing } });
});

test("a chosen picture the database could not keep does not come back as a new framing of the picture in use", async () => {
  globalThis.indexedDB = {
    open: () => {
      throw new Error("no database");
    },
  } as unknown as IDBFactory;
  const framing = { phone: { x: 0, y: 0.5, zoom: 3 }, computer: { x: 0.5, y: 0.5, zoom: 1 } };
  const picture = new Blob([new Uint8Array([1, 2, 3])], { type: "image/jpeg" });
  await draftKeeper(5).keep({ tried: { name: "Harvest Supper" }, picture: { picture, framing } });
  expect(await draftKeeper(5).kept()).toEqual({ tried: { name: "Harvest Supper" }, picture: null });
});
