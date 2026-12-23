import { Box, Text } from "@chakra-ui/react";
import { PlayerResponseType, SessionState } from "jparty-shared";

import { formatDollarValueString, formatPlayerName } from "../../misc/client-utils";
import { useClueView, useSession } from "../../session/session-context";

// the same clue that's on the big screen, so that nobody has to look back and forth
export default function PlayerClue() {
    const { sessionState, spotlightResponderID, ownPlayerID, isSolo, showCorrectAnswer } = useSession();
    const { triviaCategory, triviaClue, isPlaying, spotlightResponder, spotlightDecision } = useClueView();

    if (!isPlaying || !triviaCategory || !triviaClue) {
        return null;
    }

    // these are normally on the big screen, but nobody has one of those in a solo game
    const isRevealing = sessionState === SessionState.ReadingClueDecision;
    const showAnswer =
        isSolo &&
        showCorrectAnswer &&
        !!triviaClue.answer &&
        (isRevealing || sessionState === SessionState.WaitingForClueDecision) &&
        (triviaClue.isAllPlayClue() || !spotlightResponder || (isRevealing && !!spotlightDecision));

    // everyone answers an all play clue at once, so those are revealed somewhere else
    const isBotAnswering =
        isSolo && spotlightResponder && spotlightResponderID !== ownPlayerID && !triviaClue.isAllPlayClue() && sessionState >= SessionState.ClueResponse;
    const botResponse = isBotAnswering && spotlightResponder.responses[PlayerResponseType.Clue];

    return (
        <Box className={`player-clue ${showAnswer ? "revealed" : ""}`}>
            <Text className={"category-text"}>
                {triviaCategory.name}
                {!triviaClue.isWagerClue() && (
                    <>
                        {" "}
                        <span className={"gold-text"}>{formatDollarValueString(triviaClue.value)}</span>
                    </>
                )}
            </Text>

            {/* we won't know what it says until it's being read */}
            {triviaClue.question && <Text className={"player-clue-question show-text"}>{triviaClue.question}</Text>}

            {botResponse && (
                <Text className={"player-clue-response"}>
                    {formatPlayerName(spotlightResponder.name)}: "{botResponse}"
                </Text>
            )}

            {showAnswer && (
                <Box className={"player-clue-answer"} role={"status"}>
                    <Text className={"player-clue-answer-label"}>Correct answer</Text>
                    <Text className={"player-clue-answer-text show-text"}>{triviaClue.answer}</Text>
                </Box>
            )}
        </Box>
    );
}
