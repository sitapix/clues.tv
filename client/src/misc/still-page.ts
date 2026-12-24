import { useEffect } from "react";

const TEXT_FIELD_SELECTOR = "input:not([type=checkbox], [type=radio], [type=range]), textarea";

// some room below the field, so that it isn't right up against the keyboard
const FIELD_MARGIN_PX = 16;

export function isTyping() {
    return !!document.activeElement?.matches(TEXT_FIELD_SELECTOR);
}

// iphones move the whole page up when the keyboard opens, even if the field was never behind it. the page itself never needs to scroll, so put it back,
// and only move as far as it takes to see the field
export function useStillPage() {
    useEffect(() => {
        const viewport = window.visualViewport;
        if (!viewport) {
            return;
        }

        const update = () => {
            // they zoomed in, so they decide what to look at
            if (viewport.scale > 1.01) {
                return;
            }

            const field = isTyping() ? document.activeElement : undefined;
            const pageTop = viewport.offsetTop + window.scrollY;

            // how far down the field would end up without any scrolling
            const fieldBottom = field ? field.getBoundingClientRect().bottom + window.scrollY : 0;
            const top = Math.max(0, Math.ceil(fieldBottom + FIELD_MARGIN_PX - viewport.height));

            if (Math.abs(pageTop - top) > 1) {
                window.scrollTo(0, top);
            }
        };

        viewport.addEventListener("resize", update);
        viewport.addEventListener("scroll", update);
        window.addEventListener("scroll", update);

        return () => {
            viewport.removeEventListener("resize", update);
            viewport.removeEventListener("scroll", update);
            window.removeEventListener("scroll", update);
        };
    }, []);
}
