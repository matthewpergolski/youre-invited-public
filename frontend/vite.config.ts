import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { artStaysOut } from "./art-stays-out.ts";

// The build goes to the backend, which serves the page and names these files in it (backend/events/shell.py).
// The host serves the built files from its CDN, under /static/.
export default defineConfig({
  plugins: [react(), artStaysOut("src/main.tsx")],
  base: "/static/",
  build: {
    outDir: "../backend/web_build",
    emptyOutDir: true,
    // The list of built files, by a plain name: a host's bundle of the backend may leave out a folder that starts with a dot.
    manifest: "manifest.json",
    rollupOptions: { input: "src/main.tsx" },
  },
});
