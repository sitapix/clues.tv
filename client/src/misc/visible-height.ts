import { useLayoutEffect, useState } from "react";

import { getPageZoom } from "./page-zoom";
import { getHeightAboveKeyboard, isKeyboardOpen, isOnShrinkingScreen, isTypingOnShrinkingScreen, KEYBOARD_WAIT_TIME_MS } from "./still-page";

// an iphone's keyboard covers up the page without telling it to get any smaller. this is how much of it can still be seen.
// we only hear about the keyboard once it's already on its way up, and moving everything at that point looks like a glitch. so there's room for it
// from the start, and it only goes away again if there turns out to be no keyboard
export function useVisibleHeight(isEnabled: boolean) {
    const [heightPx, setHeightPx] = useState<number | undefined>(undefined);

    // a normal effect would be too late, because they'd already see it without any room for the keyboard
    useLayoutEffect(() => {
        const viewport = window.visualViewport;
        if (!isEnabled || !viewport) {
            return;
        }

        let waitTimer: number | undefined;

        const stopWaiting = () => {
            window.clearTimeout(waitTimer);
            waitTimer = undefined;
        };

        const update = () => {
            if (isKeyboardOpen()) {
                stopWaiting();
            }

            // pinching also makes it smaller, but that's not a reason to rearrange anything
            const visibleHeight = Math.round((viewport.height * viewport.scale) / getPageZoom());
            const heightAboveKeyboard = waitTimer === undefined ? undefined : getHeightAboveKeyboard();
            setHeightPx(heightAboveKeyboard ?? visibleHeight);
        };

        const giveUp = () => {
            stopWaiting();
            update();
        };

        const waitForKeyboard = () => {
            stopWaiting();

            // a computer already has one
            if (window.matchMedia("(pointer: coarse)").matches) {
                waitTimer = window.setTimeout(giveUp, KEYBOARD_WAIT_TIME_MS);
            }

            update();
        };

        // a menu can also open on top of this
        const handleFocus = () => {
            if (isTypingOnShrinkingScreen()) {
                waitForKeyboard();
            }
        };

        // the keyboard is still on its way when it's only the spare field that they left (see still-page)
        const handleBlur = (e: FocusEvent) => {
            if (isOnShrinkingScreen(e.target)) {
                giveUp();
            }
        };

        waitForKeyboard();
        viewport.addEventListener("resize", update);
        document.addEventListener("focusin", handleFocus);
        document.addEventListener("focusout", handleBlur);

        return () => {
            stopWaiting();
            viewport.removeEventListener("resize", update);
            document.removeEventListener("focusin", handleFocus);
            document.removeEventListener("focusout", handleBlur);
            setHeightPx(undefined);
        };
    }, [isEnabled]);

    return heightPx;
}
