import { expect, mock, test } from "bun:test";
import { fireEvent, render, screen } from "@testing-library/react";
import type { Question, Reply } from "../api/client";
import { aReply, builtIn, calendar, dishes, hostSeat, seat, stayOver, supper } from "../made-up";
import { replyShown } from "../scene";
import { ThemeContext, themeNow } from "../themes";
import { Thanks } from "./Thanks";

function thanks(reply: Reply, fresh = false, questions: Question[] = builtIn, onChange = () => {}) {
  const table = [hostSeat, seat("Birch", "Karl and Ute", [["salad", "Salad"]], true)];
  return render(
    <ThemeContext.Provider value={themeNow(undefined)}>
      <Thanks
        event={supper}
        reply={reply}
        fresh={fresh}
        table={table}
        dishes={dishes}
        questions={questions}
        calendar={calendar}
        saveAnswers={async () => ({ reply })}
        onAnswered={() => {}}
        onChange={onChange}
      />
    </ThemeContext.Provider>,
  );
}
const line = () => document.getElementById("thanks-line")?.textContent;
const yourReply = () => [...document.querySelectorAll(".your-reply li")].map((said) => said.textContent);
const tableHead = () => screen.queryByRole("heading", { name: "The dinner table so far" });

test("just after a reply, the thanks says the reply is in, and takes the focus", () => {
  thanks(aReply(), true);
  expect(line()).toBe("We received your reply. Looking forward to Harvest Supper.");
  expect(document.activeElement?.textContent).toBe("Thank you");
});

test("on a return visit, the thanks says the household is down, and its reply says how many", () => {
  thanks(aReply());
  expect(line()).toBe("We have you down. Looking forward to Harvest Supper.");
  expect(yourReply()).toEqual(["The Birch family · 2 coming", "Karl and Ute", "Bringing: Salad"]);
  expect(document.activeElement?.textContent).not.toBe("Thank you");
});

test("the thanks says back the reply in words, just after it and on each return visit", () => {
  const reply = aReply({ household: "Rowan", headcount: 3, names: "Ada, Ben and Cy", dishes: ["salad", "rolls"], food_note: "no nuts" });
  const said = ["The Rowan family · 3 coming", "Ada, Ben and Cy", "Bringing: Salad, Rolls and butter", "For the cook: no nuts"];
  const { unmount } = thanks(reply, true);
  // It is a list under its own heading, read after "Thank you" and its line.
  expect(screen.getByRole("list", { name: "Your reply" })).toBeTruthy();
  expect(yourReply()).toEqual(said);
  unmount();
  thanks(reply);
  expect(yourReply()).toEqual(said);
});

test("a household that is not coming reads back one line", () => {
  thanks(aReply({ household: "Rowan", coming: false, headcount: 0, names: null, dishes: [] }));
  expect(yourReply()).toEqual(["The Rowan family · Not coming"]);
});

test("a household that is coming sees the dinner table, and adds it to a calendar with one of three buttons", () => {
  thanks(aReply());
  expect(tableHead()).toBeTruthy();
  // The three are one group, named by the words over them, and each is drawn as a button.
  const row = screen.getByRole("group", { name: "Add it to your calendar" });
  expect([...row.querySelectorAll("a")].map((link) => link.className)).toEqual(["open", "open", "open"]);
  expect(screen.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
    ["Apple", "/api/calendar/1/calendar.ics"],
    ["Google", calendar.google],
    ["Outlook", "/api/calendar/1/calendar.ics"],
  ]);
});

test("a household that is not coming sees no table and no calendar link", () => {
  const { unmount } = thanks(aReply({ coming: false, headcount: 0, names: null, dishes: [] }), true, [...builtIn, stayOver]);
  expect(line()).toBe("We received your reply. We'll miss you this year.");
  expect(tableHead()).toBeNull();
  expect(screen.queryAllByRole("link")).toEqual([]);
  unmount();
  thanks(aReply({ coming: false, headcount: 0, names: null, dishes: [] }));
  expect(line()).toBe("We have you down as not able to make it. We'll miss you this year.");
});

test("the host's own questions are on the thanks of a household that is coming, and only when there are some", () => {
  const { unmount } = thanks(aReply());
  expect(screen.queryByText("One more question")).toBeNull();
  unmount();
  thanks(aReply(), false, [...builtIn, stayOver]);
  expect(screen.getByText("One more question")).toBeTruthy();
});

test("change your reply goes back to the form", () => {
  const onChange = mock(() => {});
  thanks(aReply(), false, builtIn, onChange);
  fireEvent.click(screen.getByRole("button", { name: "Change your reply" }));
  expect(onChange).toHaveBeenCalledTimes(1);
});

test("Thanksgiving's turkey holds the sign for the reply, and what crosses is told of the reply until the thanks goes", () => {
  const sign = () => [...document.querySelectorAll(".thanks-turkey text")].map((line) => line.textContent).join(" ");
  const coming = thanks(aReply());
  expect(sign()).toBe("TRY THE PIE");
  expect(replyShown()).toBe("coming");
  coming.unmount();
  expect(replyShown()).toBeNull();
  const not = thanks(aReply({ coming: false, headcount: 0, names: null, dishes: [] }));
  expect(sign()).toBe("SAVED YOU A SLICE");
  expect(replyShown()).toBe("not coming");
  not.unmount();
});

test("for friends and one person, a No is told Maybe another time, and the table has the gathering's words", () => {
  for (const gathering of ["friends", "one"] as const) {
    const event = { ...supper, gathering };
    const { unmount } = render(
      <Thanks
        event={event}
        reply={aReply({ coming: false, headcount: 0, names: null, dishes: [] })}
        fresh
        table={[hostSeat]}
        dishes={dishes}
        questions={builtIn}
        calendar={calendar}
        saveAnswers={async () => ({ refused: "" })}
        onAnswered={() => {}}
        onChange={() => {}}
      />,
    );
    expect(line()).toBe("We received your reply. Maybe another time.");
    unmount();
  }
  render(
    <Thanks
      event={{ ...supper, meal: "none", gathering: "one" }}
      reply={aReply({ household: "Rowan", headcount: 1, names: null, dishes: [] })}
      fresh={false}
      table={[{ ...hostSeat, dishes: [], number: 0 }, seat("Rowan", "", [], true, 1)]}
      dishes={dishes}
      // As the server asks one person, with no food: no number, no names, nothing about food.
      questions={builtIn.filter((question) => ["coming", "household"].includes(question.key))}
      calendar={calendar}
      saveAnswers={async () => ({ refused: "" })}
      onAnswered={() => {}}
      onChange={() => {}}
    />,
  );
  expect(screen.getByRole("heading", { name: "Just the two of us" })).toBeTruthy();
  expect(line()).toBe("It's a date! Looking forward to Harvest Supper.");
  expect(yourReply()).toEqual(["Rowan"]);
});
