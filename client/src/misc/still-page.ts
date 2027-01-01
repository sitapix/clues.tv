import { useEffect, useLayoutEffect, useState } from "react";

import { NO_AUTOFILL } from "./no-autofill";
import { getPageZoom, isZoomedIn } from "./page-zoom";
import { LocalStorageKey } from "./ui-constants";

const TEXT_FIELD_SELECTOR = "input:not([type=checkbox], [type=radio], [type=range]), textarea";

// this screen shrinks to fit above the keyboard (see PlayerLayout)
const SHRINKING_SCREEN_SELECTOR = ".response-screen";

// the only parts of it that a finger can scroll, and only when there's more of them than fits (see FitScreen and FitText)
const SCROLLING_SELECTOR = "[data-scrolls], .player-clue-space [tabindex='0']";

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

// anyone who's going to tap again does it before this
const DOUBLE_TAP_TIME_MS = 400;

// it doesn't open until they've stopped tapping (see focusFieldAfterTaps), and then it takes a moment
export const KEYBOARD_WAIT_TIME_MS = 1200;

// an iphone's keyboard always takes up space, so we can always tell whether it's open. on anything else it could be floating
const isIPhone = /iPhone|iPod/.test(navigator.userAgent);

const viewport = window.visualViewport;

let fullWidth = viewport?.width ?? window.innerWidth;
let fullHeight = viewport?.height ?? window.innerHeight;
// undefined until we've seen it
let keyboardHeight: number | undefined;
// only while they're still in it
let tappedField: HTMLElement | undefined;
let lastTouchTimeMs = 0;

// an iphone only promises to open the keyboard for a field that's focused right when they tap, and nobody knows who gets to answer until a moment after
// that. from then on it's up to safari, and it often doesn't. but when they're already in another field, it always opens, no matter how long it's been.
// so their taps go to this one, which can't be seen and doesn't want a keyboard, and the answer box takes over from it
let spareField: HTMLInputElement | undefined;

export function isKeyboardOpen() {
    return !!viewport && fullHeight - viewport.height > MIN_KEYBOARD_HEIGHT_PX;
}

// it's as large as it was the last time, as long as they're holding their phone the same way
function getKnownKeyboardHeight() {
    if (keyboardHeight === undefined) {
        const saved = String(localStorage[LocalStorageKey.KeyboardHeight] ?? "");
        const [savedWidth = 0, savedHeight = 0] = saved.split("x").map(Number);

        if (savedWidth === Math.round(fullWidth) && savedHeight > MIN_KEYBOARD_HEIGHT_PX) {
            keyboardHeight = savedHeight;
        }
    }

    return keyboardHeight;
}

// how much of the page is going to be left once the keyboard is open. there's no telling before we've seen it on a phone that's held sideways
export function getHeightAboveKeyboard() {
    const isSideways = fullWidth > fullHeight;
    const height = getKnownKeyboardHeight() ?? (isSideways ? undefined : getLikelyKeyboardHeight());
    return height && Math.round(fullHeight - height);
}

function isTyping() {
    return document.activeElement !== spareField && !!document.activeElement?.matches(TEXT_FIELD_SELECTOR);
}

export function isOnShrinkingScreen(target: EventTarget | null) {
    return target instanceof Element && !!target.closest(SHRINKING_SCREEN_SELECTOR);
}

export function isTypingOnShrinkingScreen() {
    return isTyping() && isOnShrinkingScreen(document.activeElement);
}

function willStayVisible(field: HTMLElement) {
    if (field.closest(SHRINKING_SCREEN_SELECTOR)) {
        return true;
    }

    const { top, bottom } = field.getBoundingClientRect();
    return top >= 0 && bottom + FIELD_MARGIN_PX <= fullHeight - (getKnownKeyboardHeight() ?? getLikelyKeyboardHeight());
}

// iphones move the whole page up when the keyboard opens, even if the field was never behind it. putting it back afterwards looks like a glitch, so it
// has to never move in the first place, and safari only listens if we're the ones who focus the field.
// if the keyboard really is going to cover it, then safari can move the page like it always does
export function focusField(field: HTMLElement | null) {
    field?.focus({ preventScroll: willStayVisible(field) });
}

