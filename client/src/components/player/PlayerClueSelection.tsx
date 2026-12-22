
import { Box, Heading, IconButton, Stack, Text } from "@chakra-ui/react";
import { PlayerSocket, TriviaClue } from "jparty-shared";
import { useContext, useEffect, useState } from "react";
import { FaArrowLeft, FaArrowRight } from "react-icons/fa";

import FormattedDollarValue from "../common/FormattedDollarValue";
import { LayoutContext } from "../common/Layout";
import { socket } from "../../misc/socket";
import { LocalStorageKey } from "../../misc/ui-constants";

import "../../style/components/PlayerClueSelection.css";

export default function PlayerClueSelection() {
    const context = useContext(LayoutContext);
    const [categoryIndex, setCategoryIndex] = useState(-1);

    const updateCategoryIndex = (categoryIndex: number) => {
        setCategoryIndex(categoryIndex);
        localStorage.setItem(LocalStorageKey.CategoryIndex, `${categoryIndex}`);
    }

    useEffect(() => {
        if (!context.triviaRound || (categoryIndex >= 0)) {
            return;
        }

        const numCategories = context.triviaRound.settings.numCategories;

        // if possible, default to whatever was the last category this player selected
        let defaultCategoryIndex = parseInt(localStorage[LocalStorageKey.CategoryIndex]);
        if (isNaN(defaultCategoryIndex)) {
            defaultCategoryIndex = 0;
        }

        defaultCategoryIndex = Math.min(Math.max(defaultCategoryIndex, 0), numCategories - 1);

        // if that category is finished, fall back to the nearest category that's still open
        if (context.triviaRound.categories[defaultCategoryIndex].completed) {
            for (let distance = 1; distance < numCategories; distance++) {
                const rightIndex = defaultCategoryIndex + distance;
                if ((rightIndex < numCategories) && !context.triviaRound.categories[rightIndex].completed) {
                    defaultCategoryIndex = rightIndex;
                    break;
                }

                const leftIndex = defaultCategoryIndex - distance;
                if ((leftIndex >= 0) && !context.triviaRound.categories[leftIndex].completed) {
                    defaultCategoryIndex = leftIndex;
                    break;
                }
            }
        }

        setCategoryIndex(defaultCategoryIndex);
    }, [context.triviaRound, categoryIndex]);

    const emitSelectClue = (clueIndex: number) => {
        localStorage.setItem(LocalStorageKey.CategoryIndex, `${categoryIndex}`);
        socket.emit(PlayerSocket.SelectClue, categoryIndex, clueIndex);
    }

    const getNextLeftCategoryIndex = () => {
        if (!context.triviaRound) {
            return;
        }

        if (categoryIndex === 0) {
            return;
        }

        for (let i = (categoryIndex - 1); i >= 0; i--) {
            if (!context.triviaRound.categories[i].completed) {
                return i;
            }
        }
    }

    const getNextRightCategoryIndex = () => {
        if (!context.triviaRound) {
            return;
        }

        if (categoryIndex === (context.triviaRound.settings.numCategories - 1)) {
            return;
        }

        for (let i = (categoryIndex + 1); i < context.triviaRound.settings.numCategories; i++) {
            if (!context.triviaRound.categories[i].completed) {
                return i;
            }
        }
    }

    const nextLeftCategoryIndex = getNextLeftCategoryIndex();
    const nextRightCategoryIndex = getNextRightCategoryIndex();

    const ArrowButton = (label: string, icon: React.ReactElement, nextCategoryIndex: number | undefined) => (
        <IconButton aria-label={label} icon={icon} variant={"ghost"} size={"lg"} isDisabled={nextCategoryIndex === undefined}
            onClick={() => (nextCategoryIndex !== undefined) && updateCategoryIndex(nextCategoryIndex)} />
    );

    const triviaCategory = context.triviaRound?.categories[categoryIndex];
    const numCategories = context.triviaRound?.settings.numCategories || 0;

    return (
        <Box className={"mobile-box"} padding={"1em"}>
            <Heading size={"lg"} className={"title-text"}>Your pick!</Heading>
            <Text>Choose a category, then tap a clue</Text>

            <Stack direction={"column"} marginTop={"1em"} gap={"1em"} className={"board-text"}>
                <Stack direction={"row"} justifyContent={"center"} alignItems={"center"}>
                    {ArrowButton("Previous category", <FaArrowLeft />, nextLeftCategoryIndex)}

                    <Box id={"selected-category-box"} className={"child-box screen"} aria-live={"polite"}>
                        {triviaCategory?.name.toUpperCase()}
                    </Box>

                    {ArrowButton("Next category", <FaArrowRight />, nextRightCategoryIndex)}
                </Stack>

                <Stack direction={"row"} justifyContent={"center"} gap={"0.4em"} aria-hidden={true}>
                    {[...Array(numCategories)].map((_, index) => (
                        <Box key={index} className={"category-dot"} opacity={context.triviaRound?.categories[index].completed ? 0.2 : 1}
                            backgroundColor={(index === categoryIndex) ? "black" : "transparent"} />
                    ))}
                </Stack>

                {triviaCategory?.clues.map((clue: TriviaClue, index: number) => !clue.completed && (
                    <button key={index} className={"child-box screen board-text dollar-value clue-value-button"} onClick={() => emitSelectClue(index)}>
                        <FormattedDollarValue value={clue.value} signOffsetY={"-3%"} />
                    </button>
                ))}
            </Stack>
        </Box>
    );
}
