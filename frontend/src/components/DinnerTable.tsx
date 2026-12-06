import { useState } from "react";
import type { Seat } from "../api/client";
import { count } from "../counting";
import { forTwo, type Gathering, wordsAt } from "../gathering";
import { hasFood, type Meal, tableTitle } from "../meal";
import { markOf, useTheme } from "../themes";
import { dishArt } from "./dishArt";

// The table: the host and each household that is coming. A seat with dishes shows a plate for each dish; a seat with none
// shows the look's mark of its number, one. The host's places come first, then this household's own (they glow), then
// every other household's. A tap on a place says who is coming. `meal`: what the table is called. `gathering`: whom the
// event is for, in the words; for one person, a small table for two. `landing`: this household has just replied, and its
// places drop into place.
export function DinnerTable({
  table,
  meal,
  gathering,
  landing = false,
}: {
  table: Seat[];
  meal: Meal;
  gathering: Gathering;
  landing?: boolean;
}) {
  const theme = useTheme();
  const [pointed, setPointed] = useState<Seat | null>(null);
  const seats = [
    ...table.filter((seat) => seat.host),
    // (For the host, the host's seat is its own: it is not on the table twice.)
    ...table.filter((seat) => seat.yours && !seat.host),
    ...table.filter((seat) => !seat.host && !seat.yours),
  ];
  // A place: a dish on its plate, or the mark of a seat that has none, the host's too.
  const places = seats.flatMap((seat) =>
    seat.dishes.length
      ? seat.dishes.map((dish) => ({ seat, key: dish.key, art: dishArt(dish.drawing), what: dish.label as string | null }))
      : [{ seat, key: "mark", art: markOf(theme, seat.number ?? 0), what: null }],
  );
  const food = hasFood(meal);
  const guests = table.filter((seat) => !seat.host).length;
  const words = wordsAt(gathering, guests);
  const two = forTwo(gathering, guests);
  let dropped = 0;

  // The help over the table ends with the tap hint. The line under it is quiet until a tap, then says who it is.
  let who = "";
  if (!places.length) who = food ? "No dishes yet." : "No one yet.";
  else if (pointed) who = pointed.host ? words.host(pointed.household) : words.guest(pointed);
  const help = places.length ? `${words.help(food)} ${words.tap(food)}` : words.help(food);

  return (
    <>
      <div className="table-head">
        <h3 id="table-title">{(two && words.title) || tableTitle(meal)}</h3>
        <p className="help">{help}</p>
      </div>
      <ul className={two ? "table-top for-two" : "table-top"} aria-labelledby="table-title">
        {places.map(({ seat, key, art, what }) => {
          const drops = seat.yours && landing;
          const classes = [
            "plate",
            what === null && "mark",
            seat.host && "host",
            seat.yours && "mine",
            drops && "landing",
            pointed?.household === seat.household && "picked",
          ];
          return (
            <li key={`${seat.household}/${key}`}>
              <button
                type="button"
                className={classes.filter(Boolean).join(" ")}
                style={drops ? { animationDelay: `${0.3 + dropped++ * 0.3}s` } : undefined}
                aria-label={words.place(seat.household, what)}
                onClick={() => {
                  count("plate-tapped");
                  setPointed(seat);
                }}
              >
                <svg viewBox="0 0 64 64" aria-hidden="true">
                  {art}
                </svg>
                {what !== null && <span className="what">{what}</span>}
                <span className="who">{seat.household}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p id="table-who" aria-live="polite">
        {who}
      </p>
    </>
  );
}
