import { isSessionNameComplete, parseSessionName } from "clues-shared";

import { LocalStorageKey } from "./ui-constants";

export function formatDollarValueString(value: number) {
    const sign = value < 0 ? "-" : "";
    return `${sign}$${Math.abs(value).toLocaleString("en-US")}`;
}

// a comma is a lot narrower than a digit
const COMMA_WIDTH = 0.45;

// about how many digits wide it is, for anything that has to fit
export function getDollarValueWidth(value: number) {
    const text = formatDollarValueString(value);
    const numCommas = text.split(",").length - 1;
    return text.length - numCommas * (1 - COMMA_WIDTH);
}

// anyone in a hurry might not have capitalized their own name. anything else about it is up to them, i.e. "DJ McDonald"
export function formatPlayerName(name: string) {
    return name.replace(
        /(^|[\s-])(o'(?=\S))?(\S)/gi,
        (_, separator: string, prefix = "", letter: string) => separator + prefix.toUpperCase() + letter.toUpperCase()
    );
}

// e.g. 1st, 2nd, 3rd, 11th
export function formatOrdinal(value: number) {
    const lastTwoDigits = value % 100;
    const suffix = lastTwoDigits >= 11 && lastTwoDigits <= 13 ? "th" : ["th", "st", "nd", "rd"][value % 10] || "th";
    return `${value}${suffix}`;
}

// players who are tied share the same place
export function getPlace(score: number, allScores: number[]) {
    return allScores.filter(otherScore => otherScore > score).length + 1;
}

const MAX_FULL_SIZE_SCORE_WIDTH = 7;

export function getScoreFontSize(score: number, baseFontSizeEm: number) {
    return `${baseFontSizeEm * Math.min(1, MAX_FULL_SIZE_SCORE_WIDTH / getDollarValueWidth(score))}em`;
}

export function getClientID(): string {
    let clientID = localStorage.getItem(LocalStorageKey.ClientID);

    if (!clientID) {
        // this is what proves who we are when we reconnect, so it should be impossible to guess
        // (crypto.randomUUID is only available over https, and plenty of games are hosted on a local network)
        const randomBytes = crypto.getRandomValues(new Uint8Array(16));
        clientID = Array.from(randomBytes, byte => byte.toString(16).padStart(2, "0")).join("");
        localStorage.setItem(LocalStorageKey.ClientID, clientID);
    }

    return clientID;
}

// session name prefilled by scanning the host lobby QR code (e.g. clues.tv/?join=bcdf)
const joinParam = new URLSearchParams(window.location.search).get("join") || "";

// a link that got cut off can't join anything. it's better to ask for the code than to get stuck on a broken one
export const joinSessionName = isSessionNameComplete(joinParam) ? parseSessionName(joinParam) : "";

if (joinParam) {
    const url = new URL(window.location.href);
    url.searchParams.delete("join");
    history.replaceState(null, "", url);
}
