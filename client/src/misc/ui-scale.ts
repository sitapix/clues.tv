import { isTV } from "./device";
import { LocalStorageKey } from "./ui-constants";

export const DEFAULT_UI_SCALE = 100;
export const MIN_UI_SCALE = 50;
export const MAX_UI_SCALE = 150;

// the big screen is always designed to look like this, no matter how large it really is. at 1080p, that's 24px
const BIG_SCREEN_WIDTH_REM = 80;
const BIG_SCREEN_HEIGHT_REM = 45;

// a window this small is on a phone or off to the side of a desktop. scaling down to fit would make everything unreadable, so anything that's able
// to scroll does that instead
const COMPACT_SCREEN_QUERY = "(max-width: 1100px), (max-height: 480px)";

// nobody can scroll from the couch, so a TV always has to fit everything. the stylesheets for the lobby and the menu know about this from a class
const isCompactScreen = () => !isTV && window.matchMedia(COMPACT_SCREEN_QUERY).matches;

type HostView = "home" | "scrollable" | "board";

let isBigScreen = false;
let hostView: HostView = "board";

export function setIsBigScreen(isBig: boolean) {
    isBigScreen = isBig;
    applyUIScale();
}

// the lobby and the menu can scroll. the board can't, so it always has to fit
export function setHostView(view: HostView) {
    hostView = view;
    applyUIScale();
}

export function watchScreenSize() {
    const compactScreen = window.matchMedia(COMPACT_SCREEN_QUERY);
    compactScreen.addEventListener("change", applyUIScale);
    return () => compactScreen.removeEventListener("change", applyUIScale);
}

const getStorageKey = () => (isBigScreen ? LocalStorageKey.BigScreenUIScale : LocalStorageKey.UIScale);

export function getUIScale(): number {
    const storedScale = parseInt(localStorage[getStorageKey()], 10);

    if (!Number.isNaN(storedScale) && storedScale >= MIN_UI_SCALE && storedScale <= MAX_UI_SCALE) {
        return storedScale;
    }

    return DEFAULT_UI_SCALE;
}

export function updateUIScale(scale: number) {
    localStorage[getStorageKey()] = scale;
    applyUIScale();
}

function tvHomeScale(scale: number) {
    // one-off: at 1080p, 32px instead of the board's 24px leaves 5% on either side of the two cards
    const home = (DEFAULT_UI_SCALE * 4) / 3;
    if (scale <= DEFAULT_UI_SCALE) {
        return (scale / DEFAULT_UI_SCALE) * home;
    }

    // both cards just fit at 150%. spread the remaining room over every step up to it
    const progress = (scale - DEFAULT_UI_SCALE) / (MAX_UI_SCALE - DEFAULT_UI_SCALE);
    return home + progress * (MAX_UI_SCALE - home);
}

export function applyUIScale() {
    const atHome = isBigScreen && hostView === "home";
    const tvHome = atHome && isTV;
    const desktopHome = atHome && !isTV;
    const scale = getUIScale();
    const isCompact = isCompactScreen();
    document.documentElement.classList.toggle("compact-screen", isCompact);
    document.documentElement.classList.toggle("desktop-home", desktopHome);
    document.documentElement.classList.toggle("tv-home", tvHome);

    // nobody is close enough to a TV to notice that its text is too small until it's too late. so it grows along with the screen
    if (isBigScreen && (hostView === "board" || !isCompact)) {
        const fitted = `min(100vw / ${BIG_SCREEN_WIDTH_REM}, 100vh / ${BIG_SCREEN_HEIGHT_REM})`;
        // on a laptop the browser's bars can take a lot of height. keep the home page at least as large as the browser's text before applying their scale
        const size = desktopHome ? `max(100%, ${fitted})` : fitted;
        const fittedScale = tvHome ? tvHomeScale(scale) : scale;
        document.documentElement.style.fontSize = `calc(${size} * ${fittedScale / 100})`;
        return;
    }

    document.documentElement.style.fontSize = scale === DEFAULT_UI_SCALE ? "" : `${scale}%`;
}
