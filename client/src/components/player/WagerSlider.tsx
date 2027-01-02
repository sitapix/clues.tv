import { type CSSProperties, type KeyboardEvent, type PointerEvent, useRef } from "react";

import { snapToSlider, stepSlider } from "../../misc/wager-input";

// a finger that's this close to the handle is holding it, and not pointing at some other amount
const HANDLE_REACH_PX = 26;

// picking it up doesn't change an odd amount that they typed. moving it does
const MIN_DRAG_PX = 4;

interface WagerSliderProps {
    amount: number;
    maxWager: number;
    // for screen readers. the amount by itself doesn't say what's at stake
    valueText: string;
    isDisabled: boolean;
    onSlide: (amount: number) => void;
    onStart: () => void;
    onEnd: () => void;
}

interface Drag {
    pointerID: number;
    startX: number;
    // from the middle of the handle to the finger, so that it doesn't jump when it's picked up
    offsetX: number;
    hasMoved: boolean;
}

// chakra has one of these too, but it jumps to wherever it's touched, and then a finger that only meant to grab it has already changed the amount
export default function WagerSlider({ amount, maxWager, valueText, isDisabled, onSlide, onStart, onEnd }: WagerSliderProps) {
    const trackRef = useRef<HTMLDivElement>(null);
    const handleRef = useRef<HTMLDivElement>(null);
    const dragRef = useRef<Drag | undefined>(undefined);

    const portion = maxWager > 0 ? amount / maxWager : 0;

    const getAmountAt = (x: number) => {
        const track = trackRef.current?.getBoundingClientRect();
        const handleWidth = handleRef.current?.offsetWidth ?? 0;

        if (!track || track.width <= handleWidth) {
            return amount;
        }

        // the handle never hangs over the end of it
        return snapToSlider(((x - track.left - handleWidth / 2) / (track.width - handleWidth)) * maxWager, maxWager);
    };

    const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
        if (isDisabled || dragRef.current || e.button !== 0) {
            return;
        }

        const handle = handleRef.current?.getBoundingClientRect();
        const offsetX = handle ? e.clientX - (handle.left + handle.width / 2) : 0;
        const isHoldingHandle = Math.abs(offsetX) <= HANDLE_REACH_PX;

        dragRef.current = { pointerID: e.pointerId, startX: e.clientX, offsetX: isHoldingHandle ? offsetX : 0, hasMoved: !isHoldingHandle };
        e.currentTarget.setPointerCapture(e.pointerId);
        onStart();

        // $0 is a real wager, so touching the handle where it starts is enough to pick it
        onSlide(isHoldingHandle ? amount : getAmountAt(e.clientX));
    };

    const handlePointerMove = (e: PointerEvent) => {
        const drag = dragRef.current;
        if (drag?.pointerID !== e.pointerId || isDisabled) {
            return;
        }

        drag.hasMoved ||= Math.abs(e.clientX - drag.startX) >= MIN_DRAG_PX;

        if (drag.hasMoved) {
            onSlide(getAmountAt(e.clientX - drag.offsetX));
        }
    };

    const handlePointerEnd = (e: PointerEvent) => {
        if (dragRef.current?.pointerID === e.pointerId) {
            dragRef.current = undefined;
            onEnd();
        }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
        const getNewAmount = () => {
            switch (e.key) {
                case "ArrowRight":
                case "ArrowUp":
                    return stepSlider(amount, 1, maxWager);
                case "ArrowLeft":
                case "ArrowDown":
                    return stepSlider(amount, -1, maxWager);
                case "Home":
                    return 0;
                case "End":
                    return maxWager;
                default:
                    return undefined;
            }
        };

        const newAmount = getNewAmount();
        if (newAmount !== undefined && !isDisabled) {
            e.preventDefault();
            onSlide(newAmount);
        }
    };

    return (
        <div
            ref={trackRef}
            className={"wager-slider"}
            style={{ "--wager-portion": portion } as CSSProperties}
            role={"slider"}
            tabIndex={0}
            aria-label={"Your wager"}
            aria-valuemin={0}
            aria-valuemax={maxWager}
            aria-valuenow={amount}
            aria-valuetext={valueText}
            aria-disabled={isDisabled}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            onLostPointerCapture={handlePointerEnd}
            onKeyDown={handleKeyDown}
        >
            <div ref={handleRef} className={"wager-slider-handle"} />
        </div>
    );
}
