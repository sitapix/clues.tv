import { Box, Text } from "@chakra-ui/react";
import { SessionState, SocketID, TriviaClueBonus } from "jparty-shared";
import { useContext } from "react";

import { LayoutContext } from "../common/Layout";
import { formatDollarValueString } from "../../misc/client-utils";

export function useCurrentClue() {
    const context = useContext(LayoutContext);

    const triviaCategory = context.triviaRound?.categories[context.categoryIndex];
    return { triviaCategory, triviaClue: triviaCategory?.clues[context.clueIndex] };
}

// how this player's response to the current clue was ruled, if they've had a turn
export function useClueDecision(playerID: SocketID | undefined) {
    const context = useContext(LayoutContext);
    const { triviaClue } = useCurrentClue();

    const info = playerID ? context.sessionPlayers[playerID]?.clueDecisionInfo : undefined;
    return (info && triviaClue && (info.clue.id === triviaClue.id)) ? info : undefined;
}

// the same clue that's on the big screen, so that nobody has to look back and forth
export default function PlayerClue() {
    const context = useContext(LayoutContext);
    const { triviaCategory, triviaClue } = useCurrentClue();

    const isCluePlaying = (context.sessionState >= SessionState.ReadingClueSelection) && (context.sessionState <= SessionState.ReadingClueDecision);
    if (!isCluePlaying || !triviaCategory || !triviaClue) {
        return null;
    }

    const isWager = (triviaClue.bonus === TriviaClueBonus.Wager) || (triviaClue.bonus === TriviaClueBonus.AllWager);

    return (
        <Box className={"player-clue"}>
            <Text className={"category-text"}>
                {triviaCategory.name}{!isWager && <> <span className={"gold-text"}>{formatDollarValueString(triviaClue.value)}</span></>}
            </Text>

            {/* we won't know what it says until it's being read */}
            {triviaClue.question && <Text className={"player-clue-question"}>{triviaClue.question}</Text>}
        </Box>
    );
}
