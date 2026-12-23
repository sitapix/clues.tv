import { Box, Flex } from "@chakra-ui/react";
import { PlayerSocket, SessionState, SessionTimeoutType, TriviaClueDecision } from "jparty-shared";
import { type CSSProperties, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";

import PlayerClue from "./PlayerClue";
import PlayerStatus from "./PlayerStatus";
import { formatPlayerName } from "../../misc/client-utils";
import { socket } from "../../misc/socket";
import { getActionWindowElapsedMs, isActionWindowOpen, useIsActionWindowOpen } from "../../session/action-window";
import { useClueView, useSession } from "../../session/session-context";

import "../../style/components/PlayerBuzzer.css";

const TOO_SOON_DURATION_MS = 800;

// same rule as the show: anyone who buzzes too early has to wait for a quarter of a second
const TOO_SOON_LOCKOUT_MS = 250;

const BUZZ_CONFIRMATION_TIMEOUT_MS = 1200;

const MAX_BUZZER_SIZE_PX = 288;

// a circle any smaller than this would waste most of the space that's left
const MIN_CIRCLE_SIZE_PX = 170;

// room for its bottom edge
const BUZZER_MARGIN_PX = 12;

// did this player try to buzz in the last time they had the chance? if so, they'll want to know who got it instead
export let didBuzzLast = false;

// this stays on screen for as long as a player might still get to buzz in, even while someone else is answering.
// the only thing that changes is what it says, so nobody ever has to go looking for it
export default function PlayerBuzzer() {
    const context = useSession();
    const { spotlightResponder, spotlightDecision, getDecision } = useClueView();

    const locked = context.sessionState !== SessionState.ClueTossup;

    const [lockedOut, setLockedOut] = useState(false);
    const isWindowOpen = useIsActionWindowOpen(SessionTimeoutType.BuzzWindow);
    const armed = isWindowOpen && !locked && !lockedOut;

    const [buzzed, setBuzzed] = useState(false);
    const [failed, setFailed] = useState(false);
    const [tooSoon, setTooSoon] = useState(false);

    const spaceRef = useRef<HTMLDivElement>(null);
    const [space, setSpace] = useState({ height: 0, width: 0 });

    useLayoutEffect(() => {
        const element = spaceRef.current;
        if (!element) {
            return;
        }

        const measure = () => setSpace({ height: element.clientHeight, width: element.clientWidth });
        measure();

        const resizeObserver = new ResizeObserver(measure);
        resizeObserver.observe(element);
        return () => resizeObserver.disconnect();
    }, []);

    const buzzerHeight = Math.min(space.height - BUZZER_MARGIN_PX, space.width * 0.8, MAX_BUZZER_SIZE_PX);
    const isWide = buzzerHeight < MIN_CIRCLE_SIZE_PX;
    const buzzerSize = { "--buzzer-height": `${buzzerHeight}px`, "--buzzer-width": isWide ? "100%" : `${buzzerHeight}px` } as CSSProperties;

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

    const isOwnTurn = context.spotlightResponderID === context.ownPlayerID;

    // color isn't enough to tell whether it's live. some people can't tell this red apart from the background
    const getLabel = () => {
        if (!locked) {
            return buzzed ? "Buzzed!" : failed ? "Didn't go through. Tap again" : armed ? "Buzz" : tooSoon ? "Too soon!" : "Wait…";
        }

        // this is only here for a moment, while the buzzer is on its way out
        return isOwnTurn ? "Buzzed!" : tooSoon ? "Too soon!" : "Wait…";
    };

    const getStatus = () => {
        if (context.sessionState === SessionState.ReadingClue) {
            return "Listen…";
        }

        if (!locked) {
            const missedPlayers = Object.values(context.sessionPlayers).filter(player => getDecision(player)?.decision === TriviaClueDecision.Incorrect);
            const [firstPlayer] = missedPlayers;

            if (!firstPlayer) {
                return isWindowOpen || buzzed ? "Buzz if you know it" : "Listen…";
            }

            return missedPlayers.length > 1 ? `${missedPlayers.length} players missed it` : `${formatPlayerName(firstPlayer.name)} missed it`;
        }

        if (isOwnTurn) {
            return "You're up!";
        }

        if (!spotlightResponder) {
            return "Time's up!";
        }

        const name = formatPlayerName(spotlightResponder.name);

        if (context.sessionState === SessionState.ReadingClueDecision && spotlightDecision?.decision === TriviaClueDecision.Incorrect) {
            return `${name} missed it`;
        }

        if (context.sessionState === SessionState.WaitingForClueDecision) {
            return `Is ${name} right?`;
        }

        return didBuzzLast ? `${name} got the buzz` : `${name} is answering`;
    };

    // buzz as soon as the button is touched, rather than waiting for the finger to be lifted
    return (
        <Flex className={"buzzer-screen"}>
            <PlayerStatus status={{ title: getStatus() }} />
            <PlayerClue />

            <Box ref={spaceRef} className={"buzzer-space"} style={buzzerSize}>
                <button
                    type={"button"}
                    className={`buzzer ${armed ? "armed" : ""} ${buzzed && !locked ? "buzzed" : ""} ${failed && !locked ? "failed" : ""} ${isWide ? "wide" : ""}`}
                    aria-disabled={!armed}
                    onPointerDown={attemptBuzz}
                >
                    <span role={"status"}>{getLabel()}</span>
                </button>
            </Box>
        </Flex>
    );
}
