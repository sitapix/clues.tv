import { LocalStorageKey } from "./ui-constants";

// these are what it says next to the slider. 100% is the usual size, and it's already a little larger than what everything was designed at (see ui-scale.ts)
export const DEFAULT_UI_SCALE = 100;
export const MIN_UI_SCALE = 50;
// any larger, and the lobby and the home page wouldn't fit on a TV anymore
export const MAX_UI_SCALE = 130;
export const UI_SCALE_STEP = 5;

// what's 100% now used to be called 115%
export const USUAL_SIZE_PERCENT = 115;

type SavedSettings = Record<string, string | undefined>;

const parseScale = (savedScale: string | undefined) => parseInt(savedScale ?? "", 10);

export const getUIScaleKey = (isBigScreen: boolean) => (isBigScreen ? LocalStorageKey.BigScreenUIScale : LocalStorageKey.UIScale);

export function getSavedUIScale(settings: SavedSettings, isBigScreen: boolean): number {
    const scale = parseScale(settings[getUIScaleKey(isBigScreen)]);

    if (scale >= MIN_UI_SCALE && scale <= MAX_UI_SCALE) {
        return scale;
    }

    const oldScale = parseScale(settings[isBigScreen ? LocalStorageKey.OldBigScreenUIScale : LocalStorageKey.OldUIScale]);

    // whoever picked a size before that changed should still get what they picked. 100% only ever meant that they didn't want anything special
    if (Number.isNaN(oldScale) || oldScale === DEFAULT_UI_SCALE) {
        return DEFAULT_UI_SCALE;
    }

    const sameSize = Math.round((oldScale * 100) / USUAL_SIZE_PERCENT / UI_SCALE_STEP) * UI_SCALE_STEP;
    return Math.min(Math.max(sameSize, MIN_UI_SCALE), MAX_UI_SCALE);
}
