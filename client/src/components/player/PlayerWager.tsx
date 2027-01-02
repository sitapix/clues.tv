import { Box, Flex, Text } from "@chakra-ui/react";
import { type Player, PlayerResponseType, PlayerState, SessionState } from "clues-shared";
import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { PiArrowUpBold } from "react-icons/pi";

import { announce } from "./PlayerAnnouncer";
import PlayerClue from "./PlayerClue";
import PlayerScoreTiles from "./PlayerScoreTiles";
import { joinSentences } from "./PlayerStatus";
import WagerAmount, { getOutcomesStyle, getWagerOutcomes, shakeWager } from "./WagerAmount";
import WagerPad from "./WagerPad";
import WagerResult, { WAGER_RESULT_TIME_MS, type WagerOrigin } from "./WagerResult";
import WagerSlider from "./WagerSlider";
import { formatDollarValueString } from "../../misc/client-utils";
import { createWagerInput, eraseDigit, getWagerAmount, moveCursor, selectWager, typeDigit, type WagerInput } from "../../misc/wager-input";
import { useActionWindow } from "../../session/action-window";
import { useSession } from "../../session/session-context";
import { useResponse } from "../../session/use-response";

import "../../style/components/PlayerWager.css";

// this can't be undone. so a finger that slips off of whatever it was doing doesn't count, but anything that someone does on purpose takes longer
const STRAY_TAP_TIME_MS = 100;

const SHOW_MAX_TIME_MS = 1600;

// it's the same as when the timer turns gold
const LOW_TIME_REMAINING_MS = 5500;

// a tap when it's sent, and then another one when it lands (see WagerResult). iphones can't do this, so they have a switch instead
const LOCK_IN_VIBRATION_MS = [12, 420, 35];

// react doesn't know about this one
const SWITCH_PROPS = { switch: "" };

interface PlayerWagerProps {
    windowID: string;
    player: Player;
    // everyone else might've already moved on, but this stays until they've seen that it worked
    onDone: () => void;
    // goes next to the timer, because that's what it's about
    onTimerNote: (note: string) => void;
}