function addSpareField() {
    const field = document.createElement("input");

    for (const [name, value] of Object.entries({
        ...NO_AUTOFILL,
        autocomplete: NO_AUTOFILL.autoComplete,
        inputmode: "none",
        tabindex: "-1",
        "aria-hidden": "true"
    })) {
        field.setAttribute(name, value);
    }

    field.className = "spare-field";
    document.body.append(field);
    spareField = field;

    return () => {
        field.remove();
        spareField = undefined;
    };
}

function focusSpareField() {
    // menus keep the focus to themselves, and everything else that can be focused like this has its own use for a tap
    const isBusy = !!document.activeElement?.matches("input, select, textarea") || !!document.querySelector("[role=dialog]");

    // switching to it while the keyboard is still open makes an iphone hold on to the keyboard, and it can get stuck on top of the buzzer
    if (!isBusy && !isKeyboardOpen()) {
        spareField?.focus({ preventScroll: true });
    }
}

// whoever taps the buzzer twice would hit the keyboard on its way up. iphones close it because of that, and nothing except for another tap can open it
// again. so it only opens once they've stopped. returns a function that cancels it
export function focusFieldAfterTaps(fieldRef: { current: HTMLElement | null }) {
    let timer: number | undefined;

    const attempt = () => {
        const waitTimeMs = lastTouchTimeMs + DOUBLE_TAP_TIME_MS - Date.now();

        if (waitTimeMs > 0) {
            timer = window.setTimeout(attempt, waitTimeMs);
        } else if (fieldRef.current !== document.activeElement) {
            focusField(fieldRef.current);
        }
    };

    attempt();
    return () => window.clearTimeout(timer);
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

// an iphone only opens the keyboard for a tap, and sometimes there hasn't been one in a while. then it's up to them, so they have to know about it
export function useIsKeyboardMissing(isEnabled: boolean) {
    const [isMissing, setIsMissing] = useState(false);

    useEffect(() => {
        // a computer already has one
        if (!isEnabled || !viewport || !window.matchMedia("(pointer: coarse)").matches) {
            return;
        }

        const update = () => setIsMissing(!isKeyboardOpen());
        let isWaiting = true;

        const timer = window.setTimeout(() => {
            isWaiting = false;
            update();
        }, KEYBOARD_WAIT_TIME_MS);

        const handleResize = () => {
            if (!isWaiting || isKeyboardOpen()) {
                update();
            }
        };

        viewport.addEventListener("resize", handleResize);

        return () => {
            window.clearTimeout(timer);
            viewport.removeEventListener("resize", handleResize);
            setIsMissing(false);
        };
    }, [isEnabled]);

    return isMissing;
}

export function useStillPage() {
    useEffect(() => {
        let settleTimer: number | undefined;

        const handlePointerDown = (e: PointerEvent) => {
            if (e.pointerType === "touch") {
                lastTouchTimeMs = Date.now();

                // the buzzer might be gone before they lift their finger, and then there won't be a click
                focusSpareField();
            }
        };

        // every tap on something else takes the focus away again, right before this. a click without any detail came from a screen reader, which would
        // start to talk about a field that isn't there
        const handleClick = (e: MouseEvent) => {
            if (e.detail > 0) {
                focusSpareField();
            }
        };

        const handleTap = (e: MouseEvent) => {
            const target = e.target instanceof Element ? e.target : null;
            const field = target?.closest("label")?.control ?? target;

            if (!(field instanceof HTMLElement) || !field.matches(TEXT_FIELD_SELECTOR)) {
                return;
            }

            // once they're already typing in it, a tap is how they move the cursor. but if we're the ones who focused it, then an iphone doesn't always
            // open the keyboard, and this tap is what does. not every keyboard takes up space, but as soon as they've typed something they must have one.
            // until then, every tap gets to try again. an iphone can also lose its keyboard later, because it was locked or they were in another app
            const isFocused = field === document.activeElement;
            const hasTyped = !isIPhone && field === tappedField && field instanceof HTMLInputElement && !!field.value;
            if (isFocused && (isKeyboardOpen() || hasTyped)) {
                return;
            }

            // a computer doesn't have this problem, and its mouse can do a lot more with text than a tap can
            const isTouch = window.matchMedia("(pointer: coarse)").matches;

            if (!isTouch || field.matches(":disabled")) {
                return;
            }

            // focusing something that's already focused doesn't do anything, no matter who does it
            if (isFocused) {
                field.blur();
            }

            // otherwise, this is a normal tap
            if (!isZoomedIn() && willStayVisible(field)) {
                e.preventDefault();
                focusField(field);
                tappedField = field;
            }
        };

        // safari can still move the page in ways that we don't hear about first. on a screen that already made room for the keyboard, that would
        // push what they're typing off the top
        const undoScroll = () => {
            if (window.scrollY && !isZoomedIn() && isTypingOnShrinkingScreen()) {
                window.scrollTo(0, 0);
            }
        };

        // an iphone lets a finger drag the whole page around while the keyboard is open, even though all of it fits. touch-action should be enough to
        // stop that, but safari ignores it on the clue. a button or a field does listen to it, and a finger that slips a little on one is still a tap
        const handleTouchMove = (e: TouchEvent) => {
            const target = e.target instanceof Element ? e.target : null;
            const isDraggingPage = e.touches.length === 1 && !target?.closest(`button, input, ${SCROLLING_SELECTOR}`);

            if (isDraggingPage && e.cancelable && isKeyboardOpen() && !isZoomedIn()) {
                e.preventDefault();
            }
        };

        // everything scrolls a little worse while something listens to this, so it's only for as long as they're typing
        const handleFocus = () => {
            if (isTypingOnShrinkingScreen()) {
                document.addEventListener("touchmove", handleTouchMove, { passive: false });
            }
        };

        // someone who makes the whole page smaller still shouldn't have it zoom in on them
        const updateFieldFontSize = () => {
            const fontSizePx = Math.max(MIN_FIELD_FONT_SIZE_PX, Math.ceil(MIN_FIELD_FONT_SIZE_PX / getPageZoom()));
            document.documentElement.style.setProperty("--min-field-font-size", `${fontSizePx}px`);
        };

        updateFieldFontSize();

        const handleResize = () => {
            // it opened for an answer box that's already gone
            if (isKeyboardOpen() && spareField && document.activeElement === spareField) {
                spareField.blur();
            }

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
            } else if (isTyping() && isKeyboardOpen()) {
                keyboardHeight = fullHeight - viewport.height;
                localStorage[LocalStorageKey.KeyboardHeight] = `${Math.round(fullWidth)}x${Math.round(keyboardHeight)}`;
            }

            undoScroll();
        };

        // the page itself never needs to scroll, so it shouldn't stay that way once they're done typing
        const handleBlur = () => {
            tappedField = undefined;
            document.removeEventListener("touchmove", handleTouchMove);
            window.clearTimeout(settleTimer);
            settleTimer = window.setTimeout(() => {
                if (!isTyping() && !isZoomedIn() && window.scrollY) {
                    window.scrollTo(0, 0);
                }
            }, SETTLE_TIME_MS);
        };

        const removeSpareField = isIPhone ? addSpareField() : undefined;

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("click", handleClick);
        document.addEventListener("mousedown", handleTap);
        document.addEventListener("focusin", handleFocus);
        document.addEventListener("focusout", handleBlur);
        viewport?.addEventListener("resize", handleResize);
        viewport?.addEventListener("scroll", undoScroll);

        return () => {
            window.clearTimeout(settleTimer);
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("click", handleClick);
            document.removeEventListener("mousedown", handleTap);
            document.removeEventListener("focusin", handleFocus);
            document.removeEventListener("focusout", handleBlur);
            document.removeEventListener("touchmove", handleTouchMove);
            viewport?.removeEventListener("resize", handleResize);
            viewport?.removeEventListener("scroll", undoScroll);
            removeSpareField?.();
        };
    }, []);
}
