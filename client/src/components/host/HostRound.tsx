import { Box } from "@chakra-ui/react";
import { AudioType, SessionState, type TriviaRound } from "clues-shared";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { CSSTransition } from "react-transition-group";

import FitText from "../common/FitText";
import HostBoard, { getBoardPanelID } from "./HostBoard";
import { playSoundEffect } from "../../audio/sound-effects";
import { useSession } from "../../session/session-context";

import "../../style/components/HostRound.css";

const BOARD_FILL_DURATION_MS = 2000;

interface HostRoundProps {
    triviaRound: TriviaRound;
    readingCategoryIndex: number;
    // whatever is currently covering the board (e.g. a clue)
    card?: ReactNode;
    // there's nothing to pick from in the final round, so its card doesn't come from the board
    hideBoard?: boolean;
}

// the board is always here, and everything else is a monitor that grows until it fills the screen
export default function HostRound({ triviaRound, readingCategoryIndex, card, hideBoard }: HostRoundProps) {
    const context = useSession();

    const roundRef = useRef<HTMLDivElement>(null);
    const categoryCardsRef = useRef(null);
    const cardRef = useRef(null);
    const lastCardRef = useRef<ReactNode>(undefined);

    const isReadingCategoryNames = context.sessionState === SessionState.ReadingCategoryNames;
    const [shouldFillBoard] = useState(isReadingCategoryNames && readingCategoryIndex <= 0);
    const [isBoardFilled, setIsBoardFilled] = useState(!shouldFillBoard);

    const showCard = !!card;
    const showCategoryCards = isReadingCategoryNames && isBoardFilled && !showCard;
    const numCategories = triviaRound.settings.numCategories;

    // whichever one is on screen is the one that goes back to the board. skipping ahead shouldn't make it slide to the last one on its way there
    const lastCategoryIndexRef = useRef(numCategories - 1);
    if (isReadingCategoryNames) {
        lastCategoryIndexRef.current = Math.min(Math.max(readingCategoryIndex, 0), numCategories - 1);
    }
    const visibleCategoryIndex = lastCategoryIndexRef.current;

    // hold on to the last card so that there's still something to show as it leaves
    if (showCard) {
        lastCardRef.current = card;
    }

    useEffect(() => {
        if (isBoardFilled) {
            return;
        }

        playSoundEffect(AudioType.BoardFill);

        const timeout = setTimeout(() => setIsBoardFilled(true), BOARD_FILL_DURATION_MS);
        return () => clearTimeout(timeout);
    }, [isBoardFilled]);

    // tell the zoom animations which panel they should start from (or end at)
    const focusBoardPanel = (categoryIndex: number, clueIndex: number) => {
        const round = roundRef.current;
        const panel = document.getElementById(getBoardPanelID(categoryIndex, clueIndex));
        if (!round || !panel || hideBoard) {
            return;
        }

        const roundRect = round.getBoundingClientRect();
        const panelRect = panel.getBoundingClientRect();

        round.style.setProperty("--panel-x", `${panelRect.left - roundRect.left}px`);
        round.style.setProperty("--panel-y", `${panelRect.top - roundRect.top}px`);
        round.style.setProperty("--panel-scale-x", `${panelRect.width / roundRect.width}`);
        round.style.setProperty("--panel-scale-y", `${panelRect.height / roundRect.height}`);
    };

    // biome-ignore lint/correctness/useExhaustiveDependencies: only measure when the cards arrive or leave. anything else would move the animation while it's running
    useLayoutEffect(() => {
        focusBoardPanel(visibleCategoryIndex, -1);
    }, [showCategoryCards]);

    // biome-ignore lint/correctness/useExhaustiveDependencies: same as above
    useLayoutEffect(() => {
        if (showCard) {
            focusBoardPanel(context.categoryIndex, context.clueIndex);
        }
    }, [showCard]);

    return (
        <Box ref={roundRef} id={"host-round"}>
            <Box className={"round-board"} visibility={hideBoard ? "hidden" : "visible"}>
                <HostBoard triviaRound={triviaRound} fill={shouldFillBoard && !isBoardFilled} />
            </Box>

            <CSSTransition
                nodeRef={categoryCardsRef}
                in={showCategoryCards}
                timeout={{ appear: 550, enter: 550, exit: 500 }}
                classNames={"category-cards"}
                appear
                mountOnEnter
                unmountOnExit
            >
                <Box ref={categoryCardsRef} className={"round-card category-cards"}>
                    <Box className={"category-cards-strip"} style={{ transform: `translateX(${-100 * visibleCategoryIndex}vw)` }}>
                        {triviaRound.categories.map((triviaCategory, categoryIndex) => (
                            <Box
                                // biome-ignore lint/suspicious/noArrayIndexKey: two categories could have the same name, and they never change order
                                key={`category-card-${categoryIndex}`}
                                className={"category-card monitor screen"}
                            >
                                <FitText text={triviaCategory.name} maxFontSizeEm={11} minFontSizeEm={2} canScroll={false} className={"category-text"} />
                            </Box>
                        ))}
                    </Box>
                </Box>
            </CSSTransition>

            <CSSTransition
                nodeRef={cardRef}
                in={showCard}
                timeout={{ appear: 550, enter: 550, exit: 200 }}
                classNames={"clue-card"}
                appear
                mountOnEnter
                unmountOnExit
            >
                <Box ref={cardRef} className={"round-card clue-card monitor screen"}>
                    {card || lastCardRef.current}
                </Box>
            </CSSTransition>
        </Box>
    );
}
