import { MAX_SIGNATURE_IMAGE_LENGTH, MAX_SIGNATURE_PATHS, type PlayerSignature } from "clues-shared";
import { useSyncExternalStore } from "react";

import { LocalStorageKey } from "./ui-constants";

// nobody wants to draw the same thing before every game. so it stays on this device, just like their name

export type SavedSignature = Required<PlayerSignature>;

const NO_SIGNATURE: SavedSignature = { imageBase64: "", canvasPath: [] };

const listeners = new Set<() => void>();
let savedSignature: SavedSignature | undefined;

function loadSignature(): SavedSignature {
    try {
        const { imageBase64, canvasPath } = JSON.parse(localStorage.getItem(LocalStorageKey.Signature) ?? "");
        return typeof imageBase64 === "string" && imageBase64.startsWith("data:image/") && Array.isArray(canvasPath)
            ? { imageBase64, canvasPath }
            : NO_SIGNATURE;
    } catch {
        return NO_SIGNATURE;
    }
}

// the server wouldn't accept anything that's larger than this
export function isSignatureTooDetailed({ imageBase64, canvasPath }: SavedSignature) {
    return imageBase64.length > MAX_SIGNATURE_IMAGE_LENGTH || canvasPath.length > MAX_SIGNATURE_PATHS;
}

export function getSavedSignature() {
    savedSignature ??= loadSignature();
    return savedSignature;
}

export function setSavedSignature(signature: SavedSignature) {
    savedSignature = signature;

    try {
        if (signature.imageBase64) {
            localStorage.setItem(LocalStorageKey.Signature, JSON.stringify(signature));
        } else {
            localStorage.removeItem(LocalStorageKey.Signature);
        }
    } catch (e) {
        // there's no room for it. we'll still remember it until they close the page
        console.error(e);
    }

    listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function useSavedSignature() {
    return useSyncExternalStore(subscribe, getSavedSignature);
}
