import type { Meta, StoryObj } from "@storybook/react-vite";
import { hostSeat, seat } from "../made-up";
import { DinnerTable } from "./DinnerTable";

// The table by itself. Made-up households only.
const meta = {
  component: DinnerTable,
  decorators: [
    (Story) => (
      <main className="page">
        <section className="card">
          <div className="thanks">
            <Story />
          </div>
        </section>
      </main>
    ),
  ],
} satisfies Meta<typeof DinnerTable>;

export default meta;
type Story = StoryObj<typeof meta>;

// Only the host's dishes are on the table.
export const HostOnly: Story = { args: { table: [hostSeat], meal: "dinner", gathering: "families" } };

// Several households, with this household's own plates glowing. A dish with no drawing of its own has the covered dish.
export const SeveralHouseholds: Story = {
  args: {
    meal: "dinner",
    gathering: "families",
    table: [
      hostSeat,
      seat("Birch", "Karl and Ute", [
        ["salad", "Salad"],
        ["dessert", "Another dessert"],
      ]),
      seat(
        "Cedar",
        "Ann and Tom",
        [
          ["rolls", "Rolls and butter"],
          ["other", "Glazed ham"],
        ],
        true,
      ),
      seat("Maple", "Lee", [
        ["pumpkin pie", "Pumpkin pie"],
        ["drinks", "Drinks"],
        ["mashed potatoes", "Mashed potatoes"],
      ]),
    ],
  },
};

// No dish at all: an event whose host brings nothing, before any reply. The host has a place with the host's mark.
export const NoDishes: Story = { args: { table: [{ ...hostSeat, dishes: [], number: 0 }], meal: "dinner", gathering: "families" } };

// No food: the host and each household that is coming have a place with the look's mark of its number, and the title
// says who is coming.
export const NoFood: Story = {
  args: {
    meal: "none",
    gathering: "families",
    table: [
      { ...hostSeat, dishes: [], number: 0 },
      seat("Birch", "Karl and Ute", [], false, 1),
      seat("Cedar", "Ann and Tom", [], true, 2),
      seat("Featherstonehaugh-Montgomery-Abernathy", "Penelope", [], false, 3),
      seat("Maple", "Lee", [], false, 4),
    ],
  },
};

// Friends, with a dish each: the words name each guest, not a family.
export const Friends: Story = {
  args: {
    meal: "dinner",
    gathering: "friends",
    table: [hostSeat, seat("Rowan", "Sky", [["salad", "Salad"]], true, 0), seat("Birch", "Karl", [["drinks", "Drinks"]], false, 1)],
  },
};

// Just one person, with no food: a small round table for two, the host's place first.
export const TableForTwo: Story = {
  args: {
    meal: "none",
    gathering: "one",
    table: [{ ...hostSeat, dishes: [], number: 0 }, seat("Rowan", "", [], true, 1)],
  },
};
