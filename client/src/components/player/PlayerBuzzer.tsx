import { Flex } from "@chakra-ui/react";
import { PlayerSocket, SessionState, SessionTimeoutType, TriviaClueDecision } from "jparty-shared";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import PlayerClue from "./PlayerClue";
import { formatPlayerName } from "../../misc/client-utils";
import { socket } from "../../misc/socket";
import { getActionWindowElapsedMs, isActionWindowOpen, useIsActionWindowOpen } from "../../session/action-window";
import { useClueView, useSession } from "../../session/session-context";

import "../../style/components/PlayerBuzzer.css";

const TOO_SOON_DURATION_MS = 800;

// same rule as the show: anyone who buzzes too early has to wait for a quarter of a second
const TOO_SOON_LOCKOUT_MS = 250;

const BUZZ_CONFIRMATION_TIMEOUT_MS = 1200;

export let buzzerUnmountTimeMs = 0;

// did this player try to buzz in the last time they had the chance? if so, they'll want to know who got it instead
export let didBuzzLast = false;

// this stays on screen for as long as a player might still get to buzz in, even while someone else is answering.
// the only thing that changes is what it says, so nobody ever has to go looking for it
export default function PlayerBuzzer() {
    const context = useSession();
    const { spotlightResponder, spotlightDecision } = useClueView();

    const locked = context.sessionState !== SessionState.ClueTossup;

    const [lockedOut, setLockedOut] = useState(false);
    const armed = useIsActionWindowOpen(SessionTimeoutType.BuzzWindow) && !locked && !lockedOut;

    const [buzzed, setBuzzed] = useState(false);
    const [failed, setFailed] = useState(false);
    const [tooSoon, setTooSoon] = useState(false);

    const lockedRef = useRef(locked);
    lockedRef.current = locked;

    const isReadingClueRef = useRef(false);
    isReadingClueRef.current = context.sessionState === SessionState.ReadingClue;
    const lockedOutUntilTimeMsRef = useRef(0);
    const buzzCountRef = useRef(0);
    const lockoutTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
    const tooSoonTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);

    const canBuzz = () => !lockedRef.current && isActionWindowOpen(SessionTimeoutType.BuzzWindow) && Date.now() >= lockedOutUntilTimeMsRef.current;

    const attemptBuzz = () => {
        if (canBuzz()) {
            emitBuzz();
            return;
        }

        // it shouldn't feel like the buzzer is broken
        const isTooSoon = lockedRef.current ? isReadingClueRef.current : !isActionWindowOpen(SessionTimeoutType.BuzzWindow);
        if (isTooSoon) {
            lockedOutUntilTimeMsRef.current = Date.now() + TOO_SOON_LOCKOUT_MS;
            setLockedOut(true);
            clearTimeout(lockoutTimeoutRef.current);
            lockoutTimeoutRef.current = setTimeout(() => setLockedOut(false), TOO_SOON_LOCKOUT_MS);

            setTooSoon(true);
            clearTimeout(tooSoonTimeoutRef.current);
            tooSoonTimeoutRef.current = setTimeout(() => setTooSoon(false), TOO_SOON_DURATION_MS);
        }
    };

    const emitBuzz = () => {
        const buzzID = ++buzzCountRef.current;

        const handleResult = (wasReceived: boolean) => {
            // this could be about an older buzz, or maybe someone else is already answering
            if (!wasReceived && buzzID === buzzCountRef.current && !lockedRef.current) {
                didBuzzLast = false;
                setBuzzed(false);
                setFailed(true);
            }
        };

        didBuzzLast = true;
        setBuzzed(true);
        setFailed(false);
        navigator.vibrate?.(50);

        // a buzz that waits for us to reconnect would be too late to matter
        if (!socket.connected) {
            handleResult(false);
            return;
        }

        // the fastest reaction wins, so how long it takes for this to reach the server doesn't make a difference
        const reactionTimeMs = getActionWindowElapsedMs(SessionTimeoutType.BuzzWindow);

        socket
            .timeout(BUZZ_CONFIRMATION_TIMEOUT_MS)
            .emit(PlayerSocket.Buzz, reactionTimeMs, (timeoutError: Error | null, wasReceived: boolean) => handleResult(!timeoutError && wasReceived));
    };

    const attemptKeyboardBuzz = useEffectEvent(attemptBuzz);

    useEffect(() => {
        // it's a race, so anyone playing on a computer shouldn't need to go looking for their mouse
        const handleKeyDown = (e: KeyboardEvent) => {
            const isMenuOpen = !!document.querySelector("[role=dialog]");

            if (e.code === "Space" && !e.repeat && !isMenuOpen) {
                e.preventDefault();
                attemptKeyboardBuzz();
            }
        };

        window.addEventListener("keydown", handleKeyDown);

        return () => {
            window.removeEventListener("keydown", handleKeyDown);
            clearTimeout(lockoutTimeoutRef.current);
            clearTimeout(tooSoonTimeoutRef.current);
            buzzerUnmountTimeMs = Date.now();
        };
    }, []);

    // the same buzzer might be used more than once for each clue
    useEffect(() => {
        if (locked) {
            setBuzzed(false);
            setFailed(false);
        } else {
            didBuzzLast = false;
        }
    }, [locked]);

    const getLabel = () => {
        if (!locked) {
            return buzzed ? "Buzzed!" : failed ? "Didn't go through. Tap again" : armed ? "Buzz" : tooSoon ? "Too soon!" : "Get ready…";
        }

        if (context.sessionState === SessionState.ReadingClue) {
            return tooSoon ? "Too soon!" : "Listen… buzz when it's red";
        }

        // these are only here for a moment, while the buzzer is on its way out
        if (context.spotlightResponderID === context.ownPlayerID) {
            return "Buzzed!";
        }

        if (!spotlightResponder) {
            return "Time's up!";
        }

        const name = formatPlayerName(spotlightResponder.name);

        if (context.sessionState === SessionState.ReadingClueDecision && spotlightDecision?.decision === TriviaClueDecision.Incorrect) {
            return `${name} missed it. Get ready!`;
        }

        if (context.sessionState === SessionState.WaitingForClueDecision) {
            return `Checking ${name}'s answer…`;
        }

        return didBuzzLast ? `${name} got the buzz` : `${name} is answering`;
    };

    // buzz as soon as the button is touched, rather than waiting for the finger to be lifted
    return (
        <Flex className={"buzzer-screen"}>
            <PlayerClue />

            <button
                type={"button"}
                className={`buzzer board-text ${armed ? "armed" : ""} ${buzzed && !locked ? "buzzed" : ""} ${failed && !locked ? "failed" : ""}`}
                aria-disabled={!armed}
                onPointerDown={attemptBuzz}
            >
                <span role={"status"}>{getLabel()}</span>
            </button>
        </Flex>
    );
}
