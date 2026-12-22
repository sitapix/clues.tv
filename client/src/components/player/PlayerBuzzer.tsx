
import { Flex } from "@chakra-ui/react";
import { PlayerSocket, ServerSocket, SessionTimeoutType } from "jparty-shared";
import { useEffect, useRef, useState } from "react";

import PlayerClue from "./PlayerClue";
import { estimateClientTimeMs, socket } from "../../misc/socket";

import "../../style/components/PlayerBuzzer.css";

let buzzerOpenClientTimeMs = 0;
export let buzzerUnmountTimeMs = 0;

// did this player try to buzz in the last time they had the chance? if so, they'll want to know who beat them to it
export let didBuzzLast = false;

socket.on(ServerSocket.StartTimeout, (timeoutType: SessionTimeoutType, openTimeMs: number, _closeTimeMs: number, windowID: number) => {
    if (timeoutType === SessionTimeoutType.BuzzWindow) {
        buzzerOpenClientTimeMs = estimateClientTimeMs(openTimeMs);

        const responseWindowArrivalSlackMs = Math.round(buzzerOpenClientTimeMs - Date.now());
        socket.emit(PlayerSocket.ResponseWindowArrived, timeoutType, windowID, responseWindowArrivalSlackMs);
    }
});

interface PlayerBuzzerProps {
    // the clue is still being read, but players should be able to get their thumb in position
    locked: boolean
}

export default function PlayerBuzzer({ locked }: PlayerBuzzerProps) {
    const [armed, setArmed] = useState(!locked && (Date.now() >= buzzerOpenClientTimeMs));
    const [buzzed, setBuzzed] = useState(false);

    const lockedRef = useRef(locked);
    lockedRef.current = locked;

    const attemptBuzz = () => {
        if (lockedRef.current) {
            return;
        }

        if (Date.now() >= buzzerOpenClientTimeMs) {
            socket.emit(PlayerSocket.Buzz);
            didBuzzLast = true;
            setBuzzed(true);
            navigator.vibrate?.(50);
        }
    }

    useEffect(() => {
        didBuzzLast = false;

        // it's a race, so anyone playing on a computer shouldn't need to go looking for their mouse
        const handleKeyDown = (e: KeyboardEvent) => {
            const isMenuOpen = !!document.querySelector("[role=dialog]");

            if ((e.code === "Space") && !e.repeat && !isMenuOpen) {
                e.preventDefault();
                attemptBuzz();
            }
        }

        window.addEventListener("keydown", handleKeyDown);

        return () => {
            window.removeEventListener("keydown", handleKeyDown);
            buzzerUnmountTimeMs = Date.now();
        };
    }, []);

    useEffect(() => {
        if (armed || locked) {
            return;
        }

        const interval = setInterval(() => {
            if (Date.now() >= buzzerOpenClientTimeMs) {
                setArmed(true);
            }
        }, 50);

        return () => clearInterval(interval);
    }, [armed, locked]);

    // buzz as soon as the button is touched, rather than waiting for the finger to be lifted
    return (
        <Flex className={"buzzer-screen"}>
            <PlayerClue />

            <button className={`buzzer board-text ${armed ? "armed" : ""} ${buzzed ? "buzzed" : ""}`} aria-disabled={!armed} onPointerDown={attemptBuzz}>
                {buzzed ? "BUZZED!" : armed ? "BUZZ" : locked ? "WAIT FOR IT..." : "GET READY..."}
            </button>
        </Flex>
    );
}
