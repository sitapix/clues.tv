import { Box, Flex, Text } from "@chakra-ui/react";
import { PlayerSocket, type TriviaCategory, type TriviaClue } from "jparty-shared";

import PlayerDecisions from "./PlayerDecisions";
import PlayerStatus from "./PlayerStatus";
import { formatDollarValueString } from "../../misc/client-utils";
import { socket } from "../../misc/socket";
import { useSession } from "../../session/session-context";

import "../../style/components/PlayerClueSelection.css";

// the entire board fits on a phone, so any clue is only one tap away
export default function PlayerClueSelection() {
    const context = useSession();

    const emitSelectClue = (categoryIndex: number, clueIndex: number) => {
        socket.emit(PlayerSocket.SelectClue, categoryIndex, clueIndex);
    };

    return (
        <Flex className={"clue-selection"}>
            <PlayerStatus status={{ title: "Your pick!" }}>
                <PlayerDecisions collapsed />
            </PlayerStatus>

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

                            <Flex className={"clue-selection-values"}>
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
        </Flex>
    );
}
