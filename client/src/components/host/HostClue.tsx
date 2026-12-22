
import { Box, Heading, Stack } from "@chakra-ui/react";
import { Player, PlayerResponseType, SessionState, TriviaCategory, TriviaClue } from "jparty-shared";
import { useContext, useRef } from "react";
import { CSSTransition } from "react-transition-group";

import CategoryBox from "./CategoryBox";
import ResponderInfo from "./ResponderInfo";
import FitText from "../common/FitText";
import { LayoutContext } from "../common/Layout";

import "../../style/components/HostClue.css";

interface HostClueProps {
    triviaCategory: TriviaCategory,
    triviaClue: TriviaClue,
    showCorrectAnswer?: boolean,
    numSubmittedResponders?: number,
    numResponders?: number
}

export default function HostClue({ triviaCategory, triviaClue, showCorrectAnswer, numSubmittedResponders, numResponders }: HostClueProps) {
    const questionBoxRef = useRef(null);
    const correctAnswerRef = useRef(null);
    const frozenSpotlightResponderRef = useRef<Player | undefined>(undefined);

    const context = useContext(LayoutContext);

    const showQuestion = context.sessionState !== SessionState.ReadingClueSelection;
    let showClueDecision = false;

    let spotlightResponder = context.spotlightResponderID ? context.sessionPlayers[context.spotlightResponderID] : undefined;

    if (context.sessionState === SessionState.ReadingClueDecision) {
        if (spotlightResponder) {
            frozenSpotlightResponderRef.current = spotlightResponder;
        }
        else if (!triviaClue.isAllPlayClue()) {
            spotlightResponder = frozenSpotlightResponderRef.current;
        }
    }
    else {
        frozenSpotlightResponderRef.current = undefined;
    }

    if (spotlightResponder && spotlightResponder.clueDecisionInfo && context.sessionState === SessionState.ReadingClueDecision) {
        showClueDecision = context.debugMode || (spotlightResponder.clueDecisionInfo.clue.id === triviaClue.id);
    }

    // only show the correct answer if either: 1) nobody responded or 2) someone did respond and we're also showing their decision
    showCorrectAnswer = showCorrectAnswer && (triviaClue.isAllPlayClue() || showClueDecision || !spotlightResponder);

    return (
        <Stack direction={"column"}>
            <CategoryBox triviaCategory={triviaCategory} triviaClue={triviaClue} />

            <Box margin={"0.25em"} />

            <Box height={"50vh"} width={"70vw"} marginLeft={"auto"} marginRight={"auto"} position={"relative"}>
                <CSSTransition nodeRef={questionBoxRef} in={showQuestion} timeout={{ enter: 1050, exit: 1000 }} classNames={"question-box"}
                    appear mountOnEnter unmountOnExit>

                    <Box ref={questionBoxRef} id={"question-box"} className={"box screen"}>
                        <Box id={"question-text-box"}>
                            <FitText text={triviaClue.question} maxFontSizeEm={4} minFontSizeEm={1.25} className={"board-text"} />
                        </Box>

                        <CSSTransition nodeRef={correctAnswerRef} in={showCorrectAnswer} timeout={500} classNames={"correct-answer"} appear mountOnEnter>
                            <Box ref={correctAnswerRef} id={"correct-answer"}>
                                <Heading size={"lg"} className={"board-text"}>
                                    {triviaClue.answer}
                                </Heading>
                            </Box>
                        </CSSTransition>
                    </Box>
                </CSSTransition>
            </Box>

            <Box margin={"0.25em"} />

            <Box height={"7em"}>
                <ResponderInfo triviaClue={triviaClue} responder={spotlightResponder} responseType={PlayerResponseType.Clue} showClueDecision={showClueDecision}
                    numSubmittedResponders={numSubmittedResponders} numResponders={numResponders} />
            </Box>
        </Stack>
    );
}