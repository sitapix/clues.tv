import { Box, Heading, Stack, Text } from "@chakra-ui/react";
import {
    FinalRevealStage,
    getSortedSessionPlayers,
    type Player,
    PlayerResponseType,
    SessionState,
    type TriviaClue,
    TriviaClueBonus,
    TriviaClueDecision
} from "clues-shared";
import { useRef } from "react";
import { CSSTransition, SwitchTransition } from "react-transition-group";

import Signature from "../common/Signature";
import { formatDollarValueString, formatPlayerName } from "../../misc/client-utils";
import { useClueView, useSession } from "../../session/session-context";

import "../../style/components/ResponderInfo.css";

interface ResponderInfoProps {
    triviaClue: TriviaClue;
    responder: Player | undefined;
    responseType: PlayerResponseType;
    showClueDecision?: boolean | undefined;
    numSubmittedResponders?: number | undefined;
    numResponders?: number | undefined;
    buzzersOpen?: boolean | undefined;
    isChecking?: boolean | undefined;
}

const MAX_SHOWN_NAMES = 3;

function joinNames(names: string[]) {
    const numHidden = names.length - MAX_SHOWN_NAMES;
    return names.slice(0, MAX_SHOWN_NAMES).join(", ") + (numHidden > 0 ? ` +${numHidden} more` : "");
}

function getCorrectResponderNamesFontSize(namesString: string) {
    if (namesString.length <= 25) {
        return "2em";
    } else if (namesString.length <= 45) {
        return "1.75em";
    } else if (namesString.length <= 60) {
        return "1.5em";
    }

    return "1.25em";
}

