import { Box, Button, Flex, Input, Stack, Text } from "@chakra-ui/react";
import { MAX_CLUE_RESPONSE_LENGTH, type Player, PlayerResponseType, SessionTimeoutType, TriviaClueBonus } from "clues-shared";
import { type FormEvent, useEffect, useEffectEvent, useRef, useState } from "react";

import PlayerClue from "./PlayerClue";
import { announce } from "./PlayerAnnouncer";
import { joinSentences } from "./PlayerStatus";
import { formatDollarValueString } from "../../misc/client-utils";
import { NO_AUTOFILL } from "../../misc/no-autofill";
import { checkConnection, socket } from "../../misc/socket";
import { focusFieldAfterTaps, useIsKeyboardMissing } from "../../misc/still-page";
import { isActionWindowOpen, useActionWindow, useIsActionWindowOpen } from "../../session/action-window";
import { getResponseDraft, ResponseSender } from "../../session/response-draft";
import { useClueView, useSession } from "../../session/session-context";

// it's usually gone before this. any longer, and they'll wonder whether it worked
const SHOW_SENDING_DELAY_MS = 400;

// a connection can be dead without anyone telling us
const RESEND_INTERVAL_MS = 2000;

interface PlayerResponseProps {
    windowID: string;
    player: Player;
    responseType: PlayerResponseType;
}

