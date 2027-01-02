import { PlayerSocket, ServerSocket, type SessionTimeoutType } from "clues-shared";
import { useSyncExternalStore } from "react";

import { onServerEvents } from "./server-events";
import { isOffline } from "../misc/env";
import { estimateClientTimeMs, socket } from "../misc/socket";

// the server schedules every window (buzzing in, responding) for a specific time on the clock, so that it opens on every screen at once.
// this is where we find out about them. all of these times are on this client's clock
export interface ActionWindow {
    type: SessionTimeoutType;
    openTimeMs: number;
    closeTimeMs: number;
    isOpen: boolean;
    // is it time for the lights on the buzzer?
    isOpeningSoon: boolean;
    // the clock is stopped, but this window isn't over. we'll hear about it again once the game continues
    isOnHold: boolean;
}

let currentWindow: ActionWindow | undefined;
let openTimeout: ReturnType<typeof setTimeout> | undefined;
let openingSoonTimeout: ReturnType<typeof setTimeout> | undefined;

// how long the lights on the buzzer take. slow enough to follow along with and get ready, but everyone usually only hears about the buzzers a bit more than
// a second ahead of time, and a slow connection needs some of that (see ActionWindow.KNOWN_OPEN_LEAD_MS)
export const BUZZER_COUNTDOWN_MS = 900;

const listeners = new Set<() => void>();

let isPaused = false;

// a window is gone as soon as someone buzzes in, but anyone who's just as fast still needs to know when it opened
const lastOpenTimesMs: { [type in SessionTimeoutType]?: number } = {};

function setCurrentWindow(newWindow: ActionWindow | undefined) {
    currentWindow = newWindow;
    listeners.forEach(listener => listener());
}

function handleStart(type: SessionTimeoutType, openServerTimeMs: number, closeServerTimeMs: number, windowID: string) {
    const openTimeMs = estimateClientTimeMs(openServerTimeMs);
    const closeTimeMs = estimateClientTimeMs(closeServerTimeMs);
    const remainingMs = openTimeMs - Date.now();

    // let the server know right away, because it might be waiting on us in order to open this window for everyone.
    // it doesn't matter whether there's anything on screen for it yet
    if (!isOffline) {
        socket.emit(PlayerSocket.ResponseWindowArrived, type, windowID, Math.round(remainingMs));
    }

    clearTimeout(openTimeout);
    clearTimeout(openingSoonTimeout);
    lastOpenTimesMs[type] = openTimeMs;
    setCurrentWindow({ type, openTimeMs, closeTimeMs, isOpen: remainingMs <= 0, isOpeningSoon: remainingMs <= BUZZER_COUNTDOWN_MS, isOnHold: false });

    if (remainingMs > BUZZER_COUNTDOWN_MS) {
        openingSoonTimeout = setTimeout(() => currentWindow && setCurrentWindow({ ...currentWindow, isOpeningSoon: true }), remainingMs - BUZZER_COUNTDOWN_MS);
    }

    if (remainingMs > 0) {
        openTimeout = setTimeout(() => currentWindow && setCurrentWindow({ ...currentWindow, isOpen: true }), remainingMs);
    }
}

function handleStop() {
    clearTimeout(openTimeout);
    clearTimeout(openingSoonTimeout);
    setCurrentWindow(isPaused && currentWindow ? { ...currentWindow, isOnHold: true } : undefined);
}

// returns a function that stops listening
export function startActionWindows() {
    return onServerEvents({
        [ServerSocket.UpdatePaused]: pauseReason => {
            isPaused = !!pauseReason;
        },
        [ServerSocket.StartTimeout]: handleStart,
        [ServerSocket.StopTimeout]: handleStop
    });
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function useActionWindow() {
    return useSyncExternalStore(subscribe, () => currentWindow);
}

// the server always tells us about a window before it prompts anyone. if we haven't heard of one, there's nothing to wait for
export function isActionWindowOpen(type: SessionTimeoutType) {
    return currentWindow?.type !== type || currentWindow.isOpen || (!currentWindow.isOnHold && Date.now() >= currentWindow.openTimeMs);
}

// how long it's been since the latest window of this type opened. undefined if there hasn't been one since we got here
export function getActionWindowElapsedMs(type: SessionTimeoutType) {
    const openTimeMs = lastOpenTimesMs[type];
    return openTimeMs === undefined ? undefined : Math.round(Date.now() - openTimeMs);
}

export function useIsActionWindowOpen(type: SessionTimeoutType) {
    return useSyncExternalStore(subscribe, () => isActionWindowOpen(type));
}
