import type { StorybookConfig } from "@storybook/react-vite";

// Storybook shows each component by itself, in each of its states, with no server and no database.
//   bun run storybook         open it (port 6006)
//   bun run build-storybook   build it; the check command does this, so a story that breaks fails a check
const config: StorybookConfig = {
  stories: ["../src/**/*.stories.tsx"],
  framework: { name: "@storybook/react-vite", options: {} },
  core: { disableTelemetry: true },
  // The app's own build settings (where it writes, the /static/ address) are for the site, not for Storybook.
  viteFinal: (vite) => ({ ...vite, base: "./", build: { ...vite.build, manifest: false, rollupOptions: {} } }),
};

export default config;
