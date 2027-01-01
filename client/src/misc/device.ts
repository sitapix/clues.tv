import { isMobile as isMobileBrowser, isSmartTV, isTablet as isTabletBrowser } from "react-device-detect";

// a lot of TVs run android, and their browsers say that they're a tablet. but nobody can touch a TV from the couch
const hasTouchScreen = navigator.maxTouchPoints > 0;

// something they're holding: a phone or a tablet
export const isMobile = isMobileBrowser && hasTouchScreen;
export const isTablet = isTabletBrowser && hasTouchScreen;

// plenty of TVs say that they're only 960 pixels wide, no matter how sharp they are. a computer's screen is larger than that, even if its window isn't
const MAX_TV_SCREEN_WIDTH = 1100;

export const isTV = !hasTouchScreen && (isSmartTV || isMobileBrowser || isTabletBrowser || window.screen.width <= MAX_TV_SCREEN_WIDTH);
