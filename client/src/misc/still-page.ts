import { useEffect, useLayoutEffect } from "react";

import { getPageZoom, isZoomedIn } from "./page-zoom";

const TEXT_FIELD_SELECTOR = "input:not([type=checkbox], [type=radio], [type=range]), textarea";

// a small iphone barely has enough room for the join form, so this can't be much
const FIELD_MARGIN_PX = 4;

// a keyboard takes up around 35% of an iphone's screen, no matter how large the phone is. we only have to guess until we've seen the real one
const getLikelyKeyboardHeight = () => (window.screen.height * 0.37) / getPageZoom();

// iphones zoom in on a field until its text looks like it's this large
const MIN_FIELD_FONT_SIZE_PX = 16;

// anything shorter than this is just safari's own bars coming and going
const MIN_KEYBOARD_HEIGHT_PX = 120;

// long enough to tell whether they're done typing, or only going to the next field
const SETTLE_TIME_MS = 150;

const viewport = window.visualViewport;

let fullWidth = viewport?.width ?? window.innerWidth;
let fullHeight = viewport?.height ?? window.innerHeight;
// undefined until we've seen it
let keyboardHeight: number | undefined;

function isTyping() {
    return !!document.activeElement?.matches(TEXT_FIELD_SELECTOR);
}

function willStayVisible(field: HTMLElement) {
    // this screen shrinks to fit above the keyboard (see PlayerLayout)
    if (field.closest(".response-screen")) {
        return true;
    }

    const { top, bottom } = field.getBoundingClientRect();
    return top >= 0 && bottom + FIELD_MARGIN_PX <= fullHeight - (keyboardHeight ?? getLikelyKeyboardHeight());
}

// iphones move the whole page up when the keyboard opens, even if the field was never behind it. putting it back afterwards looks like a glitch, so it
// has to never move in the first place, and safari only listens if we're the ones who focus the field.
// if the keyboard really is going to cover it, then safari can move the page like it always does
export function focusField(field: HTMLElement | null) {
    field?.focus({ preventScroll: willStayVisible(field) });
}

// for a field that's ready to type in as soon as it's on screen. autoFocus would move the page
export function useFocusOnMount(fieldRef: { current: HTMLElement | null }, isEnabled: boolean) {
    // safari only opens the keyboard if this is still part of the tap that brought them here, so it can't wait for a normal effect
    // biome-ignore lint/correctness/useExhaustiveDependencies: only when it first shows up. they might be typing somewhere else by now
    useLayoutEffect(() => {
        if (isEnabled) {
            focusField(fieldRef.current);
        }
    }, []);
}

export function useStillPage() {
    useEffect(() => {
        let settleTimer: number | undefined;

        const handleTap = (e: MouseEvent) => {
            const target = e.target instanceof Element ? e.target : null;
            const field = target?.closest("label")?.control ?? target;

            // once they're already in it, a tap is how they move the cursor
            if (!(field instanceof HTMLElement) || !field.matches(TEXT_FIELD_SELECTOR) || field === document.activeElement) {
                return;
            }

            // a computer doesn't have this problem, and its mouse can do a lot more with text than a tap can
            const isTouch = window.matchMedia("(pointer: coarse)").matches;

            if (isTouch && !isZoomedIn() && !field.matches(":disabled") && willStayVisible(field)) {
                e.preventDefault();
                focusField(field);
            }
        };

        // someone who makes the whole page smaller still shouldn't have it zoom in on them
        const updateFieldFontSize = () => {
            const fontSizePx = Math.max(MIN_FIELD_FONT_SIZE_PX, Math.ceil(MIN_FIELD_FONT_SIZE_PX / getPageZoom()));
            document.documentElement.style.setProperty("--min-field-font-size", `${fontSizePx}px`);
        };

        updateFieldFontSize();

        const handleResize = () => {
            if (!viewport || isZoomedIn()) {
                return;
            }

            // they turned their phone or changed the size of the page, so it's a different keyboard
            if (viewport.width !== fullWidth) {
                fullWidth = viewport.width;
                fullHeight = window.innerHeight;
                keyboardHeight = undefined;
                updateFieldFontSize();
            } else if (viewport.height > fullHeight) {
                fullHeight = viewport.height;
            } else if (isTyping() && fullHeight - viewport.height > MIN_KEYBOARD_HEIGHT_PX) {
                keyboardHeight = fullHeight - viewport.height;
            }
        };

        // the page itself never needs to scroll, so it shouldn't stay that way once they're done typing
        const handleBlur = () => {
            window.clearTimeout(settleTimer);
            settleTimer = window.setTimeout(() => {
                if (!isTyping() && !isZoomedIn() && window.scrollY) {
                    window.scrollTo(0, 0);
                }
            }, SETTLE_TIME_MS);
        };

        document.addEventListener("mousedown", handleTap);
        document.addEventListener("focusout", handleBlur);
        viewport?.addEventListener("resize", handleResize);

        return () => {
            window.clearTimeout(settleTimer);
            document.removeEventListener("mousedown", handleTap);
            document.removeEventListener("focusout", handleBlur);
            viewport?.removeEventListener("resize", handleResize);
        };
    }, []);
}
