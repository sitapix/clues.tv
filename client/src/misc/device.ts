import { isMobile as isMobileBrowser, isTablet as isTabletBrowser } from "react-device-detect";

// a lot of TVs run android, and their browsers say that they're a tablet. but nobody can touch a TV from the couch
const hasTouchScreen = navigator.maxTouchPoints > 0;

// something they're holding: a phone or a tablet
export const isMobile = isMobileBrowser && hasTouchScreen;
export const isTablet = isTabletBrowser && hasTouchScreen;
