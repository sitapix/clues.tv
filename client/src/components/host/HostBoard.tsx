
import { Box, Center, Flex, Heading, Text } from "@chakra-ui/react";
import { HostServerSocket, PlayerState, SessionState, TriviaRound } from "jparty-shared";
import { useContext, useEffect, useState } from "react";

import FormattedDollarValue from "../common/FormattedDollarValue";
import { LayoutContext } from "../common/Layout";
import { DebugCommand, handleDebugCommand } from "../../misc/debug-command";
import { addMockSocketEventHandler, removeMockSocketEventHandler } from "../../misc/mock-socket";
import { socket } from "../../misc/socket";

import "../../style/components/HostBoard.css";

function getBoardPanelFontSize(isDollarValue: boolean, content: string) {
    if (isDollarValue) {
        return "4.5em";
    }

    if (content.length >= 35) {
        return "1em";
    }

    if (content.length >= 25) {
        return "1.25em";
    }

    if (content.length >= 20) {
        return "1.5em";
    }

    if (content.length >= 15) {
        return "1.75em";
    }

    if (content.length >= 10) {
        return "2em";
    }

    return "2.5em";
}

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

    const BoardPanel = (content: any, categoryIndex: number, panelIndex: number) => {
        return (
            <Box
                key={`category-${categoryIndex}-${panelIndex}`} className={"board-panel-wrapper"}
                height={boardPanelHeight} width={boardPanelWidth}>

                <Box onClick={() => handleDebugCommand(DebugCommand.SelectClue, categoryIndex, panelIndex - 1)} className={"board-panel box"}>
                    <Heading className={"board-text"} lineHeight={1} fontSize={getBoardPanelFontSize(panelIndex > 0, content)} fontWeight={0}>
                        {typeof content === "string" ? content.toUpperCase() : content}
                    </Heading>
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

                                return BoardPanel(triviaClue.completed ? "" : <FormattedDollarValue value={triviaClue.value} signOffsetY={"-14%"} />, categoryIndex, panelIndex);
                            })}
                        </Box>
                    );
                })}
            </Flex>

            <Center height={BOARD_FOOTER_HEIGHT} color={"white"} fontSize={"1em"} role={"status"}>
                {!readingCategoryNames && clueSelector && (
                    <Text className={"logo-text"} fontSize={"1.75em"} textShadow={"2px 2px black"}>{clueSelector.name}, pick a clue on your phone!</Text>
                )}
            </Center>
        </>
    );
}