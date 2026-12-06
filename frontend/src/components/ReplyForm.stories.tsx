import type { Meta, StoryObj } from "@storybook/react-vite";
import { aReply, builtIn, dishes, drink, hostSeat, seat, stayOver, supper } from "../made-up";
import { EventCard } from "./EventCard";
import { ReplyForm } from "./ReplyForm";

// The reply form, in the card, in each state worth seeing. Made-up households only. Nothing is sent.
const meta = {
  component: ReplyForm,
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
    gathering: "families",
    questions: builtIn,
    stamp: "made-up-mark",
    dishes,
    table: [hostSeat],
    earlier: null,
    send: async () => ({ refused: "This is a story: nothing is sent." }),
    onSaved: () => {},
    onRefused: () => {},
  },
} satisfies Meta<typeof ReplyForm>;

export default meta;
type Story = StoryObj<typeof meta>;

// A guest who has just opened the link: one question.
export const AtFirst: Story = {};

// A household that changes its reply: every question open, with other households' dishes taken.
export const ChangingAReply: Story = {
  args: {
    questions: [...builtIn, stayOver, drink],
    earlier: aReply({ dishes: ["salad", "dessert", "other"], other_detail: "Glazed ham", answers: { "q-stay": "yes" } }),
    table: [
      hostSeat,
      seat(
        "Birch",
        "Karl and Ute",
        [
          ["salad", "Salad"],
          ["dessert", "Another dessert"],
          ["other", "Glazed ham"],
        ],
        true,
      ),
      seat("Cedar", "Ann and Tom", [
        ["rolls", "Rolls and butter"],
        ["dessert", "Another dessert"],
      ]),
      seat("Maple", "Lee", [
        ["pumpkin pie", "Pumpkin pie"],
        ["other", "Other"],
      ]),
    ],
    onKeep: () => {},
  },
};

// A household that said No before: the last name, and Reply.
export const NotComing: Story = {
  args: { earlier: aReply({ coming: false, headcount: 0, names: null, dishes: [] }), onKeep: () => {} },
};