export default function ResponderInfo({
    triviaClue,
    responder,
    responseType,
    showClueDecision,
    numSubmittedResponders,
    numResponders,
    buzzersOpen,
    isChecking
}: ResponderInfoProps) {
    const responderInfoRef = useRef(null);
    const clueDecisionRef = useRef(null);

    const context = useSession();
    const { getDecision } = useClueView();

    const showResponderInfo = context.sessionState !== SessionState.ReadingClue && context.sessionState !== SessionState.ClueTossup;
    const isWagerResponse = context.sessionState === SessionState.WagerResponse;
    const isClueResponse = context.sessionState === SessionState.ClueResponse;
    const isResponse = isWagerResponse || isClueResponse;

    const showSubmittedResponders = triviaClue.isAllPlayClue() && isResponse;
    const showAllPlayResults = triviaClue.isAllPlayClue() && context.sessionState === SessionState.ReadingClueDecision && !responder;

    // players without any money get to answer the final clue for fun
    const isFinalClue = triviaClue.bonus === TriviaClueBonus.AllWager;
    const playAlongNames = Object.values(context.sessionPlayers)
        .filter(player => player.playedAlongCorrectly)
        .map(player => formatPlayerName(player.name));
    const isPlayAlongReveal = showAllPlayResults && isFinalClue && playAlongNames.length > 0;
    const didAnyoneWager = Object.values(context.sessionPlayers).some(getDecision);

    let responderInfoState: string = "none";
    let responderInfoBox = <></>;

    if (context.sessionState === SessionState.ClueTossup) {
        responderInfoState = buzzersOpen ? "buzz-prompt" : "get-ready";
        responderInfoBox = (
            <Box className={`box screen submitted-responders-box ${buzzersOpen ? "buzzers-open" : ""}`}>
                <Heading className={"title-text"} fontSize={"2em"}>
                    {buzzersOpen ? "Buzz in!" : "Get ready…"}
                </Heading>
            </Box>
        );
    } else if (context.sessionState === SessionState.ReadingClue && triviaClue.bonus === TriviaClueBonus.AllPlay) {
        responderInfoState = "all-play-prompt";
        responderInfoBox = (
            <Box className={"box screen submitted-responders-box"}>
                <Heading className={"title-text"} fontSize={"1.75em"}>
                    All Play: everyone answers
                </Heading>
            </Box>
        );
    } else if (showResponderInfo) {
        if (showSubmittedResponders) {
            responderInfoState = isWagerResponse ? "submitted-wager-responses" : "submitted-clue-responses";
            responderInfoBox = (
                <Box className={"box screen submitted-responders-box"}>
                    <Heading className={"title-text"} fontSize={"1.75em"}>
                        {numSubmittedResponders} of {numResponders} locked in
                    </Heading>
                </Box>
            );
        } else if (isChecking && !responder) {
            responderInfoState = "checking";
            responderInfoBox = (
                <Box className={"box screen submitted-responders-box"}>
                    <Heading className={"title-text"} fontSize={"1.75em"}>
                        Checking everyone's answers…
                    </Heading>
                </Box>
            );
        } else if (isPlayAlongReveal) {
            responderInfoState = "play-along-results";
            responderInfoBox = (
                <Box className={"box screen submitted-responders-box"}>
                    <Heading className={"title-text"} fontSize={"1.75em"}>
                        {didAnyoneWager ? "Also got it" : "Got it"}: {joinNames(playAlongNames)}
                    </Heading>
                </Box>
            );
        } else if (showAllPlayResults && isFinalClue && !didAnyoneWager) {
            responderInfoState = "no-wagers";
            responderInfoBox = (
                <Box className={"box screen submitted-responders-box"}>
                    <Heading className={"title-text"} fontSize={"1.75em"}>
                        No wagers this time
                    </Heading>
                </Box>
            );
        } else if (showAllPlayResults) {
            const correctResponderNames = getSortedSessionPlayers(context.sessionPlayers)
                .map(([_, player]) => player)
                .filter(player => getDecision(player)?.decision === TriviaClueDecision.Correct)
                .map(player => player.name.toUpperCase());

            const numCorrectResponders = correctResponderNames.length;
            const responderNamesString = joinNames(correctResponderNames);

            responderInfoState = "all-play-results";
            responderInfoBox = (
                <Box className={"box screen"} padding={"1em"} width={"36vw"} height={"7em"} marginLeft={"auto"} marginRight={"auto"}>
                    {numCorrectResponders ? (
                        <Stack direction={"column"} spacing={"0.25em"} height={"100%"} overflow={"hidden"}>
                            <Text fontSize={"1.5em"} flexShrink={0}>
                                <b>{numCorrectResponders === 1 ? "1 CORRECT RESPONSE" : `${numCorrectResponders} CORRECT RESPONSES`}</b>
                            </Text>
                            <Text fontSize={getCorrectResponderNamesFontSize(responderNamesString)} minHeight={0} overflow={"hidden"}>
                                <i>{responderNamesString}</i>
                            </Text>
                        </Stack>
                    ) : (
                        <Stack direction={"column"} justifyContent={"center"} height={"100%"}>
                            <Text fontSize={"1.5em"}>
                                <b>NO CORRECT RESPONSES</b>
                            </Text>
                        </Stack>
                    )}
                </Box>
            );
        } else if (responder) {
            let response = "";

            let details = "";

            if (triviaClue.bonus === TriviaClueBonus.AllWager) {
                const wager = responder.responses[PlayerResponseType.Wager];
                const hasRevealedResponse = responder.finalRevealStage >= FinalRevealStage.Response;

                response = hasRevealedResponse ? responder.responses[PlayerResponseType.Clue] || "No answer" : `Wagered ${formatDollarValueString(wager)}`;

                // this is still on screen for a moment after the game ends, so don't go back to talking about what might happen
                details =
                    context.sessionState === SessionState.WaitingForClueDecision
                        ? `${formatDollarValueString(responder.score + wager)} if right`
                        : `now has ${formatDollarValueString(responder.score)}`;
            } else if (responseType === PlayerResponseType.Wager) {
                response = formatDollarValueString(responder.responses[responseType]);
            } else {
                response = responder.responses[responseType] || "";
            }

            if (isChecking) {
                details = "Checking…";
            }

            const clueDecisionInfo = responder.clueDecisionInfo;
            let decisionModifier = 1;

            if (clueDecisionInfo && clueDecisionInfo.decision === TriviaClueDecision.Incorrect) {
                decisionModifier = -1;
            }

            // the same colors that this player is seeing on their phone
            let verdictClassName = "";
            if (showClueDecision && clueDecisionInfo) {
                verdictClassName =
                    clueDecisionInfo.decision === TriviaClueDecision.Correct
                        ? "correct"
                        : clueDecisionInfo.decision === TriviaClueDecision.Incorrect
                          ? "incorrect"
                          : "";
            }

            // label our current state with responder client ID so we're forced to animate between each responder
            responderInfoState = responder.clientID;
            responderInfoBox = (
                <Stack direction={"row"} justifyContent={"center"}>
                    <SwitchTransition>
                        <CSSTransition
                            key={showClueDecision ? "show-clue-decision" : "show-signature"}
                            nodeRef={clueDecisionRef}
                            timeout={200}
                            classNames={"clue-decision"}
                            appear
                            mountOnEnter
                            unmountOnExit
                        >
                            <Box id={"signature-box"} className={`box screen ${verdictClassName}`} padding={showClueDecision ? "1em" : "0em"}>
                                <Box ref={clueDecisionRef} height={showClueDecision ? "auto" : "100%"} width={"100%"}>
                                    {showClueDecision && clueDecisionInfo ? (
                                        <>
                                            <Text fontSize={"1.25em"} lineHeight={1.15}>
                                                <b>{clueDecisionInfo.decision.toUpperCase()}</b>
                                            </Text>
                                            {clueDecisionInfo.decision !== TriviaClueDecision.NeedsMoreDetail && (
                                                <Heading className={"score-text"}>
                                                    <Text fontSize={"0.9em"}>{formatDollarValueString(clueDecisionInfo.clueValue * decisionModifier)}</Text>
                                                </Heading>
                                            )}
                                        </>
                                    ) : (
                                        <Signature player={responder} />
                                    )}
                                </Box>
                            </Box>
                        </CSSTransition>
                    </SwitchTransition>

                    <Box className={"box screen"} padding={"1em"} width={isWagerResponse ? "18vw" : "32vw"} height={"7em"}>
                        {responder && (
                            <Stack direction={"column"} paddingLeft={"0.5em"} marginLeft={"-0.5em"} paddingRight={"1em"} overflow={"hidden"}>
                                <Box
                                    textAlign={"left"}
                                    fontSize={"1.25em"}
                                    lineHeight={"1.2"}
                                    whiteSpace={"nowrap"}
                                    overflow={"hidden"}
                                    textOverflow={"ellipsis"}
                                >
                                    <b>{responder.name.toUpperCase()}</b>
                                    {details && (
                                        <span key={details} className={isChecking ? "checking-text" : undefined}>
                                            {" "}
                                            · {details}
                                        </span>
                                    )}
                                </Box>

                                <Box key={response} className={"responder-response"} textAlign={"left"} fontSize={"2em"} whiteSpace={"nowrap"}>
                                    <i>{response.toUpperCase()}</i>
                                </Box>
                            </Stack>
                        )}
                    </Box>
                </Stack>
            );
        }
    }

    let timeout: number | { enter: number; exit: number } = { enter: 200, exit: 150 };
    if (responderInfoState === "none") {
        timeout = 0;
    } else if (responderInfoState === "get-ready" || responderInfoState === "buzz-prompt") {
        // get out of the way immediately, because everyone's waiting to buzz in, or to see who did
        timeout = { enter: 200, exit: 0 };
    }

    return (
        <SwitchTransition>
            <CSSTransition
                key={responderInfoState}
                nodeRef={responderInfoRef}
                timeout={timeout}
                classNames={"responder-info"}
                appear
                mountOnEnter
                unmountOnExit
            >
                <Box ref={responderInfoRef} id={"responder-info-box"}>
                    {responderInfoBox}
                </Box>
            </CSSTransition>
        </SwitchTransition>
    );
}
