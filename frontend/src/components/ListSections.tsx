import type { ReactNode } from "react";

// A list of invitations in two sections: Coming up, the ones still on, and under it Earlier, the ones that are over. Each
// section keeps the order it is given. A section with nothing in it has no heading; with nothing coming up, the list says so.
export function bySection<Row>(rows: readonly Row[], over: (row: Row) => boolean): { comingUp: Row[]; earlier: Row[] } {
  return { comingUp: rows.filter((row) => !over(row)), earlier: rows.filter(over) };
}

// Earlier starts folded, a button with its count, as Hidden is; with nothing coming up, it starts open, or the list
// would show nothing. `earlierOpen` is null until a tap chooses.
export function ListSections<Row extends { id: number }>({
  comingUp,
  earlier,
  earlierOpen,
  setEarlierOpen,
  listClass,
  tile,
}: {
  comingUp: Row[];
  earlier: Row[];
  earlierOpen: boolean | null;
  setEarlierOpen: (open: boolean) => void;
  listClass: string;
  tile: (row: Row) => ReactNode;
}) {
  const open = earlierOpen ?? comingUp.length === 0;
  return (
    <>
      {comingUp.length === 0 && earlier.length > 0 && <p className="help list-nothing">Nothing coming up.</p>}
      {comingUp.length > 0 && (
        <>
          <h2 className="links-title list-section" id="invitations-coming-up">
            Coming up
          </h2>
          <ul className={listClass} aria-labelledby="invitations-coming-up">
            {comingUp.map(tile)}
          </ul>
        </>
      )}
      {earlier.length > 0 && (
        <>
          <h2 className="list-section-fold" id="invitations-earlier">
            <button
              type="button"
              className="list-fold"
              aria-expanded={open}
              aria-controls="invitations-earlier-rows"
              onClick={() => setEarlierOpen(!open)}
            >
              Earlier ({earlier.length})
            </button>
          </h2>
          {open && (
            <ul id="invitations-earlier-rows" className={listClass} aria-labelledby="invitations-earlier">
              {earlier.map(tile)}
            </ul>
          )}
        </>
      )}
    </>
  );
}
