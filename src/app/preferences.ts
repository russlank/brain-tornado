const KEY = 'brain-tornado.preferences';

export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

export interface Preferences {
  readonly theme: Theme;
  readonly map: boolean;
}

const DEFAULTS: Preferences = { theme: 'system', map: true };

/** What the user has chosen on this device. Without storage, choices last as long as the page. */
export function readPreferences(): Preferences {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    return {
      theme: THEMES.find((theme) => theme === stored['theme']) ?? DEFAULTS.theme,
      map: typeof stored['map'] === 'boolean' ? stored['map'] : DEFAULTS.map,
    };
  } catch {
    return DEFAULTS;
  }
}

export function storePreferences(preferences: Preferences): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(preferences));
  } catch {
    // Not worth a message: the choice is in effect, only not remembered.
  }
}
