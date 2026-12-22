
import { Box, Center, Flex, Text } from "@chakra-ui/react";
import { HostServerSocket, PlayerState, SessionState, TriviaRound } from "jparty-shared";
import { useContext, useEffect, useState } from "react";

import FitText from "../common/FitText";
import FormattedDollarValue from "../common/FormattedDollarValue";
import { LayoutContext } from "../common/Layout";
import { formatPlayerName } from "../../misc/client-utils";
import { DebugCommand, handleDebugCommand } from "../../misc/debug-command";
import { addMockSocketEventHandler, removeMockSocketEventHandler } from "../../misc/mock-socket";
import { socket } from "../../misc/socket";

import "../../style/components/HostBoard.css";

// leaves enough room below the board to say whose turn it is
const BOARD_FOOTER_HEIGHT = "3.5em";

interface HostBoardProps {
    triviaRound: TriviaRound
}

export default function HostBoard({ triviaRound }: HostBoardProps) {
    const context = useContext(LayoutContext);
    const [readingCategoryIndex, setReadingCategoryIndex] = useState(-1);

    useEffect(() => {
        socket.on(HostServerSocket.UpdateReadingCategoryIndex, handleUpdateReadingCategoryIndex);

        addMockSocketEventHandler(HostServerSocket.UpdateReadingCategoryIndex, handleUpdateReadingCategoryIndex);

        return () => {
            socket.off(HostServerSocket.UpdateReadingCategoryIndex, handleUpdateReadingCategoryIndex);

            removeMockSocketEventHandler(HostServerSocket.UpdateReadingCategoryIndex, handleUpdateReadingCategoryIndex);
        }
    }, []);

    const handleUpdateReadingCategoryIndex = (readingCategoryIndex: number) => {
        setReadingCategoryIndex(readingCategoryIndex);
    }

    const readingCategoryNames = context.sessionState === SessionState.ReadingCategoryNames;
    const clueSelector = Object.values(context.sessionPlayers).find(player => player.state === PlayerState.PromptClueSelection);

    const numCategories = triviaRound.settings.numCategories;
    const numClues = triviaRound.settings.numClues;

    // adjust for the additional panel at the top of each column that displays the category name
    const numPanels = numClues + 1;
    const boardPanelHeight = `calc((100vh - ${BOARD_FOOTER_HEIGHT}) / ${numPanels})`;
    const boardPanelWidth = `${100 / numCategories}vw`;

    const BoardPanel = (content: string | number, categoryIndex: number, panelIndex: number) => {
        return (
            <Box
                key={`category-${categoryIndex}-${panelIndex}`} className={"board-panel-wrapper"}
                height={boardPanelHeight} width={boardPanelWidth}>

                <Box onClick={() => handleDebugCommand(DebugCommand.SelectClue, categoryIndex, panelIndex - 1)} className={"board-panel screen"}>
                    {(typeof content === "number") ? (
                        <FitText text={`${content}`} maxFontSizeEm={5} minFontSizeEm={1} className={"board-text dollar-value"}>
                            <FormattedDollarValue value={content} signOffsetY={"-14%"} />
                        </FitText>
                    ) : (
                        <FitText text={content} maxFontSizeEm={2.25} minFontSizeEm={0.75} className={"board-text"} />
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

                    // give every other category column a different class so they can be animated differently
                    const isEvenCategoryIndex = (categoryIndex % 2) === 0;
                    const isVisible = readingCategoryNames ? (readingCategoryIndex >= categoryIndex) : true;

                    return (
                        <Box key={`category-${categoryIndex}`} visibility={isVisible ? "visible" : "hidden"}
                            className={`board-column ${isEvenCategoryIndex ? "even" : "odd"}${isVisible ? " visible" : ""}`}>

                            {[...Array(numPanels)].map((_, panelIndex) => {
                                // the first panel is the top of this category's column, which displays the category name
                                if (panelIndex === 0) {
                                    return BoardPanel(triviaCategory.completed ? "" : triviaCategory.name, categoryIndex, panelIndex);
                                }

                                const triviaClue = triviaCategory.clues[panelIndex - 1];

                                return BoardPanel(triviaClue.completed ? "" : triviaClue.value, categoryIndex, panelIndex);
                            })}
                        </Box>
                    );
                })}
            </Flex>

            <Center height={BOARD_FOOTER_HEIGHT} color={"white"} fontSize={"1em"} role={"status"}>
                {!readingCategoryNames && clueSelector && (
                    <Text className={"title-text"} fontSize={"1.75em"} textShadow={"2px 2px black"}>{formatPlayerName(clueSelector.name)}, pick a clue on your phone!</Text>
                )}
            </Center>
        </>
    );
}