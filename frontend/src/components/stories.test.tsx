import { expect, test } from "bun:test";
import { composeStories } from "@storybook/react-vite";
import { render, screen } from "@testing-library/react";
import * as dinnerTable from "./DinnerTable.stories";
import * as dishPicker from "./DishPicker.stories";
import * as host from "./host.stories";
import * as replyForm from "./ReplyForm.stories";
import * as thanks from "./Thanks.stories";

// Each story is rendered as Storybook renders it, so a story cannot go stale without a test failing.
// For each component: its stories by name, and one thing each must show.
const told = {
  replyForm: { stories: composeStories(replyForm), names: ["AtFirst", "ChangingAReply", "NotComing"], shows: "Can you make it?" },
  dishPicker: { stories: composeStories(dishPicker), names: ["NothingTaken", "SomeTaken"], shows: "What is your family bringing?" },
  dinnerTable: {
    stories: composeStories(dinnerTable),
    names: ["Friends", "HostOnly", "NoDishes", "NoFood", "SeveralHouseholds", "TableForTwo"],
    // "The dinner table so far", or with no food "Who's coming so far"; a table for two, "Just the two of us".
    shows: / so far$|^Just the two of us$/,
  },
  host: {
    stories: composeStories(host),
    names: ["Links", "LinksForTheHostOfOne", "NobodyYet", "Replies", "TheBar", "TheEvent", "TheMenu", "TheQuestions"],
    shows: "Harvest Supper",
  },
  thanks: { stories: composeStories(thanks), names: ["Coming", "JustReplied", "NotComing", "OneMoreQuestion"], shows: "Thank you" },
};

for (const [component, { stories, names, shows }] of Object.entries(told)) {
  test(`every story of ${component} renders`, () => {
    expect(Object.keys(stories).sort()).toEqual(names);
    for (const [name, Story] of Object.entries(stories)) {
      const { unmount } = render(<Story />);
      // (At least once: the Event panel says the event's name too.)
      expect(screen.getAllByText(shows).length, name).toBeGreaterThan(0);
      unmount();
    }
  });
}
