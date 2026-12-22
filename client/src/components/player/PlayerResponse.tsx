import { Box, Button, Heading, Input, Stack, Text } from "@chakra-ui/react";
import { MAX_CLUE_RESPONSE_LENGTH, type Player, PlayerResponseType, PlayerSocket, SessionState, SessionTimeoutType } from "jparty-shared";
import { type FormEvent, useEffect, useRef, useState } from "react";

import PlayerClue from "./PlayerClue";
import { formatDollarValueString } from "../../misc/client-utils";
import { socket } from "../../misc/socket";
import { isActionWindowOpen, useIsActionWindowOpen } from "../../session/action-window";
import { useSession } from "../../session/session-context";

interface PlayerResponseProps {
    player: Player;
    responseType: PlayerResponseType;
}

export default function PlayerResponse({ player, responseType }: PlayerResponseProps) {
    const context = useSession();
    const [response, setResponse] = useState("");
    const windowOpen = useIsActionWindowOpen(SessionTimeoutType.ResponseWindow);
    const inputRef = useRef<HTMLInputElement>(null);

    // if we re-connect, this will restore whatever our response was
    // biome-ignore lint/correctness/useExhaustiveDependencies: the server's copy is always a little behind, so it can't replace what they're typing
    useEffect(() => {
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

    useEffect(() => {
        if (windowOpen) {
            inputRef.current?.focus();
        }
    }, [windowOpen]);

    const isWager = responseType === PlayerResponseType.Wager;

    const emitUpdateResponse = (response: string) => {
        if (!isActionWindowOpen(SessionTimeoutType.ResponseWindow)) {
            return;
        }

        // wagers are whole numbers. there's no reason to let someone type anything else
        if (isWager) {
            response = response.replace(/\D/g, "");
        }

        setResponse(response);
        socket.emit(PlayerSocket.UpdateResponse, response);
    };

    const emitSubmitResponse = (e: FormEvent) => {
        e.preventDefault();

        if (!response.trim() || !isActionWindowOpen(SessionTimeoutType.ResponseWindow)) {
            return;
        }

        socket.emit(PlayerSocket.SubmitResponse);
    };

    // it costs the same as a wrong answer, but nobody has to sit around and wait for it
    const emitPass = () => {
        if (!isActionWindowOpen(SessionTimeoutType.ResponseWindow)) {
            return;
        }

        emitUpdateResponse("");
        socket.emit(PlayerSocket.SubmitResponse);
    };

    const wager = parseInt(response, 10);
    const isWagerInvalid = isWager && !Number.isNaN(wager) && (wager < player.minWager || wager > player.maxWager);

    const actualWager = Math.min(Math.max(wager, player.minWager), player.maxWager);

    const wagerOptions = [
        { label: "Min", value: player.minWager },
        { label: "Half", value: Math.max(Math.round(player.maxWager / 2), player.minWager) },
        { label: "All in!", value: player.maxWager }
    ];

    return (
        <Box>
            {/* the keyboard takes up half of the screen, so everything has to fit in what's left */}
            <PlayerClue />

            <Box marginTop={"1.25em"}>
                <Heading fontSize={"1.25em"} className={"title-text"}>
                    {isWager ? "Make your wager" : "What's your answer?"}
                </Heading>
                {isWager && (
                    <Text className={"muted-text"}>
                        Anything from {formatDollarValueString(player.minWager)} to {formatDollarValueString(player.maxWager)}
                    </Text>
                )}

                {player.playingAlong && <Text className={"muted-text"}>Just for pride. Your score won't change</Text>}

                <form onSubmit={emitSubmitResponse}>
                    <Input
                        ref={inputRef}
                        aria-label={isWager ? "Your wager" : "Your response"}
                        size={"lg"}
                        marginTop={"0.5em"}
                        value={response}
                        onChange={e => emitUpdateResponse(e.target.value)}
                        isInvalid={isWagerInvalid}
                        isDisabled={!windowOpen}
                        inputMode={isWager ? "numeric" : "text"}
                        maxLength={isWager ? 9 : MAX_CLUE_RESPONSE_LENGTH}
                        enterKeyHint={"send"}
                        autoCapitalize={"none"}
                        autoComplete={"off"}
                        autoCorrect={"off"}
                        spellCheck={false}
                    />

                    {isWager && (
                        <Stack direction={"row"} justifyContent={"center"} marginTop={"0.75em"}>
                            {wagerOptions.map(option => (
                                <Button
                                    key={option.label}
                                    onClick={() => emitUpdateResponse(`${option.value}`)}
                                    isDisabled={!windowOpen}
                                    className={"secondary-button"}
                                    flexGrow={1}
                                >
                                    {option.label}
                                </Button>
                            ))}
                        </Stack>
                    )}

                    {isWagerInvalid && (
                        <Text role={"alert"} marginTop={"0.5em"} className={"error-text"}>
                            This will count as {formatDollarValueString(actualWager)}
                        </Text>
                    )}

                    {/* always takes up space, so that the button doesn't move while they're typing */}
                    {isWager && (
                        <Text role={"status"} marginTop={"0.5em"} minHeight={"1.5em"}>
                            {!Number.isNaN(wager) && (
                                <>
                                    Right: <b>{formatDollarValueString(player.score + actualWager)}</b>. Wrong:{" "}
                                    <b>{formatDollarValueString(player.score - actualWager)}</b>
                                </>
                            )}
                        </Text>
                    )}

                    <Button
                        type={"submit"}
                        isDisabled={!windowOpen || !response.trim()}
                        className={"primary-button"}
                        size={"lg"}
                        width={"100%"}
                        marginTop={"0.75em"}
                    >
                        Lock it in
                    </Button>

                    {!isWager && (
                        <Button onClick={emitPass} isDisabled={!windowOpen} variant={"link"} className={"link-button"} marginTop={"0.25em"}>
                            I don't know
                        </Button>
                    )}

                    {!isWager && (
                        <Text className={"muted-text response-hint"} fontSize={"0.9em"}>
                            Skip the "what is." Spelling can be close. We'll take what you've typed at zero
                        </Text>
                    )}
                </form>
            </Box>
        </Box>
    );
}
