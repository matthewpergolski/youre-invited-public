import type { Meta, StoryObj } from "@storybook/react-vite";
import type { HiddenRow, InvitationRow } from "../api/client";
import { InvitationsList } from "./InvitationsList";

// The host's list, from made-up rows and no server: open ones with replies and with none, one not shared yet, and one
// whose day has passed, each in its own look, two hidden ones (one the site keeps), and the menus a new one can start
// from. A page with no invitation behind it wears no theme.
const supper: InvitationRow = {
  id: 4,
  name: "Harvest Supper",
  day: "Friday, October 3, 2031, at 6 pm Central",
  theme: "thanksgiving",
  open: true,
  ready: true,
  share: { link: "https://made-up.example/?k=made-up", message: { subject: "Harvest Supper", text: "You're invited to Harvest Supper." } },
  replied: 10,
  people: 21,
  not_coming: 3,
  no_number: 0,
  still_to_reply: 2,
  gathering: "families",
};
const rows: InvitationRow[] = [
  supper,
  {
    ...supper,
    id: 7,
    name: "Winter Tea at the Lakeside Cabin",
    day: "Saturday, December 20, 2031, at 2 pm Central",
    theme: "christmas-santa",
    replied: 0,
    people: 0,
    not_coming: 0,
  },
  {
    ...supper,
    id: 5,
    name: "",
    day: "Sunday, June 29, 2031, at 6 pm Central",
    theme: "birthday",
    ready: false,
    share: null,
    replied: 0,
    people: 0,
    not_coming: 0,
  },
  {
    ...supper,
    id: 8,
    name: "Fourth on the Porch",
    day: "Friday, July 4, 2031, at 5 pm Central",
    theme: "independence-day",
    replied: 4,
    people: 9,
    not_coming: 1,
  },
  { ...supper, id: 6, name: "Spring Brunch", theme: "easter-spring", open: false, share: null, replied: 7, people: 12, not_coming: 2 },
];
const hidden: HiddenRow[] = [
  {
    id: 9,
    name: "Fall Picnic by the River",
    day: "Saturday, September 6, 2031, at 1 pm Central",
    theme: "thanksgiving",
    hidden_on: "2031-11-24",
    replied: 6,
    feedback: 2,
    picture: true,
    has_copy: true,
    kept: false,
  },
  {
    id: 3,
    name: "Thanksgiving 2030",
    day: "Thursday, November 28, 2030, at 4 pm Central",
    theme: "thanksgiving",
    hidden_on: "2031-11-20",
    replied: 12,
    feedback: 0,
    picture: false,
    has_copy: true,
    kept: true,
  },
];
const dish = (key: string, label: string) => ({ key, label, shared: false, host: false });
const suggestions = [
  { group: "thanksgiving", label: "Thanksgiving", theme: "thanksgiving", dishes: [dish("turkey", "Turkey"), dish("pie", "Pumpkin pie")] },
  { group: "christmas", label: "Christmas", theme: "christmas-santa", dishes: [dish("ham", "Ham"), dish("rolls", "Rolls")] },
];

const meta = {
  component: InvitationsList,
  parameters: { neutral: true },
  decorators: [
    (Story) => (
      <main className="page">
        <Story />
      </main>
    ),
  ],
  beforeEach() {
    const real = globalThis.fetch;
    const served = async () => new Response(JSON.stringify({ invitations: rows, hidden, suggestions }), { status: 200 });
    globalThis.fetch = Object.assign(served, { preconnect: real.preconnect });
    return () => {
      globalThis.fetch = real;
    };
  },
} satisfies Meta<typeof InvitationsList>;

export default meta;

export const YourInvitations: StoryObj<typeof meta> = {};
