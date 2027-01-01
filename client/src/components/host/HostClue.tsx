import { Box, Heading, Text } from "@chakra-ui/react";
import { type Player, PlayerResponseType, SessionState, type TriviaCategory, type TriviaClue, TriviaClueBonus } from "clues-shared";
import { useRef } from "react";
import { CSSTransition } from "react-transition-group";

import BuzzerLights from "./BuzzerLights";
import HostScoreStrip from "./HostScoreStrip";
import ResponderInfo from "./ResponderInfo";
import FitText from "../common/FitText";
import FormattedDollarValue from "../common/FormattedDollarValue";
import { formatDollarValueString } from "../../misc/client-utils";
import { DebugCommand, handleDebugCommand } from "../../misc/debug-command";
import { useClueView, useSession } from "../../session/session-context";

import "../../style/components/HostClue.css";

interface HostClueProps {
    triviaCategory: TriviaCategory;
    triviaClue: TriviaClue;
    showCorrectAnswer?: boolean;
    numSubmittedResponders?: number;
    numResponders?: number;
    buzzersOpen?: boolean;
}

export default function HostClue({ triviaCategory, triviaClue, showCorrectAnswer, numSubmittedResponders, numResponders, buzzersOpen }: HostClueProps) {
    const correctAnswerRef = useRef(null);
    const frozenSpotlightResponderRef = useRef<Player | undefined>(undefined);

    const context = useSession();

    const showQuestion = context.sessionState !== SessionState.ReadingClueSelection;
    const clueView = useClueView();

    let spotlightResponder: Player | undefined = clueView.spotlightResponder;

    if (context.sessionState === SessionState.ReadingClueDecision) {
        if (spotlightResponder) {
            frozenSpotlightResponderRef.current = spotlightResponder;
        } else if (!triviaClue.isAllPlayClue()) {
            spotlightResponder = frozenSpotlightResponderRef.current;
        }
    } else {
        frozenSpotlightResponderRef.current = undefined;
    }

    const showClueDecision = context.sessionState === SessionState.ReadingClueDecision && !!clueView.getDecision(spotlightResponder);

    // only show the correct answer if either: 1) nobody responded or 2) someone did respond and we're also showing their decision
    showCorrectAnswer = showCorrectAnswer && (triviaClue.isAllPlayClue() || showClueDecision || !spotlightResponder);

    // the final answers take turns being revealed, which is already a lot more interesting than waiting
    const isChecking = context.sessionState === SessionState.WaitingForClueDecision && triviaClue.bonus !== TriviaClueBonus.AllWager;

    // nobody has to buzz in for a bonus
    const isWaitingForBuzzers = context.sessionState === SessionState.ReadingClue || context.sessionState === SessionState.ClueTossup;
    const showLights = isWaitingForBuzzers && triviaClue.bonus === TriviaClueBonus.None;

    return (
        <Box id={"clue"} className={isChecking ? "checking" : showCorrectAnswer ? "revealed" : ""}>
            <Box id={"clue-header"} onClick={() => handleDebugCommand(DebugCommand.UpdateSessionState, SessionState.PromptClueSelection)}>
                <Heading size={"lg"} className={"category-text"}>
                    {triviaCategory.name}
                    {!triviaClue.isWagerClue() && (
                        <>
                            {" "}
                            for <span className={"gold-text"}>{formatDollarValueString(triviaClue.value)}</span>
                        </>
                    )}
                </Heading>
                <Text fontSize={"1.25em"}>
                    <i>From {triviaClue.year}</i>
                </Text>
            </Box>

            {/* it's still a dollar value from the board until the clue is read */}
            <Box id={"clue-text"}>
                {showLights && <BuzzerLights isReady={context.sessionState === SessionState.ClueTossup} isOpen={!!buzzersOpen} />}
                {showQuestion ? (
                    <FitText key={"question"} text={triviaClue.question} maxFontSizeEm={4.5} minFontSizeEm={1.25} className={"board-text"} />
                ) : (
                    <FitText key={"value"} text={`${triviaClue.value}`} maxFontSizeEm={16} minFontSizeEm={4}>
                        <FormattedDollarValue value={triviaClue.value} />
                    </FitText>
                )}
            </Box>

            <Box id={"correct-answer-box"}>
                {/* start over with every clue. otherwise the last answer would turn into this clue's answer on its way out */}
                <CSSTransition
                    key={triviaClue.id}
                    nodeRef={correctAnswerRef}
                    in={showCorrectAnswer}
                    timeout={200}
                    classNames={"correct-answer"}
                    appear
                    mountOnEnter
                >
                    <Box ref={correctAnswerRef} height={"100%"}>
                        <FitText text={triviaClue.answer} maxFontSizeEm={3.25} minFontSizeEm={1} className={"board-text gold-text"} />
                    </Box>
                </CSSTransition>
            </Box>

            <Box height={"7.25em"} flexShrink={0}>
                <ResponderInfo
                    triviaClue={triviaClue}
                    responder={spotlightResponder}
                    responseType={PlayerResponseType.Clue}
                    showClueDecision={showClueDecision}
                    numSubmittedResponders={numSubmittedResponders}
                    numResponders={numResponders}
                    buzzersOpen={buzzersOpen}
                    isChecking={isChecking}
                />
            </Box>

            <HostScoreStrip />
        </Box>
    );
}
