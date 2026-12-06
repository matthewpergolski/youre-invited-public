import type { Meta, StoryObj } from "@storybook/react-vite";
import { dishes, hostSeat, seat } from "../made-up";
import { DishPicker } from "./DishPicker";

// The dish question by itself. Made-up households only.
const meta = {
  component: DishPicker,
  decorators: [
    (Story) => (
      <main className="page">
        <section className="card">
          <div className="field">
            <Story />
          </div>
        </section>
      </main>
    ),
  ],
  args: {
    words: "What is your family bringing?",
    takenBy: (dish: string, household: string) => `${dish}, taken by the ${household} family`,
    dishes,
    table: [hostSeat],
    picked: [],
    onPick: () => {},
    otherDetail: "",
    onOtherDetail: () => {},
  },
} satisfies Meta<typeof DishPicker>;

export default meta;
type Story = StoryObj<typeof meta>;

// No other household has replied: every dish is open.
export const NothingTaken: Story = {};

// Some dishes are taken, some are shared, and this household has picked two.
export const SomeTaken: Story = {
  args: {
    picked: ["pumpkin pie", "other"],
    otherDetail: "Glazed ham",
    table: [
      hostSeat,
      seat("Birch", "Karl", [
        ["salad", "Salad"],
        ["dessert", "Another dessert"],
      ]),
      seat("Cedar", "Ann", [
        ["rolls", "Rolls and butter"],
        ["dessert", "Another dessert"],
        ["other", "Cheese board"],
      ]),
    ],
  },
};
