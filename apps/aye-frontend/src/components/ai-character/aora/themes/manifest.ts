// Aye adaptation: excludes catalogue entries and renderers outside Circle and Mochi.
/**
 * Every theme the engine ships, as the core knows it before any is loaded:
 * its names, the ids it owns and how to load it.
 *
 * This is the only per-theme data in the core. A theme's art, skins, cast and
 * stored face data live in its own entry (`@aora-bot/engine/themes/<id>`),
 * which `loadTheme` imports on demand. The ids are here so the core can tell
 * an id that needs its theme from an id nobody knows, and so a host can load
 * the theme before drawing. Nothing in this module may import the rest of the
 * engine: the core's own modules read it.
 */

/** A theme as the manifest records it. */
export interface ThemeManifestEntry {
  readonly id: string;
  readonly name: { readonly en: string; readonly zh: string };
  /** Shape ids the theme draws. */
  readonly shapes: readonly string[];
  /** Of those, the ones the default lists show; the rest are reached through the theme. */
  readonly listedShapes: readonly string[];
  /** Cast member ids the theme names. */
  readonly cast: readonly string[];
  /**
   * Every card the theme shows, in its order: its definition's `cast`,
   * borrowed core members included. A page reserves one slot per card
   * before the theme loads.
   */
  readonly cards: readonly string[];
  /** Variants the theme adds to a style series. */
  readonly variants: readonly { readonly style: string; readonly variant: string }[];
  /** Palette colours the theme adds. */
  readonly colors: readonly string[];
  /** The theme's entry, loaded on demand. */
  readonly load: () => Promise<unknown>;
}

/** Ids of a theme whose members wear shapes of the same name, as the lab drew them. */
export const THEME_MANIFEST: readonly ThemeManifestEntry[] = [];
export type BuiltinThemeId = string;
export type ThemeShapeId = string;
export type ThemeColorId = string;
