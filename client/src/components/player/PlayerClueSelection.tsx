import { Box, Flex, Heading, Text } from "@chakra-ui/react";
import { PlayerSocket, type TriviaCategory, type TriviaClue } from "jparty-shared";

import PlayerDecisions from "./PlayerDecisions";
import { formatDollarValueString } from "../../misc/client-utils";
import { Hint, markLearned, useHint } from "../../misc/hints";
import { socket } from "../../misc/socket";
import { useSession } from "../../session/session-context";

import "../../style/components/PlayerClueSelection.css";

// the entire board fits on a phone, so any clue is only one tap away
export default function PlayerClueSelection() {
    const context = useSession();

    const showHint = useHint(Hint.PickClue);

    const emitSelectClue = (categoryIndex: number, clueIndex: number) => {
        socket.emit(PlayerSocket.SelectClue, categoryIndex, clueIndex);
        markLearned(Hint.PickClue);
    };

    return (
        <Box>
            <Heading fontSize={"1.6em"} className={"title-text"}>
                Your pick!
            </Heading>
            {showHint && <Text className={"muted-text"}>Tap an amount. Bigger is harder</Text>}

            {context.triviaRound?.categories.map(
                (triviaCategory: TriviaCategory, categoryIndex: number) =>
                    !triviaCategory.completed && (
                        <Box
                            // biome-ignore lint/suspicious/noArrayIndexKey: a category is a place on the board
                            key={categoryIndex}
                            className={"clue-selection-category"}
                            role={"group"}
                            aria-label={triviaCategory.name}
                        >
                            <Text className={"clue-selection-category-name"}>{triviaCategory.name}</Text>

                            <Flex gap={"0.35em"}>
                                {triviaCategory.clues.map((clue: TriviaClue, clueIndex: number) => (
                                    <button
                                        type={"button"}
                                        // biome-ignore lint/suspicious/noArrayIndexKey: a clue is a place on the board
                                        key={clueIndex}
                                        className={"clue-value-button score-text"}
                                        disabled={clue.completed}
                                        onClick={() => emitSelectClue(categoryIndex, clueIndex)}
                                        aria-label={clue.completed ? "Already played" : formatDollarValueString(clue.value)}
                                    >
                                        {!clue.completed && <span className={"gold-text"}>{formatDollarValueString(clue.value)}</span>}
                                    </button>
                                ))}
                            </Flex>
                        </Box>
                    )
            )}

            <PlayerDecisions collapsed />
        </Box>
    );
}
