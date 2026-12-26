import { Box } from "@chakra-ui/react";
import { type ReactNode, useLayoutEffect, useRef } from "react";

const FONT_SIZE_STEP = 0.94;

interface FitTextProps {
    // the text is measured again whenever this changes
    text: string;
    maxFontSizeEm: number;
    minFontSizeEm: number;
    // everything around it might've had to shrink already, and then an em isn't worth as much
    minFontSizePx?: number;
    // a letter can be a little taller than its line. that isn't worth a scroll bar, unless there could really be more to read
    canScroll?: boolean;
    className?: string;
    children?: ReactNode;
}

// fills its parent with text that's as large as it can be without overflowing
export default function FitText({ text, maxFontSizeEm, minFontSizeEm, minFontSizePx = 0, canScroll = true, className, children }: FitTextProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const textRef = useRef<HTMLDivElement>(null);

    // biome-ignore lint/correctness/useExhaustiveDependencies: the text isn't used in here, but it needs to be measured again whenever it changes
    useLayoutEffect(() => {
        const container = containerRef.current;
        const textElement = textRef.current;
        if (!container || !textElement) {
            return;
        }

        const setFontSize = (fontSizeEm: number) => {
            textElement.style.fontSize = `max(${fontSizeEm}em, ${minFontSizePx}px)`;
        };

        const fit = () => {
            // there's extra space under it if it scrolls, and that can't be the reason why it does
            container.removeAttribute("tabindex");

            let fontSizeEm = maxFontSizeEm;
            setFontSize(fontSizeEm);

            while (fontSizeEm > minFontSizeEm && (textElement.offsetHeight > container.clientHeight || textElement.scrollWidth > container.clientWidth)) {
                fontSizeEm = Math.max(fontSizeEm * FONT_SIZE_STEP, minFontSizeEm);
                setFontSize(fontSizeEm);
            }

            // anyone using a keyboard has to be able to get to this before they can scroll it
            if (canScroll && textElement.offsetHeight > container.clientHeight + 1) {
                container.tabIndex = 0;
            }
        };

        fit();

        const resizeObserver = new ResizeObserver(fit);
        resizeObserver.observe(container);

        // the text changes size once its font is done loading
        let isMounted = true;
        document.fonts.ready.then(() => isMounted && fit());

        return () => {
            isMounted = false;
            resizeObserver.disconnect();
        };
    }, [text, maxFontSizeEm, minFontSizeEm, minFontSizePx]);

    // if the text doesn't fit at its smallest size, "safe" centering makes sure that the top of it can still be scrolled to
    return (
        <Box
            ref={containerRef}
            width={"100%"}
            height={"100%"}
            minHeight={0}
            display={"flex"}
            justifyContent={"center"}
            alignItems={"safe center"}
            overflow={canScroll ? "auto" : "hidden"}
        >
            <Box ref={textRef} className={`fit-text ${className ?? ""}`} width={"100%"}>
                {children ?? text}
            </Box>
        </Box>
    );
}
