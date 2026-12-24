import { Box } from "@chakra-ui/react";
import { type ReactNode, useLayoutEffect, useRef } from "react";

import { isTyping } from "../../misc/still-page";

// anything smaller than this isn't readable. scrolling is the last resort
const MIN_SCALE = 0.6;
const NUM_SEARCH_STEPS = 6;

// nobody should have to scroll in the middle of a game. everything in here is sized in ems, so it can shrink until it fits.
// anything that isn't can use the --fit variable instead
interface FitScreenProps {
    children: ReactNode;
    // on some phones, the keyboard makes the screen smaller. nobody wants a whole form to shrink because of that, just to type their name
    staysSameWhileTyping?: boolean;
}

export default function FitScreen({ children, staysSameWhileTyping = false }: FitScreenProps) {
    const screenRef = useRef<HTMLDivElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    const staysSameRef = useRef(staysSameWhileTyping);
    staysSameRef.current = staysSameWhileTyping;

    useLayoutEffect(() => {
        const screen = screenRef.current;
        const content = contentRef.current;
        if (!screen || !content) {
            return;
        }

        const tryScale = (scale: number) => {
            content.style.fontSize = `${scale}em`;
            content.style.setProperty("--fit", `${scale}`);
            return content.offsetHeight <= screen.clientHeight + 1;
        };

        let fullHeight = 0;

        const fit = () => {
            if (staysSameRef.current && isTyping() && screen.clientHeight < fullHeight) {
                return;
            }

            fullHeight = screen.clientHeight;

            if (!screen.clientHeight || tryScale(1)) {
                return;
            }

            let min = MIN_SCALE;
            let max = 1;

            for (let i = 0; i < NUM_SEARCH_STEPS; i++) {
                const scale = (min + max) / 2;

                if (tryScale(scale)) {
                    min = scale;
                } else {
                    max = scale;
                }
            }

            tryScale(min);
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
