import { type CSSProperties, useState } from "react";

// from the outside to the middle, and back out
const LIGHT_STEPS = [0, 1, 2, 3, 2, 1, 0];
const LAST_STEP = Math.max(...LIGHT_STEPS);

// every phone knows when its buzzer opens at least this far ahead of time (see ActionWindow.MIN_OPEN_DELAY_MS)
const COUNTDOWN_MS = 300;

interface BuzzerLightsProps {
    // undefined while the host is still reading, because nobody knows yet
    openTimeMs: number | undefined;
    isOpen: boolean;
}

// just like the ones around a real board, except that they're right where everyone's thumb is. nobody's looking at the TV when it's time to buzz.
// they come on from both sides, and the last one is in the middle, right when the buzzer opens
export default function BuzzerLights({ openTimeMs, isOpen }: BuzzerLightsProps) {
    // the browser gets the whole countdown ahead of time, so it's right on time even if this phone is busy with something else.
    // there's a new one of these for each open time
    const [opensInMs] = useState(() => openTimeMs !== undefined && openTimeMs - Date.now());

    return (
        <span aria-hidden className={`buzzer-lights ${isOpen ? "open" : opensInMs !== false ? "counting" : ""}`}>
            {LIGHT_STEPS.map((step, i) => (
                <span
                    // biome-ignore lint/suspicious/noArrayIndexKey: a light is a place on the buzzer
                    key={i}
                    className={"buzzer-light"}
                    style={
                        opensInMs !== false
                            ? ({ "--on-in": `${Math.round(opensInMs - ((LAST_STEP - step) * COUNTDOWN_MS) / LAST_STEP)}ms` } as CSSProperties)
                            : undefined
                    }
                />
            ))}
        </span>
    );
}