// typing and sliding are two ways to change the same number, and both of them are always here. so there's nothing to open, and nothing moves
export default function PlayerWager({ windowID, player, onDone, onTimerNote }: PlayerWagerProps) {
    const context = useSession();
    const actionWindow = useActionWindow();
    const { response, edit, lockIn, isLockedIn, isSending, isWindowOpen, isPaused } = useResponse(
        windowID,
        String(player.responses[PlayerResponseType.Wager] || "")
    );

    const [input, setInput] = useState(() => createWagerInput(response));
    const [isSliding, setIsSliding] = useState(false);
    const [isResting, setIsResting] = useState(false);
    const [isOverMax, setIsOverMax] = useState(false);
    const [isLowOnTime, setIsLowOnTime] = useState(false);
    // a screen reader already hears about it from the slider, unless they typed it
    const [typedAmount, setTypedAmount] = useState<number | undefined>(undefined);

    const boxRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const restTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
    const maxTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
    const originRef = useRef<WagerOrigin | undefined>(undefined);
    const endTimeMsRef = useRef(-Infinity);

    const isOver = context.sessionState !== SessionState.WagerResponse || context.responseWindowID !== windowID;
    const isDone = isLockedIn || isOver;

    const { score, maxWager } = player;
    const amount = getWagerAmount(input);
    const outcomes = getWagerOutcomes(score, amount ?? 0);
    const isAllIn = amount !== undefined && amount > 0 && amount === maxWager;
    const canLockIn = amount !== undefined && isWindowOpen && !isPaused && !isDone;

    const update = (newInput: WagerInput) => {
        setInput(newInput);
        setIsOverMax(false);

        if (newInput.digits !== input.digits) {
            edit(String(getWagerAmount(newInput) ?? ""));
        }
    };

    const rest = () => {
        setIsResting(true);
        clearTimeout(restTimeoutRef.current);
        restTimeoutRef.current = setTimeout(() => setIsResting(false), STRAY_TAP_TIME_MS);
    };

    useEffect(
        () => () => {
            clearTimeout(restTimeoutRef.current);
            clearTimeout(maxTimeoutRef.current);
        },
        []
    );

    const handleDigit = (digit: string) => {
        if (isDone || isPaused) {
            return;
        }

        rest();
        const newInput = typeDigit(input, digit, maxWager);

        if (newInput) {
            update(newInput);
            setTypedAmount(getWagerAmount(newInput));
            return;
        }

        setIsOverMax(true);
        clearTimeout(maxTimeoutRef.current);
        maxTimeoutRef.current = setTimeout(() => setIsOverMax(false), SHOW_MAX_TIME_MS);
        shakeWager(boxRef.current);
    };

    const handleErase = () => {
        if (isDone || isPaused) {
            return;
        }

        rest();
        const newInput = eraseDigit(input);
        update(newInput);
        setTypedAmount(getWagerAmount(newInput));
    };

    const handleSlide = (newAmount: number) => {
        update(createWagerInput(String(newAmount)));
        setTypedAmount(undefined);
    };

    // the host can fix someone's score at any time, and then there might be less to wager. the server does the same thing
    const limitWager = useEffectEvent(() => {
        if (player.state === PlayerState.PromptWager && !isDone && amount !== undefined && amount > maxWager) {
            update(createWagerInput(String(maxWager)));
        }
    });

    // biome-ignore lint/correctness/useExhaustiveDependencies: see above
    useEffect(() => limitWager(), [maxWager]);

    const rememberOrigin = (isButtonPressed: boolean) => {
        const box = boxRef.current?.getBoundingClientRect();
        const amountText = boxRef.current?.querySelector(".wager-amount-text")?.getBoundingClientRect();

        if (box && amountText) {
            originRef.current = { amount: amountText, box, button: isButtonPressed ? buttonRef.current?.getBoundingClientRect() : undefined };
            endTimeMsRef.current = performance.now();
        }
    };

    const handleLockIn = () => {
        if (!canLockIn || isSliding) {
            return;
        }

        rememberOrigin(true);

        if (lockIn(String(amount))) {
            navigator.vibrate?.(LOCK_IN_VIBRATION_MS);
        }
    };

    // nobody types a number and taps the button this quickly, but pressing enter right after the last digit is normal
    const handleTap = (e: { detail: number }) => {
        if (!isResting || e.detail === 0) {
            handleLockIn();
        }
    };

    const handleKeyDown = useEffectEvent((e: KeyboardEvent) => {
        const isMenuOpen = !!document.querySelector("[role=dialog]");

        // whatever has focus might already have a use for it
        if (isMenuOpen || isDone || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) {
            return;
        }

        if (/^\d$/.test(e.key)) {
            handleDigit(e.key);
        } else if (e.key === "Backspace") {
            handleErase();
        } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            update(moveCursor(input, input.cursor + (e.key === "ArrowLeft" ? -1 : 1)));
        } else if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) {
            handleLockIn();
        } else {
            return;
        }

        e.preventDefault();
    });

    useEffect(() => {
        const listener = (e: KeyboardEvent) => handleKeyDown(e);
        window.addEventListener("keydown", listener);
        return () => window.removeEventListener("keydown", listener);
    }, []);

    const closeTimeMs = actionWindow?.isOnHold ? undefined : actionWindow?.closeTimeMs;
    useEffect(() => {
        setIsLowOnTime(false);

        if (closeTimeMs === undefined) {
            return;
        }

        const timeout = setTimeout(() => setIsLowOnTime(true), Math.max(closeTimeMs - LOW_TIME_REMAINING_MS - Date.now(), 0));
        return () => clearTimeout(timeout);
    }, [closeTimeMs]);

    // it might look like they're about to lose everything they just picked, but the server already has it
    const timerNote = isLowOnTime && amount !== undefined && !isDone ? "Counts when time's up" : "";
    const showTimerNote = useEffectEvent(onTimerNote);
    useEffect(() => {
        showTimerNote(timerNote);
        return () => showTimerNote("");
    }, [timerNote]);

    // everything is still where it was, because this runs before the result is measured
    const [hasEnded, setHasEnded] = useState(isDone);
    const handleEnd = useEffectEvent(() => {
        if (isDone && !hasEnded) {
            if (!originRef.current) {
                rememberOrigin(false);
            }

            setHasEnded(true);
        }
    });

    // biome-ignore lint/correctness/useExhaustiveDependencies: see above
    useLayoutEffect(() => handleEnd(), [isDone]);

    const finish = useEffectEvent(onDone);
    useEffect(() => {
        if (!isOver) {
            return;
        }

        const timeout = setTimeout(() => finish(), Math.max(endTimeMsRef.current + WAGER_RESULT_TIME_MS - performance.now(), 0));
        return () => clearTimeout(timeout);
    }, [isOver]);

    const numWaiting = isOver
        ? 0
        : Object.values(context.sessionPlayers).filter(other => other.connected && !other.submitted && other.state === PlayerState.PromptWager).length;

    // the game can't move on without it, unless time ran out. and then the server already had the same amount
    const isUnconfirmed = isSending && !isOver;
    const title = isUnconfirmed ? "Sending" : isLockedIn ? "Locked in" : "Time's up";
    const detail = isLockedIn && !isUnconfirmed && numWaiting > 0 ? `Waiting on ${numWaiting} more` : undefined;

    const message = isDone
        ? joinSentences([title, formatDollarValueString(amount ?? 0), ...(detail ? [detail] : [])])
        : joinSentences(["Make your wager", `Anything up to ${formatDollarValueString(maxWager)}`]);
    useEffect(() => announce(message), [message]);

    const spokenAmount = (value: number) => {
        const { right, wrong } = getWagerOutcomes(score, value);
        return `${formatDollarValueString(value)}. ${right} if right, ${wrong} if wrong`;
    };

    return (
        <Flex className={"wager-screen"}>
            <PlayerClue isLarge />
            <PlayerScoreTiles isRanked />

            <Box className={`wager-controls ${hasEnded ? "done" : ""}`}>
                <Box ref={boxRef} className={"wager-box"}>
                    <WagerAmount
                        input={input}
                        isSliding={isSliding}
                        isAllIn={isAllIn}
                        onMoveCursor={cursor => !isDone && update(moveCursor(input, cursor))}
                        onSelect={() => !isDone && update(selectWager(input))}
                    />

                    <button
                        ref={buttonRef}
                        type={"button"}
                        className={"wager-button"}
                        aria-label={"Lock it in"}
                        disabled={!canLockIn}
                        onClick={handleTap}
                        // the page listens for this key too
                        onKeyDown={(e: ReactKeyboardEvent) => e.key === "Enter" && e.stopPropagation()}
                    >
                        <PiArrowUpBold />
                    </button>

                    {/* iphones don't let a website vibrate, but their own switches always do. so there's an invisible one in front of the button, for as
                    long as a tap would count. anywhere else, it's only a checkbox that does the same thing */}
                    <input
                        type={"checkbox"}
                        {...SWITCH_PROPS}
                        className={"wager-button-switch"}
                        tabIndex={-1}
                        aria-hidden
                        disabled={!canLockIn || isSliding || isResting}
                        onChange={handleLockIn}
                        checked={false}
                    />

                    {amount === undefined ? (
                        <Text className={"wager-outcomes muted-text"}>Your wager</Text>
                    ) : (
                        <Flex className={"wager-outcomes"} style={getOutcomesStyle(score, maxWager)} aria-hidden>
                            <span>
                                <b className={"score-text correct"}>{outcomes.right}</b> if right
                            </span>
                            <span>
                                <b className={"score-text incorrect"}>{outcomes.wrong}</b> if wrong
                            </span>
                        </Flex>
                    )}

                    <WagerSlider
                        amount={amount ?? 0}
                        maxWager={maxWager}
                        valueText={amount === undefined ? "Nothing yet" : spokenAmount(amount)}
                        isDisabled={isDone || isPaused}
                        onSlide={handleSlide}
                        onStart={() => setIsSliding(true)}
                        onEnd={() => {
                            setIsSliding(false);
                            rest();
                        }}
                    />

                    {/* right under the end of the slider, because that's what it is */}
                    <Text className={`wager-max ${isOverMax ? "over" : ""}`}>Max {formatDollarValueString(maxWager)}</Text>

                    <span role={"status"} className={"visually-hidden"}>
                        {isOverMax ? `The max is ${formatDollarValueString(maxWager)}` : typedAmount !== undefined && spokenAmount(typedAmount)}
                    </span>
                </Box>

                <WagerPad isDisabled={isDone || isPaused} onDigit={handleDigit} onErase={handleErase} />

                {hasEnded && (
                    <WagerResult amount={amount ?? 0} title={title} detail={detail} isLockedIn={isLockedIn && !isUnconfirmed} origin={originRef.current} />
                )}
            </Box>
        </Flex>
    );
}
