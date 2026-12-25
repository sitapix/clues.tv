import { Box } from "@chakra-ui/react";
import { type ReactNode, useLayoutEffect, useRef } from "react";

// that's 12px, and anything smaller isn't readable (see --text-small). scrolling is the last resort, but it beats squinting
const MIN_SCALE = 0.75;
// nobody misses the space between things as much as they'd miss being able to read. so that's the first thing to go, but never all of it
const MIN_SPACE_SCALE = 0.5;
// how much of the search is only about space
const SPACE_SHARE = 0.4;
const NUM_SEARCH_STEPS = 7;

// nobody should have to scroll in the middle of a game. everything in here is sized in ems, so it can shrink until it fits.
// anything that isn't can use the --fit variable instead
interface FitScreenProps {
    children: ReactNode;
    // some browsers make the page smaller when the keyboard opens, no matter what we ask for (see index.html). nobody wants a whole form to shrink
    // because of that, just to type their name
    ignoresKeyboard?: boolean;
}

export default function FitScreen({ children, ignoresKeyboard = false }: FitScreenProps) {
    const screenRef = useRef<HTMLDivElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    const ignoresKeyboardRef = useRef(ignoresKeyboard);
    ignoresKeyboardRef.current = ignoresKeyboard;

    useLayoutEffect(() => {
        const screen = screenRef.current;
        const content = contentRef.current;
        if (!screen || !content) {
            return;
        }

        let fullHeight = 0;
        let fullWidth = 0;

        // there's no telling whether the keyboard is still open, about to close, or only going from one field to the next. so a phone that gets shorter
        // without turning sideways hasn't really changed size at all
        const getAvailableHeight = () => {
            const isPhone = window.matchMedia("(pointer: coarse)").matches;

            if (!isPhone || !ignoresKeyboardRef.current || screen.clientWidth !== fullWidth) {
                fullHeight = 0;
                fullWidth = screen.clientWidth;
            }

            fullHeight = Math.max(fullHeight, screen.clientHeight);
            return fullHeight;
        };

        // from 0, which is how it's supposed to look, to 1, which is as small as it gets
        const tryTightness = (tightness: number, availableHeight: number) => {
            const spaceTightness = Math.min(tightness / SPACE_SHARE, 1);
            const textTightness = Math.max((tightness - SPACE_SHARE) / (1 - SPACE_SHARE), 0);
            const scale = 1 - textTightness * (1 - MIN_SCALE);

            content.style.fontSize = `${scale}em`;
            content.style.setProperty("--fit", `${scale}`);
            content.style.setProperty("--space-fit", `${1 - spaceTightness * (1 - MIN_SPACE_SCALE)}`);
            return content.offsetHeight <= availableHeight + 1;
        };

        const fit = () => {
            const availableHeight = getAvailableHeight();

            content.style.setProperty("--screen-height", `${availableHeight}px`);
            // whatever there is to do next stays on screen while everything else scrolls (see .stays-on-screen)
            screen.toggleAttribute("data-scrolls", false);

            if (!screen.clientHeight || tryTightness(0, availableHeight)) {
                return;
            }

            let min = 0;
            let max = 1;

            for (let i = 0; i < NUM_SEARCH_STEPS; i++) {
                const tightness = (min + max) / 2;

                if (tryTightness(tightness, availableHeight)) {
                    max = tightness;
                } else {
                    min = tightness;
                }
            }

            screen.toggleAttribute("data-scrolls", !tryTightness(max, availableHeight));
        };

        fit();

        const resizeObserver = new ResizeObserver(fit);
        resizeObserver.observe(screen);
        resizeObserver.observe(content);

        // the content always fills the screen, so its size doesn't tell us when there's room to grow again
        const mutationObserver = new MutationObserver(fit);
        mutationObserver.observe(content, { childList: true, characterData: true, subtree: true });

        let isMounted = true;
        document.fonts.ready.then(() => isMounted && fit());

        return () => {
            isMounted = false;
            resizeObserver.disconnect();
            mutationObserver.disconnect();
        };
    }, []);

    return (
        <Box ref={screenRef} className={"fit-screen"}>
            <Box ref={contentRef} className={"fit-screen-content"}>
                {children}
            </Box>
        </Box>
    );
}
