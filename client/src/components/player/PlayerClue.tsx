import { Box, Flex, Text } from "@chakra-ui/react";
import { SessionState } from "clues-shared";

import FitText from "../common/FitText";
import { formatDollarValueString } from "../../misc/client-utils";
import { useClueView, useSession } from "../../session/session-context";

// a clue only gets smaller if there's more to read, so it's the same size no matter which screen it's on
function getClueSizeEm(question: string) {
    return question.length <= 60 ? 2 : question.length <= 130 ? 1.75 : 1.4;
}

// about as much as fits on one line. a longer answer takes the space away from the clue
const MAX_LARGE_ANSWER_LENGTH = 24;

interface PlayerCategoryCardProps {
    label: string;
    name: string;
}

// goes exactly where the clue will be, for as long as the category is all there is to know
export function PlayerCategoryCard({ label, name }: PlayerCategoryCardProps) {
    return (
        <Box className={"player-clue large"}>
            <Text className={"player-clue-label"}>{label}</Text>
            <Box className={"player-clue-space"}>
                <Box position={"absolute"} inset={0}>
                    <FitText text={name} maxFontSizeEm={2.5} minFontSizeEm={1} className={"category-text"} />
                </Box>
            </Box>
        </Box>
    );
}

interface PlayerClueProps {
    // takes up all of the space that it's given, with text that's as large as it can be
    isLarge?: boolean;
}

// the same clue that's on the big screen, so that nobody has to look back and forth
export default function PlayerClue({ isLarge = false }: PlayerClueProps) {
    const { sessionState, hasBigScreen, showCorrectAnswer } = useSession();
    const { triviaCategory, triviaClue, isPlaying, isLastClue, spotlightResponder, spotlightDecision } = useClueView();

    if ((!isPlaying && !isLastClue) || !triviaCategory || !triviaClue) {
        return null;
    }

    // the category is all that anyone has to go on for a wager
    if (isLarge && triviaClue.isWagerClue() && !triviaClue.question && !isLastClue) {
        return <PlayerCategoryCard label={"The category is"} name={triviaCategory.name} />;
    }

    // the big screen gets to reveal the answer first, but not every game has one of those
    const isRevealing = sessionState === SessionState.ReadingClueDecision;
    const isRevealedHere =
        !hasBigScreen &&
        showCorrectAnswer &&
        (isRevealing || sessionState === SessionState.WaitingForClueDecision) &&
        (triviaClue.isAllPlayClue() || !spotlightResponder || (isRevealing && !!spotlightDecision));

    const showAnswer = !!triviaClue.answer && (isLastClue || isRevealedHere);

    return (
        <Box className={`player-clue ${showAnswer || isLastClue ? "revealed" : ""} ${isLastClue ? "last" : ""} ${isLarge ? "large" : ""}`}>
            <Flex className={"player-clue-category category-text"}>
                <span>
                    {isLastClue && "Last clue: "}
                    {triviaCategory.name}
                </span>
                {!triviaClue.isWagerClue() && <span className={"gold-text"}>{formatDollarValueString(triviaClue.value)}</span>}
            </Flex>

            {/* we won't know what it says until it's being read */}
            {isLarge ? (
                <Box className={"player-clue-space"}>
                    <Box position={"absolute"} inset={0}>
                        <FitText
                            text={triviaClue.question ?? ""}
                            maxFontSizeEm={getClueSizeEm(triviaClue.question ?? "")}
                            minFontSizeEm={0.8}
                            className={"player-clue-question show-text"}
                        />
                    </Box>
                </Box>
            ) : (
                triviaClue.question && <Text className={"player-clue-question show-text"}>{triviaClue.question}</Text>
            )}

            {showAnswer && (
                <Box className={"player-clue-answer"} role={"status"}>
                    <Text className={"player-clue-answer-label"}>Correct answer</Text>
                    <Text className={`player-clue-answer-text show-text ${triviaClue.answer.length > MAX_LARGE_ANSWER_LENGTH ? "long" : ""}`}>
                        {triviaClue.answer}
                    </Text>
                </Box>
            )}
        </Box>
    );
}
