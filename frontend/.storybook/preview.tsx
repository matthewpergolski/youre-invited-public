import type { Preview } from "@storybook/react-vite";
import { type ReactNode, useLayoutEffect } from "react";
import { supper } from "../src/made-up";
import { THEMES, ThemeContext, useWornTheme } from "../src/themes";
import "../src/styles.css";

// Stories draw an invitation's parts, in the page's own look. A story with `parameters.neutral` draws a page with no
// invitation behind it (the host's list): it has no occasion, and so the neutral look. The time of day is the made-up
// event's.
function PageOwnLook({ neutral, children }: { neutral: boolean; children: ReactNode }) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (neutral) delete root.dataset.occasion;
    else root.dataset.occasion = "thanksgiving";
  }, [neutral]);
  return (
    <ThemeContext.Provider value={useWornTheme(THEMES[0].key, supper.time_of_day, supper.gathering)}>{children}</ThemeContext.Provider>
  );
}

const preview: Preview = {
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story, { parameters }) => (
      <PageOwnLook neutral={parameters.neutral === true}>
        <Story />
      </PageOwnLook>
    ),
  ],
};

export default preview;
