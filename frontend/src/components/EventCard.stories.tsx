import type { Meta, StoryObj } from "@storybook/react-vite";
import { supper } from "../made-up";
import { EventCard } from "./EventCard";

// The card in each state worth seeing. Made-up events only.
const meta = {
  component: EventCard,
  decorators: [
    (Story) => (
      <main className="page">
        <Story />
      </main>
    ),
  ],
} satisfies Meta<typeof EventCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Supper: Story = {
  args: { event: supper },
};

// A long name wraps inside the card; it does not run off it.
export const LongName: Story = {
  args: {
    event: {
      ...Supper.args.event,
      name: "The Birch and Rowan Families' Fortieth Anniversary Midsummer Celebration",
      place_line: "At the Cedar family's lake house, on the north shore, past the second bridge.",
    },
  },
};
