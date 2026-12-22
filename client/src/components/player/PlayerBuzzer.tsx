
import { PlayerSocket, ServerSocket, SessionTimeoutType } from "jparty-shared";
import { useEffect, useState } from "react";

import { estimateClientTimeMs, socket } from "../../misc/socket";

import "../../style/components/PlayerBuzzer.css";

let buzzerOpenClientTimeMs = 0;
export let buzzerUnmountTimeMs = 0;

socket.on(ServerSocket.StartTimeout, (timeoutType: SessionTimeoutType, openTimeMs: number, _closeTimeMs: number, windowID: number) => {
    if (timeoutType === SessionTimeoutType.BuzzWindow) {
        buzzerOpenClientTimeMs = estimateClientTimeMs(openTimeMs);

        const responseWindowArrivalSlackMs = Math.round(buzzerOpenClientTimeMs - Date.now());
        socket.emit(PlayerSocket.ResponseWindowArrived, timeoutType, windowID, responseWindowArrivalSlackMs);
    }
});

export default function PlayerBuzzer() {
    const [armed, setArmed] = useState(Date.now() >= buzzerOpenClientTimeMs);
    const [buzzed, setBuzzed] = useState(false);

    const attemptBuzz = () => {
        if (Date.now() >= buzzerOpenClientTimeMs) {
            socket.emit(PlayerSocket.Buzz);
            setBuzzed(true);
            navigator.vibrate?.(50);
        }
    }

    useEffect(() => {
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
        if (armed) {
            return;
        }

        const interval = setInterval(() => {
            if (Date.now() >= buzzerOpenClientTimeMs) {
                setArmed(true);
            }
        }, 50);

        return () => clearInterval(interval);
    }, [armed]);

    // buzz as soon as the button is touched, rather than waiting for the finger to be lifted
    return (
        <button className={`buzzer board-text ${armed ? "armed" : ""} ${buzzed ? "buzzed" : ""}`} aria-disabled={!armed} onPointerDown={attemptBuzz}>
            {buzzed ? "BUZZED!" : armed ? "BUZZ" : "GET READY..."}
        </button>
    );
}
