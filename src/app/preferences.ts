const KEY = 'brain-tornado.preferences';

export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

/** Seconds; 0 switches it off. The page has the same choices. */
export const AUTO_SAVE_INTERVALS = [0, 30, 60, 300, 600, 1800] as const;

export interface Preferences {
  readonly theme: Theme;
  readonly map: boolean;
  readonly autoSave: number;
}

const DEFAULTS: Preferences = { theme: 'system', map: true, autoSave: 0 };

/** What the user has chosen on this device. Without storage, choices last as long as the page. */
export function readPreferences(): Preferences {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    return {
      theme: THEMES.find((theme) => theme === stored['theme']) ?? DEFAULTS.theme,
      map: typeof stored['map'] === 'boolean' ? stored['map'] : DEFAULTS.map,
      autoSave:
        AUTO_SAVE_INTERVALS.find((seconds) => seconds === stored['autoSave']) ?? DEFAULTS.autoSave,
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
