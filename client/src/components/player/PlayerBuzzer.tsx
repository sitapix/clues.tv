import { Box, Flex } from "@chakra-ui/react";
import { PlayerSocket, SessionState, SessionTimeoutType, TriviaClueDecision } from "clues-shared";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";

import BuzzerLights from "./BuzzerLights";
import PlayerClue from "./PlayerClue";
import PlayerScoreTiles from "./PlayerScoreTiles";
import PlayerStatus, { type PlayerStatusInfo } from "./PlayerStatus";
import { getAnsweringStatus, getJudgingStatus, getRuledStatus } from "./responder-status";
import { formatPlayerName } from "../../misc/client-utils";
import { socket } from "../../misc/socket";
import { buzzTimer, isActionWindowOpen, useActionWindow, useIsActionWindowOpen } from "../../session/action-window";
import { useClueView, useSession } from "../../session/session-context";

import "../../style/components/PlayerBuzzer.css";

const TOO_SOON_DURATION_MS = 800;

// anyone who buzzes too early has to wait for a quarter of a second
const TOO_SOON_LOCKOUT_MS = 250;

const BUZZ_CONFIRMATION_TIMEOUT_MS = 1200;

// did this player try to buzz in the last time they had the chance? if so, they'll want to know who got it instead
export let didBuzzLast = false;

// this stays on screen for as long as a player might still get to buzz in, even while someone else is answering.
// whatever's going on takes the place of the button, so nobody ever has to go looking for either of them
export default function PlayerBuzzer() {
    const context = useSession();
    const { spotlightResponder, spotlightDecision, getDecision } = useClueView();

    const actionWindow = useActionWindow();

    // after a miss, we know when the buzzers open again before we hear that it's time to. the buzzer comes back early enough for all of its
    // lights, and bad wifi shouldn't make anyone late
    const isReopened =
        context.sessionState === SessionState.ReadingClueDecision &&
        actionWindow?.type === SessionTimeoutType.BuzzWindow &&
        actionWindow.isOpeningSoon &&
        !actionWindow.isOnHold;
    const locked = context.sessionState !== SessionState.ClueTossup && !isReopened;

    const [lockedOut, setLockedOut] = useState(false);
    const isWindowOpen = useIsActionWindowOpen(SessionTimeoutType.BuzzWindow);
    const armed = isWindowOpen && !locked && !lockedOut;

    // the lights shouldn't invite another tap while this player still has to wait
    const openTimeMs =
        !locked && !lockedOut && actionWindow?.type === SessionTimeoutType.BuzzWindow && !actionWindow.isOnHold ? actionWindow.openTimeMs : undefined;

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

    // the browser can draw the red button on the first frame after it's in the page
    useLayoutEffect(() => {
        if (!armed || openTimeMs === undefined || document.hidden) {
            return;
        }

        const frame = requestAnimationFrame(() => buzzTimer.recordFrame(openTimeMs, lockedOutUntilTimeMsRef.current));
        return () => cancelAnimationFrame(frame);
    }, [armed, openTimeMs]);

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
        const reactionTimeMs = buzzTimer.getReactionTimeMs();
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

    const getWaitingLabel = () => {
        // these take turns on the button, so that there's nothing else to read but the clue
        if (context.sessionState === SessionState.ReadingClue) {
            return "Get ready…";
        }

        if (!locked) {
            const missedPlayers = Object.values(context.sessionPlayers).filter(player => getDecision(player)?.decision === TriviaClueDecision.Incorrect);
            const [firstPlayer] = missedPlayers;

            if (!firstPlayer) {
                return "Get ready…";
            }

            return missedPlayers.length > 1 ? `${missedPlayers.length} players missed it` : `${formatPlayerName(firstPlayer.name)} missed it`;
        }

        return "Wait…";
    };

    // there's nothing to press while someone else has their turn, so this shouldn't look like a button
    const getMessage = (): PlayerStatusInfo | undefined => {
        // our own turn is only here for a moment, while the buzzer is on its way out
        if (!locked || isOwnTurn || context.sessionState === SessionState.ReadingClue) {
            return undefined;
        }

        if (!spotlightResponder) {
            return { title: "Time's up!" };
        }

        if (context.sessionState === SessionState.ReadingClueDecision && spotlightDecision?.decision === TriviaClueDecision.Incorrect) {
            return getRuledStatus(spotlightResponder, false, spotlightDecision.clueValue);
        }

        if (context.sessionState === SessionState.WaitingForClueDecision) {
            return getJudgingStatus(spotlightResponder, context.hasBigScreen);
        }

        return getAnsweringStatus(spotlightResponder, context.hasBigScreen, didBuzzLast ? "got the buzz" : undefined);
    };

    const message = getMessage();

    // color isn't enough to tell whether it's live. some people can't tell this red apart from the background
    const getLabel = () => {
        if (locked ? isOwnTurn : buzzed) {
            return "Buzzed!";
        }

        if (!locked && failed) {
            return "Didn't go through. Tap again";
        }

        return armed ? "Buzz" : tooSoon ? "Too soon!" : getWaitingLabel();
    };

    // buzz as soon as the button is touched, rather than waiting for the finger to be lifted
    return (
        <Flex className={"buzzer-screen"}>
            <PlayerClue isLarge />

            {/* above the buzzer, where a hand can't cover them up */}
            <PlayerScoreTiles isChangeInStatus />

            <Box className={`buzzer-space ${message ? "message-space" : ""}`}>
                {message ? (
                    <PlayerStatus status={message} variant={"panel"} />
                ) : (
                    <button
                        type={"button"}
                        className={`buzzer ${armed ? "armed" : ""} ${!locked && !isWindowOpen ? "ready" : ""} ${buzzed && !locked ? "buzzed" : ""} ${failed && !locked ? "failed" : ""}`}
                        aria-disabled={!armed}
                        onPointerDown={attemptBuzz}
                        // a click without any detail came from a keyboard or a screen reader. everything else was already handled as soon as it was touched
                        onClick={e => e.detail === 0 && attemptBuzz()}
                    >
                        {(!locked || context.sessionState === SessionState.ReadingClue) && (
                            <BuzzerLights key={openTimeMs} openTimeMs={openTimeMs} isOpen={armed} />
                        )}
                        <span role={"status"}>{getLabel()}</span>
                    </button>
                )}
            </Box>
        </Flex>
    );
}
