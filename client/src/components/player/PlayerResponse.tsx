
import { Box, Button, Heading, Input, Stack, Text } from "@chakra-ui/react";
import { Player, PlayerResponseType, PlayerSocket, ServerSocket, SessionState, SessionTimeoutType } from "jparty-shared";
import { FormEvent, useContext, useEffect, useRef, useState } from "react";

import PlayerClue from "./PlayerClue";
import { LayoutContext } from "../common/Layout";
import { formatDollarValueString } from "../../misc/client-utils";
import { Hint, markLearned, useHint } from "../../misc/hints";
import { estimateClientTimeMs, socket } from "../../misc/socket";

let responseWindowOpenClientTimeMs = 0;

socket.on(ServerSocket.StartTimeout, (timeoutType: SessionTimeoutType, openTimeMs: number, _closeTimeMs: number, windowID: number) => {
    if (timeoutType === SessionTimeoutType.ResponseWindow) {
        responseWindowOpenClientTimeMs = estimateClientTimeMs(openTimeMs);

        const responseWindowArrivalSlackMs = Math.round(responseWindowOpenClientTimeMs - Date.now());
        socket.emit(PlayerSocket.ResponseWindowArrived, timeoutType, windowID, responseWindowArrivalSlackMs);
    }
});

interface PlayerResponseProps {
    player: Player,
    responseType: PlayerResponseType
}

export default function PlayerResponse({ player, responseType }: PlayerResponseProps) {
    const context = useContext(LayoutContext);
    const [response, setResponse] = useState("");
    const [windowOpen, setWindowOpen] = useState(Date.now() >= responseWindowOpenClientTimeMs);
    const inputRef = useRef<HTMLInputElement>(null);

    // if we re-connect, this will restore whatever our response was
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
                    setResponse(wager ? wager + "" : "");
                }
                break;
        }
    }, [context.sessionState]);

    useEffect(() => {
        if (windowOpen) {
            inputRef.current?.focus();
            return;
        }

        const interval = setInterval(() => {
            if (Date.now() >= responseWindowOpenClientTimeMs) {
                setWindowOpen(true);
            }
        }, 50);

        return () => clearInterval(interval);
    }, [windowOpen]);

    const isWager = responseType === PlayerResponseType.Wager;
    const showWagerHint = useHint(Hint.Wager) && isWager;

    const emitUpdateResponse = (response: string) => {
        if (Date.now() < responseWindowOpenClientTimeMs) {
            return;
        }

        // wagers are whole numbers. there's no reason to let someone type anything else
        if (isWager) {
            response = response.replace(/\D/g, "");
        }

        setResponse(response);
        socket.emit(PlayerSocket.UpdateResponse, response);
    }

    const emitSubmitResponse = (e: FormEvent) => {
        e.preventDefault();

        if (!response.trim() || (Date.now() < responseWindowOpenClientTimeMs)) {
            return;
        }

        socket.emit(PlayerSocket.SubmitResponse);

        if (isWager) {
            markLearned(Hint.Wager);
        }
    }

    const wager = parseInt(response);
    const isWagerInvalid = isWager && !isNaN(wager) && ((wager < player.minWager) || (wager > player.maxWager));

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
                <Heading fontSize={"1.25em"} className={"title-text"}>{isWager ? "Make your wager" : "What's your answer?"}</Heading>
                {isWager && <Text className={"muted-text"}>Anything from {formatDollarValueString(player.minWager)} to {formatDollarValueString(player.maxWager)}</Text>}

                {showWagerHint && <Text className={"muted-text"}>Right, you win it. Wrong, you lose it</Text>}

                <form onSubmit={emitSubmitResponse}>
                    <Input ref={inputRef} aria-label={isWager ? "Your wager" : "Your response"} size={"lg"} marginTop={"0.5em"}
                        value={response} onChange={(e) => emitUpdateResponse(e.target.value)} isInvalid={isWagerInvalid} isDisabled={!windowOpen}
                        inputMode={isWager ? "numeric" : "text"} maxLength={isWager ? 9 : 200} enterKeyHint={"send"}
                        autoCapitalize={"none"} autoComplete={"off"} autoCorrect={"off"} spellCheck={false} />

                    {isWager && (
                        <Stack direction={"row"} justifyContent={"center"} marginTop={"0.75em"}>
                            {wagerOptions.map(option => (
                                <Button key={option.label} onClick={() => emitUpdateResponse(`${option.value}`)} isDisabled={!windowOpen} className={"secondary-button"} flexGrow={1}>
                                    {option.label}
                                </Button>
                            ))}
                        </Stack>
                    )}

                    {isWagerInvalid && (
                        <Text role={"alert"} marginTop={"0.5em"} className={"error-text"}>
                            This will count as {formatDollarValueString(Math.min(Math.max(wager, player.minWager), player.maxWager))}
                        </Text>
                    )}

                    <Button type={"submit"} isDisabled={!windowOpen || !response.trim()} className={"primary-button"} size={"lg"} width={"100%"} marginTop={"0.75em"}>Submit</Button>

                    {!isWager && <Text className={"muted-text response-hint"} marginTop={"0.5em"} fontSize={"0.9em"}>No need for "what is" or perfect spelling</Text>}
                </form>
            </Box>
        </Box>
    );
}
