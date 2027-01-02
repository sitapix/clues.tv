import { Box, Button, Flex, Input, Text } from "@chakra-ui/react";
import { MAX_CLUE_RESPONSE_LENGTH, type Player, PlayerResponseType, TriviaClueBonus } from "clues-shared";
import { type FormEvent, useEffect, useRef } from "react";

import PlayerClue from "./PlayerClue";
import { announce } from "./PlayerAnnouncer";
import { joinSentences } from "./PlayerStatus";
import { NO_AUTOFILL } from "../../misc/no-autofill";
import { focusFieldAfterTaps, useIsKeyboardMissing } from "../../misc/still-page";
import { useClueView } from "../../session/session-context";
import { useResponse } from "../../session/use-response";

interface PlayerResponseProps {
    windowID: string;
    player: Player;
}

// this screen goes away once the server knows about it
export default function PlayerResponse({ windowID, player }: PlayerResponseProps) {
    const { triviaClue } = useClueView();
    const { response, edit, lockIn, isLockedIn, isSending, isWindowOpen, isPaused } = useResponse(windowID, player.responses[PlayerResponseType.Clue]);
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

    const canLockIn = !!response.trim();

    const emitSubmitResponse = (e: FormEvent) => {
        e.preventDefault();

        if (canLockIn) {
            lockIn(response);
        }
    };

    // it costs the same as a wrong answer, but nobody has to sit around and wait for it
    const emitPass = () => lockIn("");

    const detail = player.playingAlong
        ? "Just for pride. Your score won't change"
        : triviaClue?.bonus === TriviaClueBonus.AllPlay
          ? "Wrong guesses are free"
          : undefined;

    // everyone else can tell from the keyboard and the text box
    const message = joinSentences(["Your answer?", ...(detail ? [detail] : [])]);
    useEffect(() => announce(message), [message]);

    return (
        // the keyboard takes up half of the screen, so everything has to fit in what's left
        <Flex className={"response-screen"}>
            <PlayerClue isLarge />

            <form onSubmit={emitSubmitResponse}>
                {/* they're next to each other, so that the keyboard can't cover up only one of them */}
                <Flex className={"response-row"}>
                    <Input
                        ref={inputRef}
                        aria-label={"Your answer"}
                        placeholder={isKeyboardMissing ? "Tap to type" : "Your answer"}
                        value={response}
                        onChange={e => edit(e.target.value)}
                        // a tap on a disabled field does nothing at all, and it might be the only thing that opens the keyboard
                        isDisabled={isPaused || isSending}
                        maxLength={MAX_CLUE_RESPONSE_LENGTH}
                        enterKeyHint={"send"}
                        autoCapitalize={"none"}
                        {...NO_AUTOFILL}
                        autoCorrect={"off"}
                        spellCheck={false}
                    />

                    {/* neither of these can be undone. they're in the same place, so that a finger that slips can't hit the wrong one. both of them
                    are always here, so that it's never any narrower than what it says next */}
                    <Box className={"response-button"}>
                        <Button
                            type={"submit"}
                            isDisabled={!isWindowOpen || !canLockIn}
                            isLoading={isSending}
                            loadingText={"Sending"}
                            className={"primary-button"}
                            visibility={canLockIn ? "visible" : "hidden"}
                        >
                            Lock it in
                        </Button>
                        <Button
                            onClick={emitPass}
                            isDisabled={!isWindowOpen}
                            isLoading={isSending}
                            loadingText={"Sending"}
                            className={"secondary-button"}
                            visibility={canLockIn ? "hidden" : "visible"}
                        >
                            I don't know
                        </Button>
                    </Box>
                </Flex>

                {detail && <Text className={"muted-text response-detail"}>{detail}</Text>}
            </form>
        </Flex>
    );
}
