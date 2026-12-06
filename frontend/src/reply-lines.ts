import type { Dish, Question, Reply } from "./api/client";
import { type Gathering, WORDS } from "./gathering";

const OTHER = "other";

const joined = (...parts: string[]) => parts.filter(Boolean).join(" · ");

// The thanks' "Your reply": what the household said, one line each. `asked`: the questions the form asks now. A line
// shows only when its question is asked and answered, so one person reads the name alone (the form asks no number and
// no names), and an event with no food reads no food (backend `questions.held`). Dishes keep the reply's order, by
// the host's labels; "Other" carries the household's own words.
export function replyLines(reply: Reply, dishes: Dish[], asked: Question[], gathering: Gathering): string[] {
  const who = WORDS[gathering].called(reply.household);
  if (!reply.coming) return [joined(who, "Not coming")];
  const asks = (key: string) => asked.some((question) => question.key === key);
  const label = (key: string) => {
    const dish = dishes.find((each) => each.key === key)?.label ?? "";
    return key === OTHER && reply.other_detail ? `${dish}: ${reply.other_detail}` : dish;
  };
  const brought = asks("dishes") ? reply.dishes.map(label).filter(Boolean) : [];
  return [
    joined(who, asks("headcount") && reply.headcount ? `${reply.headcount} coming` : ""),
    asks("names") ? (reply.names ?? "") : "",
    brought.length ? `Bringing: ${brought.join(", ")}` : "",
    asks("food_note") && reply.food_note ? `For the cook: ${reply.food_note}` : "",
  ].filter(Boolean);
}
