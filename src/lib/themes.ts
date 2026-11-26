/**
 * Themes are one-click looks in the design panel. Each sets style defaults and
 * pulls in a built-in skill that tells the AI how to build in that style.
 */
export type ThemeDef = {
  key: string;
  name: string;
  description: string;
  /** Built-in skill key added to every build while the theme is on. */
  skill: string;
  defaults: { primary: string; background: string; font: string; layout: string };
  /** Swatches for the theme card preview. */
  swatch: [string, string, string];
};

export const THEMES: ThemeDef[] = [
  {
    key: "immersive-portal",
    name: "Immersive world portal",
    description: "Scroll through a living world: depth, a sci-fi HUD and cinematic chapters — for launches, games and brand universes.",
    skill: "immersive-portal",
    defaults: { primary: "#9ad8ff", background: "#060914", font: "Unbounded", layout: "Immersive scroll portal" },
    swatch: ["#060914", "#1d3b78", "#9ad8ff"],
  },
];

export function themeByKey(key: string | undefined | null): ThemeDef | undefined {
  return key ? THEMES.find((t) => t.key === key) : undefined;
}
