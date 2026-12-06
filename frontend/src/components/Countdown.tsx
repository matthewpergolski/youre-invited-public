import { useEffect, useState } from "react";
import { type Left, timeLeft } from "../when";

// Two pairs, so that a narrow row puts one pair under the other (styles.css, .bigcount-tiles).
const PAIRS: (keyof Left)[][] = [
  ["days", "hours"],
  ["minutes", "seconds"],
];

// The large countdown to the event's start, for a household that is coming and for the host. It ticks once a
// second while it is on the page. A number that changes drops into place (the page's styles leave that out for
// a person who asked for less motion). `name`: the event's name, for a screen reader.
export function Countdown({ startsAt, name }: { startsAt: string; name: string }) {
  // The clock only says "look again": what is left is worked out from the start each time the countdown is
  // drawn, so an event whose start changes never shows the old event's numbers.
  const [, lookAgain] = useState(0);
  useEffect(() => {
    const ticking = setInterval(() => lookAgain((count) => count + 1), 1000);
    return () => clearInterval(ticking);
  }, []);
  const left = timeLeft(startsAt);
  return (
    <div className="bigcount" role="timer" aria-label={`Time until ${name}`}>
      <p className="bigcount-lead">{left ? "It starts in" : "It is time. Come on in."}</p>
      {left && (
        <div className="bigcount-tiles">
          {PAIRS.map((pair) => (
            <div className="bigcount-pair" key={pair[0]}>
              {pair.map((unit) => (
                <div key={unit}>
                  {/* The key is the number: a new number is a new element, so its small drop plays again. */}
                  <b key={left[unit]} className="turn">
                    {unit === "days" ? left[unit] : String(left[unit]).padStart(2, "0")}
                  </b>
                  <span>{left[unit] === 1 ? unit.slice(0, -1) : unit}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
