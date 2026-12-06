import type { Meta, StoryObj } from "@storybook/react-vite";
import { aHost, aHousehold, builtIn, stayOver, supper } from "../made-up";
import { EventCard } from "./EventCard";
import { EventPanel } from "./EventPanel";
import { HostBar, type Panel } from "./HostBar";
import { HouseholdsPanel } from "./HouseholdsPanel";
import { LinksPanel } from "./LinksPanel";
import { MenuPanel } from "./MenuPanel";
import { QuestionsPanel } from "./QuestionsPanel";

const setEmail = async () => ({ host: aHost() });
const testEmail = async () => null;
// The address box of the host of one invitation: the story and the test keep the view as it is.
const noAddress = async () => ({ refused: "Made up: nothing is sent." });

// Host mode's three parts, above the card as the host sees them. Made-up households only. Nothing is sent.
const host = aHost({
  counts: [
    {
      key: "q-stay",
      words: "Will you stay over?",
      said: [
        { answer: "yes", households: 1 },
        { answer: "no", households: 0 },
      ],
      none: 0,
    },
  ],
});

// `one`: the host of this invitation alone, who has no list and no admin link.
function Shown({ panel, editing = false, one = false }: { panel: Panel | null; editing?: boolean; one?: boolean }) {
  const above = (
    <>
      <HostBar site={host.site} version={host.version} admin={!one} eventName={host.event.name} open={panel} onOpen={() => {}} />
      {panel === "links" && (
        <LinksPanel
          site={host.site}
          links={one ? { ...host.links, admin: null } : host.links}
          onHostLink={one ? undefined : async () => ({ link: host.links.host })}
          message={host.message}
          when={host.event.when_line}
          onKeepDates={async () => null}
          onGuest={() => {}}
        />
      )}
      {panel === "menu" && (
        <MenuPanel
          key={String(editing)}
          meal={host.event.meal}
          menu={host.menu}
          stillOpen={host.open_dishes.length}
          drawings={host.drawings}
          change={async () => ({ host })}
          onChanged={() => {}}
        />
      )}
      {panel === "event" && (
        <EventPanel
          event={host.event}
          inUse={host.event}
          replied={host.totals.replied}
          change={async () => ({ refused: "", field: "" })}
          onLost={() => {}}
          draft={null}
          onEdit={() => {}}
          onTry={() => {}}
          onBuiltIn={() => {}}
          onNotThis={() => {}}
          onDiscard={() => {}}
          onClose={() => {}}
        />
      )}
      {panel === "questions" && (
        <QuestionsPanel questions={host.questions} counts={host.counts} change={async () => ({ host })} onChanged={() => {}} />
      )}
      {panel === "replies" && (
        <HouseholdsPanel
          host={host}
          questions={[...builtIn, stayOver]}
          change={async () => ({ host })}
          onChanged={() => {}}
          setOwn={async () => ({ host })}
          setEmail={setEmail}
          testEmail={testEmail}
          setReplyTo={noAddress}
          clearReplyTo={noAddress}
          onView={() => {}}
          onDelete={() => {}}
          onReply={() => {}}
        />
      )}
    </>
  );
  return (
    <main className="page">
      <EventCard event={supper} yours={one ? undefined : { go: async () => null }} above={above} />
    </main>
  );
}

const meta = { component: Shown } satisfies Meta<typeof Shown>;

export default meta;
type Story = StoryObj<typeof meta>;

// The bar alone: no panel is open.
export const TheBar: Story = { args: { panel: null } };

// Links only sends: the message, and the two links.
export const TheEvent: Story = { args: { panel: "event" } };

export const Links: Story = { args: { panel: "links" } };

// Links for the host of this invitation alone: its own two links, and no list, admin link, or button to make a link.
export const LinksForTheHostOfOne: Story = { args: { panel: "links", one: true } };

// Replies: every household once. One has not replied, one is coming, one replied without being on the list.
export const Replies: Story = { args: { panel: "replies" } };

// The menu, read only: a card for each dish, with its picture and who brings it.
export const TheMenu: Story = { args: { panel: "menu" } };

// The questions, read only: the built-in ones, then the host's own, each with one label.
export const TheQuestions: Story = { args: { panel: "questions" } };

// A list with no household yet.
export const NobodyYet: Story = {
  args: { panel: "replies" },
  render: () => (
    <main className="page">
      <EventCard
        event={supper}
        above={
          <HouseholdsPanel
            host={aHost({
              households: [aHousehold("Cedar")],
              listed: 1,
              waiting: ["Cedar"],
              totals: { replied: 0, coming: 0, not_coming: 0, people: 0, guests: 0, no_number: 0 },
            })}
            questions={builtIn}
            change={async () => ({ host })}
            onChanged={() => {}}
            setOwn={async () => ({ host })}
            setEmail={setEmail}
            testEmail={testEmail}
            setReplyTo={noAddress}
            clearReplyTo={noAddress}
            onView={() => {}}
            onDelete={() => {}}
            onReply={() => {}}
          />
        }
      />
    </main>
  ),
};