export default function PlayerResponse({ windowID, player, responseType }: PlayerResponseProps) {
    const context = useSession();
    const { triviaClue } = useClueView();
    // a reconnect can restore the newer draft in this tab. after a refresh the server's copy is all we have
    const [response, setResponse] = useState(() => getResponseDraft(windowID)?.response ?? String(player.responses[responseType] || ""));
    // this screen goes away once the server knows about it
    const [isLockedIn, setIsLockedIn] = useState(() => !!getResponseDraft(windowID)?.isLockedIn);
    const [isSending, setIsSending] = useState(false);
    const [sender] = useState(
        () =>
            new ResponseSender(windowID, (event, text, id) => {
                // don't let the socket queue old edits. we'll send the latest one when we're back
                if (socket.connected) {
                    socket.emit(event, text, id);
                }
            })
    );
    const actionWindow = useActionWindow();
    const windowOpen = useIsActionWindowOpen(SessionTimeoutType.ResponseWindow);
    const isPaused = !!context.pauseReason;
    const inputRef = useRef<HTMLInputElement>(null);

    const isKeyboardMissing = useIsKeyboardMissing(!isPaused && !isLockedIn);

    // the sooner this is after a tap, the more likely it is that a phone opens its keyboard. so this doesn't wait for the clock to start.
    // pausing puts the keyboard away
    useEffect(() => {
        if (isPaused) {
            return;
        }

        return focusFieldAfterTaps(inputRef);
    }, [isPaused]);

    const resend = useEffectEvent(() => {
        if (windowOpen && !isPaused && context.responseWindowID === windowID) {
            sender.flush();
        }
    });

    // we're someone else to the server every time that we reconnect
    // biome-ignore lint/correctness/useExhaustiveDependencies: see above
    useEffect(() => {
        resend();
        return () => sender.cancel();
    }, [windowOpen, isPaused, context.ownPlayerID, sender]);

    // nobody should have to wonder whether their answer counts
    useEffect(() => {
        if (!isLockedIn || isPaused || !windowOpen) {
            return;
        }

        let waiting = true;
        const timeout = setTimeout(() => setIsSending(true), socket.connected ? SHOW_SENDING_DELAY_MS : 0);
        const interval = setInterval(() => checkConnection().then(isConnected => waiting && isConnected && resend()), RESEND_INTERVAL_MS);

        return () => {
            waiting = false;
            clearTimeout(timeout);
            clearInterval(interval);
        };
    }, [isLockedIn, isPaused, windowOpen]);

    const isWager = responseType === PlayerResponseType.Wager;

    const emitUpdateResponse = (response: string) => {
        // they can already type before the clock starts. the server only listens to it after that, and then it gets all of this (see resend)
        if (isLockedIn || isPaused) {
            return;
        }

        // wagers are whole numbers. there's no reason to let someone type anything else
        if (isWager) {
            response = response.replace(/\D/g, "");
        }

        setResponse(response);
        sender.edit(response, actionWindow?.closeTimeMs ?? 0);
    };

    const lockIn = (response: string) => {
        if (isLockedIn || isPaused || !isActionWindowOpen(SessionTimeoutType.ResponseWindow)) {
            return;
        }

        setResponse(response);
        setIsLockedIn(true);
        sender.lockIn(response);
    };

    const canLockIn = !!response.trim();

    // neither of these can be undone. they share a button, so that a finger that slips can't hit the wrong one
    const isPassing = !isWager && !canLockIn;

    const emitSubmitResponse = (e: FormEvent) => {
        e.preventDefault();

        if (canLockIn) {
            lockIn(response);
        }
    };

    // it costs the same as a wrong answer, but nobody has to sit around and wait for it
    const emitPass = () => lockIn("");

    const wager = parseInt(response, 10);
    const isWagerInvalid = isWager && !Number.isNaN(wager) && (wager < player.minWager || wager > player.maxWager);

    const actualWager = Math.min(Math.max(wager, player.minWager), player.maxWager);

    const wagerRange = `${formatDollarValueString(player.minWager)} to ${formatDollarValueString(player.maxWager)}`;

    const detail = player.playingAlong
        ? "Just for pride. Your score won't change"
        : triviaClue?.bonus === TriviaClueBonus.AllPlay
          ? "Wrong guesses are free"
          : undefined;

    // everyone else can tell from the keyboard and the text box
    const message = joinSentences(isWager ? ["Make your wager", `Anything from ${wagerRange}`] : ["Your answer?", ...(detail ? [detail] : [])]);
    useEffect(() => announce(message), [message]);

    const wagerOptions = [
        { label: "Min", value: player.minWager },
        { label: "Half", value: Math.max(Math.round(player.maxWager / 2), player.minWager) },
        { label: "All in!", value: player.maxWager }
    ];

    return (
        // the keyboard takes up half of the screen, so everything has to fit in what's left
        <Flex className={"response-screen"}>
            <PlayerClue isLarge />

            <form onSubmit={emitSubmitResponse}>
                {isWager && (
                    <Text id={"wager-range"} className={"setting-name"}>
                        Wager {wagerRange}
                    </Text>
                )}
                {/* they're next to each other, so that the keyboard can't cover up only one of them */}
                <Flex className={"response-row"}>
                    <Input
                        ref={inputRef}
                        aria-label={isWager ? "Your wager" : "Your answer"}
                        aria-describedby={isWager ? "wager-range" : undefined}
                        placeholder={isWager ? "Amount" : isKeyboardMissing ? "Tap to type" : "Your answer"}
                        value={response}
                        onChange={e => emitUpdateResponse(e.target.value)}
                        isInvalid={isWagerInvalid}
                        // a tap on a disabled field does nothing at all, and it might be the only thing that opens the keyboard
                        isDisabled={isPaused || isSending}
                        inputMode={isWager ? "numeric" : "text"}
                        maxLength={isWager ? 9 : MAX_CLUE_RESPONSE_LENGTH}
                        enterKeyHint={"send"}
                        autoCapitalize={"none"}
                        {...NO_AUTOFILL}
                        autoCorrect={"off"}
                        spellCheck={false}
                    />

                    {/* both of them are always here, so that it's never any narrower than what it says next */}
                    <Box className={"response-button"}>
                        <Button
                            type={"submit"}
                            isDisabled={!windowOpen || !canLockIn}
                            isLoading={isSending}
                            loadingText={"Sending"}
                            className={"primary-button"}
                            visibility={isPassing ? "hidden" : "visible"}
                        >
                            Lock it in
                        </Button>
                        {!isWager && (
                            <Button
                                onClick={emitPass}
                                isDisabled={!windowOpen}
                                isLoading={isSending}
                                loadingText={"Sending"}
                                className={"secondary-button"}
                                visibility={isPassing ? "visible" : "hidden"}
                            >
                                I don't know
                            </Button>
                        )}
                    </Box>
                </Flex>

                {detail && !isWager && <Text className={"muted-text response-detail"}>{detail}</Text>}

                {isWager && (
                    <Stack className={"response-options"} direction={"row"} justifyContent={"center"}>
                        {wagerOptions.map(option => (
                            <Button
                                key={option.label}
                                aria-label={`${option.label} ${formatDollarValueString(option.value)}`}
                                // this would put the keyboard away, and then "Lock it in" moves while they're reaching for it
                                onMouseDown={e => e.preventDefault()}
                                onClick={() => emitUpdateResponse(`${option.value}`)}
                                isDisabled={!windowOpen || isSending}
                                className={"secondary-button"}
                            >
                                {option.label}
                                <span>{formatDollarValueString(option.value)}</span>
                            </Button>
                        ))}
                    </Stack>
                )}

                {isWagerInvalid && (
                    <Text role={"alert"} marginTop={"var(--space-together)"} className={"error-text"}>
                        This will count as {formatDollarValueString(actualWager)}
                    </Text>
                )}

                {/* always takes up space, so that the button doesn't move while they're typing */}
                {isWager && (
                    <Text role={"status"} className={"wager-outcome"}>
                        {!Number.isNaN(wager) && (
                            <>
                                Right: <b className={"score-change correct"}>{formatDollarValueString(player.score + actualWager)}</b>. Wrong:{" "}
                                <b className={"score-change incorrect"}>{formatDollarValueString(player.score - actualWager)}</b>
                            </>
                        )}
                    </Text>
                )}
            </form>
        </Flex>
    );
}
