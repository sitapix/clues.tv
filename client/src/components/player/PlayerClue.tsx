import { Box, Text } from "@chakra-ui/react";

import { formatDollarValueString } from "../../misc/client-utils";
import { useClueView } from "../../session/session-context";

// the same clue that's on the big screen, so that nobody has to look back and forth
export default function PlayerClue() {
    const { triviaCategory, triviaClue, isPlaying } = useClueView();

    if (!isPlaying || !triviaCategory || !triviaClue) {
        return null;
    }

    return (
        <Box className={"player-clue"}>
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
        </Box>
    );
}
