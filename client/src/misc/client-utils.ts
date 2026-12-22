import { LocalStorageKey } from "./ui-constants";

export function enableFullscreen() {
    const element = document.documentElement;
    const request = element && element.requestFullscreen;

    if (request && typeof request !== "undefined") {
        request.call(element);
    }
}

export function formatDollarValueString(value: number) {
    let sign = value < 0 ? "-" : "";
    return `${sign}$${Math.abs(value)}`;
}

// the server stores every name in lowercase
export function formatPlayerName(name: string) {
    return name.replace(/(^|[\s-])(\S)/g, (_, separator: string, letter: string) => separator + letter.toUpperCase());
}

// e.g. 1st, 2nd, 3rd, 11th
export function formatOrdinal(value: number) {
    const lastTwoDigits = value % 100;
    const suffix = ((lastTwoDigits >= 11) && (lastTwoDigits <= 13)) ? "th" : (["th", "st", "nd", "rd"][value % 10] || "th");
    return `${value}${suffix}`;
}

// players who are tied share the same place
export function getPlace(score: number, allScores: number[]) {
    return allScores.filter(otherScore => otherScore > score).length + 1;
}

const MAX_FULL_SIZE_SCORE_LENGTH = 7;

export function getScoreFontSize(score: number, baseFontSizeEm: number) {
    const scoreLength = formatDollarValueString(score).length;
    return `${baseFontSizeEm * Math.min(1, MAX_FULL_SIZE_SCORE_LENGTH / scoreLength)}em`;
}

export function getClientID() {
    if (!localStorage[LocalStorageKey.ClientID]) {
        // this is what proves who we are when we reconnect, so it should be impossible to guess
        // (crypto.randomUUID is only available over https, and plenty of games are hosted on a local network)
        const randomBytes = crypto.getRandomValues(new Uint8Array(16));
        localStorage.setItem(LocalStorageKey.ClientID, Array.from(randomBytes, byte => byte.toString(16).padStart(2, "0")).join(""));
    }

    return localStorage[LocalStorageKey.ClientID];
}

// session name prefilled by scanning the host lobby QR code (e.g. jparty.io/?join=abcde)
export const joinSessionName = new URLSearchParams(window.location.search).get("join") || "";

if (joinSessionName) {
    const url = new URL(window.location.href);
    url.searchParams.delete("join");
    history.replaceState(null, "", url);
}