import { type CSSProperties, Fragment, type PointerEvent, useRef } from "react";

import { formatDollarValueString, getDollarValueWidth } from "../../misc/client-utils";
import type { WagerInput } from "../../misc/wager-input";

// any longer than this, and it'd run into the button next to it
const MAX_FULL_SIZE_WIDTH = 7.5;

// a finger that moves less than this is still a tap
const MIN_DRAG_PX = 6;
const DOUBLE_TAP_TIME_MS = 350;

interface WagerAmountProps {
    input: WagerInput;
    isSliding: boolean;
    isAllIn: boolean;
    onMoveCursor: (cursor: number) => void;
    onSelect: () => void;
}

// works like any other text box: a tap moves the cursor, and so does dragging it. tapping twice selects everything.
// it can't be a real one, because that would open the phone's keyboard
export default function WagerAmount({ input, isSliding, isAllIn, onMoveCursor, onSelect }: WagerAmountProps) {
    const { digits, cursor, isSelected } = input;
    const amountRef = useRef<HTMLDivElement>(null);
    const dragRef = useRef<{ pointerID: number; startX: number; hasMoved: boolean } | undefined>(undefined);
    const lastTapTimeMsRef = useRef(-Infinity);

    // whichever side of a digit is the closest
    const getCursorAt = (x: number) => {
        const edges = [...(amountRef.current?.querySelectorAll(".wager-digit") ?? [])].flatMap((digit, i) => {
            const { left, right } = digit.getBoundingClientRect();
            return [
                { cursor: i, distance: Math.abs(x - left) },
                { cursor: i + 1, distance: Math.abs(x - right) }
            ];
        });

        return edges.reduce((closest, edge) => (edge.distance < closest.distance ? edge : closest), { cursor: digits.length, distance: Infinity }).cursor;
    };

    const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
        if (digits && e.button === 0) {
            dragRef.current = { pointerID: e.pointerId, startX: e.clientX, hasMoved: false };
            e.currentTarget.setPointerCapture(e.pointerId);
        }
    };

    const handlePointerMove = (e: PointerEvent) => {
        const drag = dragRef.current;
        if (drag?.pointerID !== e.pointerId) {
            return;
        }

        drag.hasMoved ||= Math.abs(e.clientX - drag.startX) > MIN_DRAG_PX;

        if (drag.hasMoved) {
            onMoveCursor(getCursorAt(e.clientX));
        }
    };

    const handlePointerUp = (e: PointerEvent) => {
        const drag = dragRef.current;
        if (drag?.pointerID !== e.pointerId) {
            return;
        }

        dragRef.current = undefined;
        if (drag.hasMoved) {
            return;
        }

        const isDoubleTap = e.timeStamp - lastTapTimeMsRef.current < DOUBLE_TAP_TIME_MS;
        lastTapTimeMsRef.current = isDoubleTap ? -Infinity : e.timeStamp;

        if (isDoubleTap) {
            onSelect();
        } else {
            onMoveCursor(getCursorAt(e.clientX));
        }
    };

    // it starts blinking all over again whenever it moves, so it can always be seen while they're typing
    const caret = !isSelected && <span key={`${digits}-${cursor}`} className={`wager-caret ${cursor < digits.length ? "between" : ""}`} />;
    const width = getDollarValueWidth(Number(digits));

    return (
        // the slider has a label for this, and it says the same thing
        <div
            ref={amountRef}
            className={`wager-amount score-text ${isSliding ? "sliding" : ""}`}
            style={{ "--amount-scale": Math.min(1, MAX_FULL_SIZE_WIDTH / width) } as CSSProperties}
            aria-hidden
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => (dragRef.current = undefined)}
        >
            <span className={`wager-amount-text ${isAllIn ? "all-in" : ""}`}>
                $
                <span className={`wager-digits ${isSelected ? "selected" : ""}`}>
                    {[...digits].map((digit, i) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: a digit doesn't have anything else to go by
                        <Fragment key={i}>
                            {cursor === i && caret}
                            {/* the cursor goes in front of this, so that deleting always takes away the digit that's right next to it */}
                            {i > 0 && (digits.length - i) % 3 === 0 && ","}
                            <span className={"wager-digit"}>{digit}</span>
                        </Fragment>
                    ))}
                </span>
                {cursor === digits.length && caret}
            </span>
        </div>
    );
}

// shakes its head. there's a label that says why
export function shakeWager(box: HTMLElement | null) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
    }

    // one-off: it's over before they've let go of the key
    const timing = { duration: 300, easing: "ease-out" };
    const offsetsPx = [0, -7, 6, -4, 2, 0];
    box?.querySelector(".wager-amount-text")?.animate(
        offsetsPx.map(x => ({ transform: `translateX(${x}px)` })),
        timing
    );
    box?.querySelector(".wager-max")?.animate([{ transform: "none" }, { transform: "scale(1.18)" }, { transform: "none" }], timing);
}

export const getWagerOutcomes = (score: number, amount: number) => ({
    right: formatDollarValueString(score + amount),
    wrong: formatDollarValueString(score - amount)
});

// both of them are next to each other. any wider than this, and they'd touch
const MAX_FULL_SIZE_OUTCOMES_WIDTH = 13;

// this goes by the widest that they could be, so that nothing changes size while they're sliding
export function getOutcomesStyle(score: number, maxWager: number) {
    const width = getDollarValueWidth(score + maxWager) + Math.max(getDollarValueWidth(score), getDollarValueWidth(score - maxWager));
    return { "--amount-scale": Math.min(1, MAX_FULL_SIZE_OUTCOMES_WIDTH / width) } as CSSProperties;
}
