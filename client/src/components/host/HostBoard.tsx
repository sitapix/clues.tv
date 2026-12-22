
import { Box, Center, Flex, Text } from "@chakra-ui/react";
import { getSortedSessionPlayerIDs, PlayerState, SessionState, TriviaRound } from "jparty-shared";
import { useContext, useState } from "react";

import FitText from "../common/FitText";
import FormattedDollarValue from "../common/FormattedDollarValue";
import { LayoutContext } from "../common/Layout";
import { formatDollarValueString, formatPlayerName } from "../../misc/client-utils";
import { DebugCommand, handleDebugCommand } from "../../misc/debug-command";

import "../../style/components/HostBoard.css";

// leaves enough room below the board to say whose turn it is
const BOARD_FOOTER_HEIGHT = "4.75em";

const NUM_FILL_BURSTS = 7;
const FILL_BURST_INTERVAL_MS = 220;

// used to find the panel that a card should grow out of
export function getBoardPanelID(categoryIndex: number, clueIndex: number) {
    return `board-panel-${categoryIndex}-${clueIndex + 1}`;
}

interface HostBoardProps {
    triviaRound: TriviaRound,
    // dollar values appear a few at a time at the start of a round
    fill: boolean
}

export default function HostBoard({ triviaRound, fill }: HostBoardProps) {
    const context = useContext(LayoutContext);

    const [fillDelaysMs] = useState(() => {
        const numPanels = triviaRound.settings.numCategories * (triviaRound.settings.numClues + 1);
        return [...Array(numPanels)].map(() => Math.floor(Math.random() * NUM_FILL_BURSTS) * FILL_BURST_INTERVAL_MS);
    });

    const readingCategoryNames = context.sessionState === SessionState.ReadingCategoryNames;
    const clueSelector = Object.values(context.sessionPlayers).find(player => player.state === PlayerState.PromptClueSelection);

    const sortedPlayerIDs = getSortedSessionPlayerIDs(context.sessionPlayers);

    const numCategories = triviaRound.settings.numCategories;
    const numClues = triviaRound.settings.numClues;

    // adjust for the additional panel at the top of each column that displays the category name
    const numPanels = numClues + 1;
    const boardPanelHeight = `calc((100vh - ${BOARD_FOOTER_HEIGHT}) / ${numPanels})`;
    const boardPanelWidth = `${100 / numCategories}vw`;

    const BoardPanel = (content: string | number, categoryIndex: number, panelIndex: number) => {
        return (
            <Box
                key={`category-${categoryIndex}-${panelIndex}`} id={getBoardPanelID(categoryIndex, panelIndex - 1)} className={"board-panel-wrapper"}
                height={boardPanelHeight} width={boardPanelWidth}>

                <Box onClick={() => handleDebugCommand(DebugCommand.SelectClue, categoryIndex, panelIndex - 1)} className={"board-panel screen"}>
                    {(typeof content === "number") ? (
                        <Box className={fill ? "board-value-fill" : undefined} height={"100%"} width={"100%"}
                            style={{ animationDelay: `${fillDelaysMs[(categoryIndex * numPanels) + panelIndex]}ms` }}>

                            <FitText text={`${content}`} maxFontSizeEm={5} minFontSizeEm={1}>
                                <FormattedDollarValue value={content} />
                            </FitText>
                        </Box>
                    ) : (
                        <FitText text={content} maxFontSizeEm={2.4} minFontSizeEm={0.75} className={"category-text"} />
                    )}
                </Box>
            </Box>
        )
    }

    return (
        <>
            <Flex>
                {[...Array(numCategories)].map((_, categoryIndex) => {
                    const triviaCategory = triviaRound.categories[categoryIndex];

                    return (
                        <Box key={`category-${categoryIndex}`} className={"board-column"}>
                            {[...Array(numPanels)].map((_, panelIndex) => {
                                // the first panel is the top of this category's column, which displays the category name
                                if (panelIndex === 0) {
                                    // (which stays blank until every category has been introduced)
                                    return BoardPanel((triviaCategory.completed || readingCategoryNames) ? "" : triviaCategory.name, categoryIndex, panelIndex);
                                }

                                const triviaClue = triviaCategory.clues[panelIndex - 1];

                                return BoardPanel(triviaClue.completed ? "" : triviaClue.value, categoryIndex, panelIndex);
                            })}
                        </Box>
                    );
                })}
            </Flex>

            <Center id={"board-footer"} height={BOARD_FOOTER_HEIGHT}>
                <Text role={"status"} className={"title-text"} fontSize={"1.4em"} lineHeight={1.2}>
                    {!readingCategoryNames && clueSelector && <>{formatPlayerName(clueSelector.name)}, pick a clue on your phone!</>}
                </Text>

                {/* there's enough room for everyone, but only if a crowd gets smaller text */}
                <Flex gap={"1.5em"} fontSize={`${Math.min(1.35, 9 / Math.max(sortedPlayerIDs.length, 1))}em`} aria-label={"Scoreboard"} role={"group"}>
                    {sortedPlayerIDs.map(playerID => {
                        const player = context.sessionPlayers[playerID];
                        return (
                            <Text key={player.clientID} whiteSpace={"nowrap"} opacity={player.connected ? 1 : 0.5}>
                                {formatPlayerName(player.name)} <b className={"gold-text"}>{formatDollarValueString(player.score)}</b>
                            </Text>
                        );
                    })}
                </Flex>
            </Center>
        </>
    );
}