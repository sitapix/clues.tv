import { isEnumValue } from "clues-shared";

import { LocalStorageKey } from "./ui-constants";

export const BACKGROUND_THEME_CHANGE_EVENT = "backgroundThemeChange";

export const BackgroundTheme = {
    Blue: "blue",
    Red: "red",
    Green: "green",
    Kaleidoscope: "kaleidoscope"
} as const;

export type BackgroundTheme = (typeof BackgroundTheme)[keyof typeof BackgroundTheme];

export const BACKGROUND_THEME_DISPLAY_NAMES: Record<BackgroundTheme, string> = {
    [BackgroundTheme.Blue]: "Blue",
    [BackgroundTheme.Red]: "Red",
    [BackgroundTheme.Green]: "Green",
    [BackgroundTheme.Kaleidoscope]: "Rainbow"
};

interface BackgroundThemeColors {
    backgroundColor: string;
    accentColor: string;
}

// a phone is darker, so that it's easy to read. these are the same colors with a dark blue mixed in, instead of putting that on top of everything, because
// safari gives its own bars the same color as whatever is all the way in the back. the page needs these before any of this has loaded (see index.html)
export const PHONE_BACKGROUND_THEME_COLORS: Record<BackgroundTheme, BackgroundThemeColors> = {
    [BackgroundTheme.Blue]: { backgroundColor: "#04044d", accentColor: "#02056b" },
    [BackgroundTheme.Red]: { backgroundColor: "#3c091c", accentColor: "#230013" },
    [BackgroundTheme.Green]: { backgroundColor: "#0a241f", accentColor: "#001313" },
    [BackgroundTheme.Kaleidoscope]: { backgroundColor: "#1b0949", accentColor: "#616174" }
};

// the loading page has these too
export const BACKGROUND_THEME_COLORS: Record<BackgroundTheme, BackgroundThemeColors> = {
    [BackgroundTheme.Blue]: { backgroundColor: "#0b0b9a", accentColor: "#060ce9" },
    [BackgroundTheme.Red]: { backgroundColor: "#9d1818", accentColor: "#5c0000" },
    [BackgroundTheme.Green]: { backgroundColor: "#1b5e20", accentColor: "#003300" },
    [BackgroundTheme.Kaleidoscope]: { backgroundColor: "#46178f", accentColor: "#ffffff" }
};

export const BACKGROUND_THEME_SWATCHES: Record<BackgroundTheme, string> = {
    [BackgroundTheme.Blue]: "#0b0b9a",
    [BackgroundTheme.Red]: "#9d1818",
    [BackgroundTheme.Green]: "#1b5e20",
    [BackgroundTheme.Kaleidoscope]: "linear-gradient(135deg, #8a5ab9 0%, #ff4a55 25%, #ffa70b 50%, #5faf3d 75%, #3a9ddd 100%)"
};

export function getBackgroundTheme(): BackgroundTheme {
    const storedTheme = localStorage.getItem(LocalStorageKey.BackgroundTheme);
    return isEnumValue(BackgroundTheme, storedTheme) ? storedTheme : BackgroundTheme.Blue;
}

export function updateBackgroundTheme(theme: BackgroundTheme) {
    localStorage[LocalStorageKey.BackgroundTheme] = theme;
    window.dispatchEvent(new Event(BACKGROUND_THEME_CHANGE_EVENT));
}

export function getBackgroundParticlesEnabled(): boolean {
    // these are on until someone turns them off
    return localStorage[LocalStorageKey.BackgroundParticles] !== "false";
}

export function updateBackgroundParticlesEnabled(enabled: boolean) {
    localStorage[LocalStorageKey.BackgroundParticles] = enabled ? "true" : "false";
    window.dispatchEvent(new Event(BACKGROUND_THEME_CHANGE_EVENT));
}
