import { Button, Flex, Input, Stack, Text } from "@chakra-ui/react";
import { MAX_CLUE_RESPONSE_LENGTH, type Player, PlayerResponseType, PlayerSocket, SessionState, SessionTimeoutType, TriviaClueBonus } from "clues-shared";
import { type FormEvent, useEffect, useEffectEvent, useRef, useState } from "react";

import PlayerClue from "./PlayerClue";
import { announce } from "./PlayerAnnouncer";
import { joinSentences } from "./PlayerStatus";
import { formatDollarValueString } from "../../misc/client-utils";
import { NO_AUTOFILL } from "../../misc/no-autofill";
import { checkConnection, socket } from "../../misc/socket";
import { focusFieldAfterTaps } from "../../misc/still-page";
import { isActionWindowOpen, useIsActionWindowOpen } from "../../session/action-window";
import { getDraftKey, getResponseDraft, setResponseDraft } from "../../session/response-draft";
import { useClueView, useSession } from "../../session/session-context";

// it's usually gone before this. any longer, and they'll wonder whether it worked
const SHOW_SENDING_DELAY_MS = 400;

// a connection can be dead without anyone telling us
const RESEND_INTERVAL_MS = 2000;

interface PlayerResponseProps {
    player: Player;
    responseType: PlayerResponseType;
}

export default function PlayerResponse({ player, responseType }: PlayerResponseProps) {
    const context = useSession();
    const { triviaClue } = useClueView();
    const draftKey = getDraftKey(triviaClue, responseType);
    const [response, setResponse] = useState("");
    // this screen goes away once the server knows about it
    const [isLockedIn, setIsLockedIn] = useState(() => !!getResponseDraft(draftKey)?.isLockedIn);
    const [isSending, setIsSending] = useState(false);
    const windowOpen = useIsActionWindowOpen(SessionTimeoutType.ResponseWindow);
    const isPaused = !!context.pauseReason;
    const inputRef = useRef<HTMLInputElement>(null);

    // if we re-connect, this will restore whatever our response was. ours is newer, but there won't be one after a refresh
    // biome-ignore lint/correctness/useExhaustiveDependencies: the server's copy is always a little behind, so it can't replace what they're typing
    useEffect(() => {
        const draft = getResponseDraft(draftKey);
        if (draft) {
            setResponse(draft.response);
            return;
        }

        switch (context.sessionState) {
            case SessionState.ClueResponse:
                {
                    setResponse(player.responses[PlayerResponseType.Clue]);
                }
                break;
            case SessionState.WagerResponse:
                {
                    const wager = player.responses[PlayerResponseType.Wager];
                    setResponse(wager ? `${wager}` : "");
                }
                break;
        }
    }, [context.sessionState]);

    // pausing puts the keyboard away
    useEffect(() => {
        if (!windowOpen || isPaused) {
            return;
        }

        return focusFieldAfterTaps(inputRef);
    }, [windowOpen, isPaused]);

    // the server might've missed some of it. if it didn't, then hearing it again doesn't change anything
    const resend = useEffectEvent(() => {
        const draft = getResponseDraft(draftKey);

        if (draft) {
            socket.emit(PlayerSocket.UpdateResponse, draft.response);
        }

        if (draft?.isLockedIn) {
            socket.emit(PlayerSocket.SubmitResponse);
        }
    });

    // we're someone else to the server every time that we reconnect
    // biome-ignore lint/correctness/useExhaustiveDependencies: see above
    useEffect(() => {
        if (windowOpen && !isPaused) {
            resend();
        }
    }, [windowOpen, isPaused, context.ownPlayerID]);

    // nobody should have to wonder whether their answer counts
    useEffect(() => {
        if (!isLockedIn) {
            return;
        }

        const timeout = setTimeout(() => setIsSending(true), socket.connected ? SHOW_SENDING_DELAY_MS : 0);
        const interval = setInterval(() => checkConnection().then(isConnected => isConnected && resend()), RESEND_INTERVAL_MS);

        return () => {
            clearTimeout(timeout);
            clearInterval(interval);
        };
    }, [isLockedIn]);

    const isWager = responseType === PlayerResponseType.Wager;

    const emitUpdateResponse = (response: string) => {
        if (isLockedIn || !isActionWindowOpen(SessionTimeoutType.ResponseWindow)) {
            return;
        }

        // wagers are whole numbers. there's no reason to let someone type anything else
        if (isWager) {
            response = response.replace(/\D/g, "");
        }

        setResponse(response);
        setResponseDraft({ key: draftKey, response, isLockedIn: false });
        socket.emit(PlayerSocket.UpdateResponse, response);
    };

    const lockIn = (response: string) => {
        setIsLockedIn(true);
        setResponseDraft({ key: draftKey, response, isLockedIn: true });
        socket.emit(PlayerSocket.SubmitResponse);
    };

    const emitSubmitResponse = (e: FormEvent) => {
        e.preventDefault();

        if (isLockedIn || !response.trim() || !isActionWindowOpen(SessionTimeoutType.ResponseWindow)) {
            return;
        }

        lockIn(response);
    };

    // it costs the same as a wrong answer, but nobody has to sit around and wait for it
    const emitPass = () => {
        if (isLockedIn || !isActionWindowOpen(SessionTimeoutType.ResponseWindow)) {
            return;
        }

        emitUpdateResponse("");
        lockIn("");
    };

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
                {/* they're next to each other, so that the keyboard can't cover up only one of them */}
                <Flex className={"response-row"}>
                    <Input
                        ref={inputRef}
                        aria-label={isWager ? "Your wager" : "Your answer"}
                        placeholder={isWager ? `Wager ${wagerRange}` : "Type your answer"}
                        value={response}
                        onChange={e => emitUpdateResponse(e.target.value)}
                        isInvalid={isWagerInvalid}
                        isDisabled={!windowOpen || isSending}
                        inputMode={isWager ? "numeric" : "text"}
                        maxLength={isWager ? 9 : MAX_CLUE_RESPONSE_LENGTH}
                        enterKeyHint={"send"}
                        autoCapitalize={"none"}
                        {...NO_AUTOFILL}
                        autoCorrect={"off"}
                        spellCheck={false}
                    />

                    <Button
                        type={"submit"}
                        isDisabled={!windowOpen || !response.trim()}
                        isLoading={isSending}
                        loadingText={"Sending"}
                        className={"primary-button"}
                    >
                        Lock it in
                    </Button>
                </Flex>

                {!isWager && (
                    <Flex className={"response-options"}>
                        <Text className={"muted-text"}>{detail}</Text>
                        <Button onClick={emitPass} isDisabled={!windowOpen || isSending} className={"secondary-button"} flexShrink={0}>
                            I don't know
                        </Button>
                    </Flex>
                )}

                {isWager && (
                    <Stack className={"response-options"} direction={"row"} justifyContent={"center"}>
                        {wagerOptions.map(option => (
                            <Button
                                key={option.label}
                                onClick={() => emitUpdateResponse(`${option.value}`)}
                                isDisabled={!windowOpen || isSending}
                                className={"secondary-button"}
                                flexGrow={1}
                            >
                                {option.label}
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
