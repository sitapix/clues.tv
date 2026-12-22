import { isMobile } from "react-device-detect";

// phones never play any of these, so don't make them download it all
export function createAudio(src: string) {
    const audio = new Audio();
    audio.preload = isMobile ? "none" : "auto";
    audio.src = src;

    return audio;
}
