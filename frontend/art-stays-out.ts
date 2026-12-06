import type { Plugin } from "vite";

// The page's main bundle must hold no theme's folder, and not the look picker's mascots: each guest would then download
// that art. A build that lets one in fails here, on the host as well.
type Built = { type: string; imports?: string[]; moduleIds?: string[]; facadeModuleId?: string | null };

const THEME_ART = /\/src\/themes\/([a-z-]+\/|mascots\.generated\.ts$)/;

export function themeModulesInMain(bundle: Record<string, Built>, entry: string): string[] {
  const main = Object.values(bundle).find((one) => one.type === "chunk" && one.facadeModuleId?.endsWith(entry));
  if (!main) return [];
  const seen = new Set<Built>();
  const walk = (chunk: Built | undefined) => {
    if (!chunk || seen.has(chunk)) return;
    seen.add(chunk);
    for (const name of chunk.imports ?? []) walk(bundle[name]);
  };
  walk(main);
  return [...seen].flatMap((chunk) => chunk.moduleIds ?? []).filter((id) => THEME_ART.test(id));
}

export function artStaysOut(entry: string): Plugin {
  return {
    name: "theme-art-stays-out-of-the-main-bundle",
    apply: "build",
    generateBundle(_options, bundle) {
      const found = themeModulesInMain(bundle as unknown as Record<string, Built>, entry);
      if (found.length)
        this.error(
          `A theme's art is in the main bundle. Only themes/registry.generated.ts may import a theme folder, and only the look picker the mascots, with import():\n${found.join("\n")}`,
        );
    },
  };
}
