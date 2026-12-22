
import { Flex } from "@chakra-ui/react";
import { PlayerSocket, ServerSocket, SessionState, SessionTimeoutType, TriviaClueDecision } from "jparty-shared";
import { useContext, useEffect, useRef, useState } from "react";

import PlayerClue, { useClueDecision } from "./PlayerClue";
import { LayoutContext } from "../common/Layout";
import { formatPlayerName } from "../../misc/client-utils";
import { Hint, markLearned, useHint } from "../../misc/hints";
import { estimateClientTimeMs, socket } from "../../misc/socket";

import "../../style/components/PlayerBuzzer.css";

const TOO_SOON_DURATION_MS = 800;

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

// this stays on screen for as long as a player might still get to buzz in, even while someone else is answering.
// the only thing that changes is what it says, so nobody ever has to go looking for it
export default function PlayerBuzzer() {
    const context = useContext(LayoutContext);
    const spotlightDecision = useClueDecision(context.spotlightResponderID);

    const locked = context.sessionState !== SessionState.ClueTossup;

    const [armed, setArmed] = useState(!locked && (Date.now() >= buzzerOpenClientTimeMs));
    const [buzzed, setBuzzed] = useState(false);
    const [tooSoon, setTooSoon] = useState(false);
    const showHint = useHint(Hint.Buzz);

    const lockedRef = useRef(locked);
    lockedRef.current = locked;

    const isReadingClueRef = useRef(false);
    isReadingClueRef.current = context.sessionState === SessionState.ReadingClue;
    const tooSoonTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);

    const attemptBuzz = () => {
        if (lockedRef.current) {
            // there's no penalty for this, but it shouldn't feel like the buzzer is broken
            if (isReadingClueRef.current) {
                setTooSoon(true);
                clearTimeout(tooSoonTimeoutRef.current);
                tooSoonTimeoutRef.current = setTimeout(() => setTooSoon(false), TOO_SOON_DURATION_MS);
            }

            return;
        }

        if (Date.now() >= buzzerOpenClientTimeMs) {
            socket.emit(PlayerSocket.Buzz);
            didBuzzLast = true;
            setBuzzed(true);
            markLearned(Hint.Buzz);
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
            clearTimeout(tooSoonTimeoutRef.current);
            buzzerUnmountTimeMs = Date.now();
        };
    }, []);

    // the same buzzer might be used more than once for each clue
    useEffect(() => {
        if (locked) {
            setArmed(false);
            setBuzzed(false);
        }
        else {
            didBuzzLast = false;
        }
    }, [locked]);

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

    const getLabel = () => {
        const spotlightResponder = context.sessionPlayers[context.spotlightResponderID];

        if (!locked) {
            return buzzed ? "Buzzed!" : armed ? "Buzz" : "Get ready...";
        }

        if (context.sessionState === SessionState.ReadingClue) {
            return tooSoon ? "Too soon!" : showHint ? "Buzz when this turns red" : "Wait for it...";
        }

        // these are only here for a moment, while the buzzer is on its way out
        if (context.spotlightResponderID === socket.id) {
            return "Buzzed!";
        }

        if (!spotlightResponder) {
            return "Time's up!";
        }

        const name = formatPlayerName(spotlightResponder.name);

        if ((context.sessionState === SessionState.ReadingClueDecision) && (spotlightDecision?.decision === TriviaClueDecision.Incorrect)) {
            return `${name} missed it. Get ready!`;
        }

        return didBuzzLast ? `${name} beat you to it` : `${name} is answering`;
    }

    // buzz as soon as the button is touched, rather than waiting for the finger to be lifted
    return (
        <Flex className={"buzzer-screen"}>
            <PlayerClue />

            <button className={`buzzer board-text ${(armed && !locked) ? "armed" : ""} ${(buzzed && !locked) ? "buzzed" : ""}`} aria-disabled={!armed || locked} onPointerDown={attemptBuzz}>
                <span role={"status"}>{getLabel()}</span>
            </button>
        </Flex>
    );
}
