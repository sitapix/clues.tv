import { Box, Text } from "@chakra-ui/react";
import { type CSSProperties, useLayoutEffect, useRef } from "react";

import { formatDollarValueString, getDollarValueWidth } from "../../misc/client-utils";

// once the gold is gone, so that nobody misses it. if the game has already moved on, then this is how much longer they'll see it
export const WAGER_RESULT_TIME_MS = 1050;

const MAX_FULL_SIZE_WIDTH = 7;

// where everything was before this took its place
export interface WagerOrigin {
    amount: DOMRect;
    box: DOMRect;
    // undefined if they ran out of time
    button: DOMRect | undefined;
}

interface WagerResultProps {
    amount: number;
    title: string;
    detail: string | undefined;
    isLockedIn: boolean;
    // undefined if they already saw it happen
    origin: WagerOrigin | undefined;
}

// one-off: all of this is one move with a beginning, a middle and an end, so its parts have to line up with each other. nobody waits for it
function playLanding(result: HTMLElement, { amount, box, button }: WagerOrigin) {
    const amountElement = result.querySelector(".wager-result-amount");
    const titleElement = result.querySelector(".wager-result-title");
    const goldElement = result.querySelector<HTMLElement>(".wager-result-gold");
    if (!amountElement || !titleElement || !goldElement) {
        return;
    }

    const area = result.getBoundingClientRect();
    const target = amountElement.getBoundingClientRect();

    // it opens up from the size of the box that was just here
    const insets = [box.top - area.top, area.right - box.right, area.bottom - box.bottom, box.left - area.left].map(px => `${Math.max(px, 0)}px`);
    result.animate([{ clipPath: `inset(${insets.join(" ")} round var(--radius-box))` }, { clipPath: "inset(0 round var(--radius-box))" }], {
        duration: 380,
        easing: "cubic-bezier(0.23, 1, 0.32, 1)"
    });

    // the money flies to the middle, and it lands hard
    const x = amount.left + amount.width / 2 - target.left - target.width / 2;
    const y = amount.top + amount.height / 2 - target.top - target.height / 2;
    amountElement.animate(
        [
            { transform: `translate(${x}px, ${y}px) scale(${amount.height / target.height})`, easing: "cubic-bezier(0.3, 0, 0.3, 1)" },
            { transform: "scale(1.22)", offset: 0.5, easing: "cubic-bezier(0.6, 0, 1, 0.6)" },
            { transform: "scale(0.95)", offset: 0.72, easing: "ease-out" },
            { transform: "scale(1.02)", offset: 0.87 },
            { transform: "none" }
        ],
        { duration: 620 }
    );

    // running out of time isn't something to celebrate
    if (!button) {
        titleElement.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, delay: 300, fill: "backwards" });
        return;
    }

    // gold spreads from the button that they pressed
    const buttonX = button.left + button.width / 2 - area.left;
    const buttonY = button.top + button.height / 2 - area.top;
    const reach = Math.hypot(Math.max(buttonX, area.width - buttonX), Math.max(buttonY, area.height - buttonY));
    const fullScale = `scale(${(reach * 2) / goldElement.offsetWidth})`;
    goldElement.style.left = `${buttonX}px`;
    goldElement.style.top = `${buttonY}px`;
    goldElement.animate(
        [
            { transform: `scale(${button.width / goldElement.offsetWidth})`, opacity: 1, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
            { transform: fullScale, opacity: 1, offset: 0.4 },
            { transform: fullScale, opacity: 1, offset: 0.62 },
            { transform: fullScale, opacity: 0 }
        ],
        { duration: WAGER_RESULT_TIME_MS }
    );

    // white can't be read on gold
    amountElement.animate([{ color: "white" }, { color: "var(--ink)", offset: 0.22 }, { color: "var(--ink)", offset: 0.66 }, { color: "white" }], {
        duration: WAGER_RESULT_TIME_MS
    });
    titleElement.animate([{ color: "var(--ink)" }, { color: "var(--ink)", offset: 0.5 }, { color: "white" }], {
        duration: 650,
        delay: 400,
        fill: "backwards"
    });

    // the whole box takes the hit, and then it's stamped
    result.animate([{ transform: "none" }, { transform: "translateY(5px)" }, { transform: "translateY(-2px)" }, { transform: "none" }], {
        duration: 220,
        delay: 440
    });
    titleElement.animate(
        [
            { opacity: 0, transform: "scale(0.5)" },
            { opacity: 1, transform: "scale(1.12)", offset: 0.55 },
            { opacity: 1, transform: "none" }
        ],
        { duration: 320, delay: 450, easing: "ease-out", fill: "backwards" }
    );
    result.querySelector(".wager-result-check path")?.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
        duration: 260,
        delay: 580,
        easing: "ease-out",
        fill: "backwards"
    });
}

// takes up all of the space that the box and the number pad had, so nothing above it has to move
export default function WagerResult({ amount, title, detail, isLockedIn, origin }: WagerResultProps) {
    const resultRef = useRef<HTMLDivElement>(null);

    // biome-ignore lint/correctness/useExhaustiveDependencies: it only happens once
    useLayoutEffect(() => {
        if (resultRef.current && origin && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            playLanding(resultRef.current, origin);
        }
    }, []);

    return (
        <Box ref={resultRef} className={"wager-result"}>
            <Box className={"wager-result-gold"} />
            <Text
                className={"wager-result-amount score-text"}
                style={{ "--amount-scale": Math.min(1, MAX_FULL_SIZE_WIDTH / getDollarValueWidth(amount)) } as CSSProperties}
            >
                {formatDollarValueString(amount)}
            </Text>
            <Text className={"wager-result-title"}>
                {isLockedIn && (
                    <svg className={"wager-result-check"} viewBox={"0 0 24 24"} aria-hidden>
                        <path pathLength={1} d={"M4.5 12.5l5 5L19.5 7"} />
                    </svg>
                )}
                {title}
            </Text>
            {/* always takes up space, so that nothing moves once there's nobody left to wait for */}
            <Text className={"wager-result-detail"}>{detail}</Text>
        </Box>
    );
}
