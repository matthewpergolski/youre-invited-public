import type { Meta, StoryObj } from "@storybook/react-vite";
import { aReply, builtIn, calendar, dishes, drink, hostSeat, seat, stayOver, supper } from "../made-up";
import { EventCard } from "./EventCard";
import { Thanks } from "./Thanks";

// What a household sees once it has replied, in the card. Made-up households only. Nothing is sent.
const reply = aReply();
const meta = {
  component: Thanks,
  decorators: [
    (Story) => (
      <main className="page">
        <EventCard event={supper}>
          <Story />
        </EventCard>
      </main>
    ),
  ],
  args: {
    event: supper,
    reply,
    fresh: false,
    table: [hostSeat, seat("Birch", "Karl and Ute", [["salad", "Salad"]], true), seat("Cedar", "Ann", [["rolls", "Rolls and butter"]])],
    dishes,
    questions: builtIn,
    calendar,
    saveAnswers: async () => ({ refused: "This is a story: nothing is sent." }),
    onAnswered: () => {},
    onChange: () => {},
  },
} satisfies Meta<typeof Thanks>;

export default meta;
type Story = StoryObj<typeof meta>;

// A return visit of a household that is coming.
export const Coming: Story = {};

// Just after the reply: its own plates drop into place.
export const JustReplied: Story = { args: { fresh: true } };

// A household that is not coming: no table, no calendar link.
export const NotComing: Story = { args: { reply: aReply({ coming: false, headcount: 0, names: null, dishes: [] }) } };

// The host added a question after this household replied.
export const OneMoreQuestion: Story = {
  args: { questions: [...builtIn, stayOver, drink], reply: aReply({ answers: { "q-drink": "Cider" } }) },
};
