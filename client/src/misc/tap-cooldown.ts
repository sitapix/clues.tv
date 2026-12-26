import { type MouseEvent, useEffect, useLayoutEffect, useState } from "react";

// nobody can read a new screen and choose something on it any faster than this
const MIN_COOLDOWN_MS = 750;

// anyone who's still spamming will tap again before this runs out
const TAP_COOLDOWN_MS = 500;

// whatever replaces the buzzer shows up right underneath a thumb that might still be spamming it.
// this lasts from the moment the buzzer goes away until they've stopped tapping. a clue can't be unpicked, so the same goes for when it becomes our turn to
// pick one, and for the end of a game. they might've been reaching for whatever was here before
export function useTapCooldown(isBuzzerVisible: boolean, isChoiceVisible: boolean) {
    const [endTimeMs, setEndTimeMs] = useState(0);
    const isCoolingDown = endTimeMs > 0 && !isBuzzerVisible;

    // this has to start before the next screen is ever painted
    useLayoutEffect(() => {
        if (!isBuzzerVisible) {
            return;
        }

        return () => setEndTimeMs(Date.now() + MIN_COOLDOWN_MS);
    }, [isBuzzerVisible]);

    useLayoutEffect(() => {
        if (isChoiceVisible) {
            setEndTimeMs(Date.now() + MIN_COOLDOWN_MS);
        }
    }, [isChoiceVisible]);

    useEffect(() => {
        if (!isCoolingDown) {
            return;
        }

        const timeout = setTimeout(() => setEndTimeMs(0), endTimeMs - Date.now());
        return () => clearTimeout(timeout);
    }, [isCoolingDown, endTimeMs]);

    const handlePointerDown = () => {
        if (isCoolingDown) {
            setEndTimeMs(Math.max(endTimeMs, Date.now() + TAP_COOLDOWN_MS));
        }
    };

    // a stray tap shouldn't take the focus away from their answer
    const handleMouseDown = (e: MouseEvent) => {
        if (isCoolingDown && !(e.target instanceof HTMLInputElement)) {
            e.preventDefault();
        }
    };

    return { isCoolingDown, tapHandlers: { onPointerDown: handlePointerDown, onMouseDown: handleMouseDown } };
}
