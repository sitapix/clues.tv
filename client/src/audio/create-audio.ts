import { isMobile } from "react-device-detect";

// most phones never play any music, so don't make them download it all
export function createAudio(src: string) {
    const audio = new Audio();
    audio.preload = isMobile ? "none" : "auto";
    audio.src = src;

    return audio;
}
