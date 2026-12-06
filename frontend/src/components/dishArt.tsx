import type { ReactNode } from "react";

// The drawings a dish can have, by their names, each on a plate 64 units wide. They are those of today's page.
// The server says which one a dish has (its present name picks it, or the host does): the page only draws it.
const DRAWN: Record<string, ReactNode> = {
  turkey: (
    <>
      <ellipse cx="14" cy="32" rx="9" ry="14" fill="#8c3a12" />
      <ellipse cx="24" cy="20" rx="9" ry="15" fill="#c45c12" />
      <ellipse cx="32" cy="14" rx="8" ry="16" fill="#f0c14a" />
      <ellipse cx="40" cy="20" rx="9" ry="15" fill="#e08a2e" />
      <ellipse cx="50" cy="32" rx="9" ry="14" fill="#a33b14" />
      <ellipse cx="32" cy="46" rx="16" ry="12" fill="#6b3410" />
      <circle cx="32" cy="34" r="9" fill="#5a2c10" />
      <circle cx="29" cy="33" r="1.5" fill="#1a120c" />
      <path d="M37 33 L48 29 L37 39 Z" fill="#f0c14a" />
      <ellipse cx="35" cy="39" rx="2.4" ry="3.2" fill="#c4232a" />
      <path d="M24 56 L22 62 M40 56 L42 62" stroke="#e8b15a" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  cranberries: (
    <>
      <path d="M12 34 H52 L46 54 H18 Z" fill="#fffaf3" stroke="#c4b49a" strokeWidth="2" />
      <ellipse cx="32" cy="34" rx="16" ry="8" fill="#9a1e32" />
      <ellipse cx="26" cy="32" rx="5" ry="3" fill="#d45262" />
    </>
  ),
  "mashed potatoes": (
    <>
      <path d="M10 38 H54 L48 52 H16 Z" fill="#fffaf3" stroke="#c4b49a" strokeWidth="2" />
      <ellipse cx="32" cy="34" rx="18" ry="12" fill="#fffaf3" />
      <path d="M22 32 q10 -10 18 2" stroke="#e8b15a" strokeWidth="2" fill="none" />
    </>
  ),
  "sweet potatoes": (
    <>
      <path d="M10 38 H54 L48 52 H16 Z" fill="#fffaf3" stroke="#c4b49a" strokeWidth="2" />
      <ellipse cx="32" cy="34" rx="18" ry="11" fill="#e07a28" />
      <circle cx="26" cy="31" r="3" fill="#fffaf3" />
      <circle cx="35" cy="29" r="3" fill="#fffaf3" />
      <circle cx="40" cy="34" r="2.6" fill="#fffaf3" />
    </>
  ),
  "green bean casserole": (
    <>
      <rect x="8" y="30" width="48" height="20" rx="5" fill="#fffaf3" stroke="#c4b49a" strokeWidth="2" />
      <rect x="12" y="25" width="40" height="11" rx="4" fill="#5f8a3a" />
      <path d="M15 28 H49" stroke="#d9a441" strokeWidth="4" strokeLinecap="round" strokeDasharray="3 5" />
    </>
  ),
  corn: (
    <>
      <path d="M32 8 C18 20 14 40 24 58 C28 40 30 22 32 8 Z" fill="#6a8f3a" />
      <path d="M32 8 C46 20 50 40 40 58 C36 40 34 22 32 8 Z" fill="#4f7330" />
      <ellipse cx="32" cy="34" rx="9" ry="20" fill="#f0c14a" />
      <path d="M26 20 H38 M25 28 H39 M25 36 H39 M26 44 H38 M28 50 H36" stroke="#c9842e" strokeWidth="1.4" />
    </>
  ),
  salad: (
    <>
      <circle cx="22" cy="30" r="8" fill="#6a9a3a" />
      <circle cx="34" cy="27" r="9" fill="#86b34a" />
      <circle cx="44" cy="31" r="7" fill="#5f8a3a" />
      <circle cx="30" cy="30" r="2.5" fill="#c4232a" />
      <circle cx="41" cy="27" r="2.2" fill="#c4232a" />
      <path d="M8 34 H56 C54 48 44 54 32 54 C20 54 10 48 8 34 Z" fill="#fffaf3" stroke="#c4b49a" strokeWidth="2" />
    </>
  ),
  rolls: (
    <>
      <ellipse cx="20" cy="40" rx="12" ry="9" fill="#e8c27a" stroke="#b8893e" strokeWidth="1.5" />
      <ellipse cx="36" cy="34" rx="13" ry="10" fill="#f3d7a1" stroke="#b8893e" strokeWidth="1.5" />
      <ellipse cx="48" cy="44" rx="11" ry="8" fill="#d7a85a" stroke="#a97830" strokeWidth="1.5" />
    </>
  ),
  "pumpkin pie": (
    <>
      <circle cx="28" cy="36" r="18" fill="#e8c27a" stroke="#a97830" strokeWidth="2" />
      <circle cx="28" cy="36" r="11" fill="#c4511a" />
      <path d="M28 25 L28 36 L40 36 Z" fill="#f6efe2" opacity="0.55" />
      <path d="M46 14 L60 28 L48 34 Z" fill="#e8c27a" stroke="#a97830" strokeWidth="1.5" />
      <path d="M49 20 L55 27 L50 30 Z" fill="#c4511a" />
    </>
  ),
  dessert: (
    <>
      <path d="M12 46 L50 46 L50 26 Z" fill="#f3d7a1" stroke="#a97830" strokeWidth="2" />
      <path d="M12 46 L50 26 L50 32 L22 46 Z" fill="#7a3412" />
      <circle cx="46" cy="21" r="4" fill="#c4232a" />
    </>
  ),
  appetizer: (
    <>
      <path d="M8 46 L38 30 L38 46 Z" fill="#f0c14a" stroke="#c9842e" strokeWidth="2" />
      <circle cx="23" cy="42" r="2" fill="#c9842e" />
      <circle cx="32" cy="39" r="1.6" fill="#c9842e" />
      <rect x="42" y="22" width="14" height="13" rx="3" fill="#e8c27a" stroke="#b8893e" strokeWidth="1.5" />
      <rect x="44" y="38" width="14" height="10" rx="3" fill="#e8c27a" stroke="#b8893e" strokeWidth="1.5" />
    </>
  ),
  drinks: (
    <>
      <path d="M22 10 H42 L38 38 C37 45 27 45 26 38 Z" fill="#f6efe2" stroke="#c4b49a" strokeWidth="2" />
      <path d="M24 22 H40 L38 38 C37 44 27 44 26 38 Z" fill="#9a1e32" />
      <path d="M32 44 V54 M24 55 H40" stroke="#c4b49a" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  "covered dish": (
    <>
      <path d="M12 44 C12 28 22 20 32 20 C42 20 52 28 52 44 Z" fill="#d9d2c4" stroke="#a89f8e" strokeWidth="2" />
      <circle cx="32" cy="17" r="3.5" fill="#a89f8e" />
      <rect x="8" y="44" width="48" height="5" rx="2.5" fill="#a89f8e" />
    </>
  ),
};

export function dishArt(drawing: string): ReactNode {
  return DRAWN[drawing] ?? DRAWN["covered dish"];
}
