import { Box, Flex, Text } from "@chakra-ui/react";
import { PlayerResponseType, SessionState, TriviaClueDecision } from "jparty-shared";

import { formatDollarValueString, formatPlayerName } from "../../misc/client-utils";
import { useClueView, useSession } from "../../session/session-context";

// the same clue that's on the big screen, so that nobody has to look back and forth
export default function PlayerClue() {
    const { sessionState, spotlightResponderID, ownPlayerID, hasBigScreen, showCorrectAnswer } = useSession();
    const { triviaCategory, triviaClue, isPlaying, isLastClue, spotlightResponder, spotlightDecision, canStillBuzz } = useClueView();

    if ((!isPlaying && !isLastClue) || !triviaCategory || !triviaClue) {
        return null;
    }

    // these are normally on the big screen, but not every game has one of those
    const isRevealing = sessionState === SessionState.ReadingClueDecision;
    const showAnswer =
        !hasBigScreen &&
        showCorrectAnswer &&
        !!triviaClue.answer &&
        (isLastClue || isRevealing || sessionState === SessionState.WaitingForClueDecision) &&
        (isLastClue || triviaClue.isAllPlayClue() || !spotlightResponder || (isRevealing && !!spotlightDecision));

    // everyone answers an all play clue at once, so those are revealed somewhere else
    const isSomeoneAnswering =
        !hasBigScreen &&
        !isLastClue &&
        spotlightResponder &&
        spotlightResponderID !== ownPlayerID &&
        !triviaClue.isAllPlayClue() &&
        sessionState >= SessionState.ClueResponse;

    // it's about to be listed with everyone else's answers (see PlayerDecisions), unless we're still looking at our buzzer
    const isListed = isRevealing && !!spotlightDecision && spotlightDecision.decision !== TriviaClueDecision.NeedsMoreDetail && !canStillBuzz(ownPlayerID);
    const otherResponse = isSomeoneAnswering && !isListed && spotlightResponder.responses[PlayerResponseType.Clue];

    return (
        <Box className={`player-clue ${showAnswer || isLastClue ? "revealed" : ""} ${isLastClue ? "last" : ""}`}>
            <Flex className={"player-clue-category category-text"}>
                <span>
                    {isLastClue && "Last clue: "}
                    {triviaCategory.name}
                </span>
                {!triviaClue.isWagerClue() && <span className={"gold-text"}>{formatDollarValueString(triviaClue.value)}</span>}
            </Flex>

            {/* we won't know what it says until it's being read */}
            {triviaClue.question && <Text className={"player-clue-question show-text"}>{triviaClue.question}</Text>}

            {otherResponse && (
                <Text className={"player-clue-response"}>
                    {formatPlayerName(spotlightResponder.name)}: "{otherResponse}"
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
