
import { Box, Heading } from "@chakra-ui/react";
import { SessionState, TriviaCategory, TriviaClue, TriviaClueBonus } from "jparty-shared";

import { DebugCommand, handleDebugCommand } from "../../misc/debug-command";
import { formatDollarValueString } from "../../misc/client-utils";

interface CategoryBoxProps {
    triviaCategory: TriviaCategory,
    triviaClue: TriviaClue,
}

export default function CategoryBox({ triviaCategory, triviaClue }: CategoryBoxProps) {
    const isWagerBonus = (triviaClue.bonus === TriviaClueBonus.Wager) || (triviaClue.bonus === TriviaClueBonus.AllWager);

    return (
        <Box id={"category-box"} className={"box screen"} padding={"1em"} width={"fit-content"} minWidth={"25vw"} marginLeft={"auto"} marginRight={"auto"}
            onClick={() => handleDebugCommand(DebugCommand.UpdateSessionState, SessionState.PromptClueSelection)}>
            <Heading size={"lg"} className={"board-text"}>
                {triviaCategory.name}{!isWagerBonus && <> for <span className={"dollar-value"}>{formatDollarValueString(triviaClue.value)}</span></>}
            </Heading>

            <Heading fontSize={"1.2em"} fontWeight={"normal"} marginTop={"0.25em"}>
                <i>From the year {triviaClue.year}</i>
            </Heading>
        </Box>
    )
}