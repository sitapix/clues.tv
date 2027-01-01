import { Button, Flex, Text } from "@chakra-ui/react";
import { type FocusEvent, useEffect, useEffectEvent, useRef } from "react";

interface LeaveQuestionProps {
    onStay: () => void;
    onLeave: () => void;
}

// right below the button that asks it. doing anything else means that they're staying
export default function LeaveQuestion({ onStay, onLeave }: LeaveQuestionProps) {
    const questionRef = useRef<HTMLDivElement>(null);
    const stayButtonRef = useRef<HTMLButtonElement>(null);
    const stay = useEffectEvent(onStay);

    useEffect(() => {
        const opener = document.activeElement;
        stayButtonRef.current?.focus({ preventScroll: true });

        const handlePointerDown = (e: PointerEvent) => {
            // the button itself is in there too, and it already knows what to do
            if (e.target instanceof Node && !questionRef.current?.parentElement?.contains(e.target)) {
                stay();
            }
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                stay();
            }
        };

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);

            if (document.activeElement === document.body && opener instanceof HTMLElement && opener.isConnected) {
                opener.focus({ preventScroll: true });
            }
        };
    }, []);

    // there isn't a next one if they only switched to another window
    const handleBlur = (e: FocusEvent) => {
        if (e.relatedTarget && !questionRef.current?.parentElement?.contains(e.relatedTarget)) {
            onStay();
        }
    };

    return (
        <div ref={questionRef} role={"dialog"} aria-label={"Leave this game?"} className={"host-panel leave-question"} onBlur={handleBlur}>
            <Text marginBottom={"0.75em"}>End this game for everyone who joined?</Text>
            <Flex gap={"0.5em"}>
                <Button ref={stayButtonRef} onClick={onStay} className={"secondary-button"} flex={1}>
                    Stay
                </Button>
                <Button onClick={onLeave} className={"danger-button"} flex={1}>
                    Leave
                </Button>
            </Flex>
        </div>
    );
}
