import { Box } from "@chakra-ui/react";
import { useEffect, useEffectEvent, useState } from "react";
import { PiBackspaceBold } from "react-icons/pi";

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];

// how long they have to hold down delete before it keeps going, and how fast it goes after that
const HOLD_DELAY_MS = 450;
const HOLD_INTERVAL_MS = 90;

const KEY_VIBRATION_MS = 8;

interface WagerPadProps {
    isDisabled: boolean;
    onDigit: (digit: string) => void;
    onErase: () => void;
}

// a phone's own keyboard would cover up everyone's scores. it also closes as soon as they touch the slider, and then everything moves
export default function WagerPad({ isDisabled, onDigit, onErase }: WagerPadProps) {
    const [isHoldingErase, setIsHoldingErase] = useState(false);
    const erase = useEffectEvent(onErase);

    useEffect(() => {
        if (!isHoldingErase || isDisabled) {
            return;
        }

        let timer = setTimeout(function eraseMore() {
            erase();
            timer = setTimeout(eraseMore, HOLD_INTERVAL_MS);
        }, HOLD_DELAY_MS);

        // they could let go anywhere
        const letGo = () => setIsHoldingErase(false);
        window.addEventListener("pointerup", letGo);
        window.addEventListener("pointercancel", letGo);

        return () => {
            clearTimeout(timer);
            window.removeEventListener("pointerup", letGo);
            window.removeEventListener("pointercancel", letGo);
        };
    }, [isHoldingErase, isDisabled]);

    // as soon as it's touched, just like the buzzer. a click without any detail came from a keyboard or a screen reader
    const getKeyProps = (press: () => void) => ({
        type: "button" as const,
        disabled: isDisabled,
        onPointerDown: (e: React.PointerEvent) => {
            if (e.button === 0) {
                navigator.vibrate?.(KEY_VIBRATION_MS);
                press();
            }
        },
        onClick: (e: React.MouseEvent) => e.detail === 0 && press()
    });

    return (
        <Box className={"wager-pad"} role={"group"} aria-label={"Number pad"}>
            {DIGITS.map(digit => (
                <button key={digit} className={"wager-key score-text"} {...getKeyProps(() => onDigit(digit))}>
                    {digit}
                </button>
            ))}

            <button
                className={"wager-key erase"}
                aria-label={"Delete"}
                {...getKeyProps(() => {
                    onErase();
                    setIsHoldingErase(true);
                })}
            >
                <PiBackspaceBold />
            </button>
        </Box>
    );
}
