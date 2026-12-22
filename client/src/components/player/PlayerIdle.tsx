
import { Box, Button, Heading, Stack, Text } from "@chakra-ui/react";
import { Player, PlayerResponseType, PlayerSocket, PlayerState, SessionAnnouncement, SessionState, TriviaClueBonus, TriviaClueDecision } from "jparty-shared";
import { useContext, useEffect, useState } from "react";

import { buzzerUnmountTimeMs, didBuzzLast } from "./PlayerBuzzer";
import PlayerClue, { useCurrentClue } from "./PlayerClue";
import PlayerDecisions from "./PlayerDecisions";
import PlayerScoreboard from "./PlayerScoreboard";
import { LayoutContext } from "../common/Layout";
import { formatDollarValueString, formatOrdinal, formatPlayerName, getPlace } from "../../misc/client-utils";
import { socket } from "../../misc/socket";
import { SESSION_ANNOUNCEMENT_MESSAGES } from "../../misc/ui-constants";

interface PlayerStatus {
    title: string,
    detail?: string,
    tone?: "correct" | "incorrect"
}

interface PlayerIdleProps {
    player: Player,
    announcement?: SessionAnnouncement,
    setIsEditingSignature: Function,
    promptStartGame?: boolean
}

export default function PlayerIdle({ player, announcement, setIsEditingSignature, promptStartGame }: PlayerIdleProps) {
    const context = useContext(LayoutContext);
    const { triviaClue } = useCurrentClue();
    const [isLoading, setIsLoading] = useState(false);

    const isLobby = context.sessionState === SessionState.Lobby;

    const handleEditSignature = () => {
        // prevent an accidental tap if a player was spamming the buzzer and gets switched to the idle screen
        if (Date.now() - buzzerUnmountTimeMs < 1000) {
            return;
        }

        setIsEditingSignature(true);
    }

    useEffect(() => {
        // turn off the loading animation on state change in case the callback in emitStartGame doesn't work for some reason
        setIsLoading(false);
    }, [context.sessionState]);

    const emitStartGame = () => {
        setIsLoading(true);

        socket.emit(PlayerSocket.StartGame, () => {
            setIsLoading(false);
        });
    }

    // a player who isn't being asked to do anything should still be able to tell what's going on
    const getStatus = (): PlayerStatus => {
        const players = Object.values(context.sessionPlayers);
        const isSpotlight = context.spotlightResponderID === socket.id;
        const spotlightResponder = context.sessionPlayers[context.spotlightResponderID];
        const spotlightName = spotlightResponder && formatPlayerName(spotlightResponder.name);

        const getClueDecision = (responder?: Player) => {
            const info = responder?.clueDecisionInfo;
            return (info && triviaClue && (info.clue.id === triviaClue.id)) ? info : undefined;
        }

        // not every announcement has something to say
        const announcementMessage = (announcement !== undefined) && SESSION_ANNOUNCEMENT_MESSAGES[announcement];

        if (announcementMessage && (context.sessionState !== SessionState.GameOver)) {
            return { title: announcementMessage, detail: "Watch the big screen" };
        }

        switch (context.sessionState) {
            case SessionState.Lobby:
                return promptStartGame ? { title: "Everyone here?", detail: "You can start whenever you're ready" } : { title: "You're in!", detail: "Waiting for the game to start" };
            case SessionState.ReadingCategoryNames:
                return { title: "Here come the categories", detail: "Watch the big screen" };
            case SessionState.PromptClueSelection:
                {
                    const clueSelector = players.find(player => player.state === PlayerState.PromptClueSelection);
                    return { title: clueSelector ? `${formatPlayerName(clueSelector.name)} is picking` : "Picking the next clue" };
                }
            case SessionState.ReadingClueSelection:
                return { title: "Get ready" };
            case SessionState.ReadingClue:
                {
                    if (triviaClue?.isAllPlayClue()) {
                        return { title: "Everyone answers this one", detail: "Get ready to type" };
                    }

                    return isSpotlight ? { title: "This one's all yours", detail: "Get ready to type" } :
                        { title: spotlightName ? `This one's for ${spotlightName}` : "Get ready" };
                }
            case SessionState.ClueTossup:
                {
                    if (getClueDecision(player)) {
                        return { title: "You already had your chance", detail: "The buzzers are open for everyone else" };
                    }

                    // everyone's buzzer closes for a moment while the server figures out who was first
                    return { title: didBuzzLast ? "You buzzed!" : "Someone buzzed!", detail: "Who was first?" };
                }
            case SessionState.WagerResponse:
            case SessionState.ClueResponse:
                {
                    const isWager = context.sessionState === SessionState.WagerResponse;

                    if (player.submitted) {
                        return { title: "Got it!", detail: spotlightResponder ? undefined : "Waiting for everyone else" };
                    }

                    if (isSpotlight) {
                        return { title: "You're up!" };
                    }

                    if (!spotlightName) {
                        return { title: isWager ? "Wagers are being made" : "Waiting for everyone's answers" };
                    }

                    if (isWager) {
                        return { title: `${spotlightName} is wagering` };
                    }

                    // everyone who hasn't had a turn yet might get one soon
                    const canStillAnswer = (triviaClue?.bonus === TriviaClueBonus.None) && !getClueDecision(player);

                    return {
                        title: didBuzzLast ? `${spotlightName} beat you to it!` : `${spotlightName} is answering`,
                        detail: canStillAnswer ? "Stay ready. If they miss, you can buzz in again" : undefined
                    };
                }
            case SessionState.WaitingForClueDecision:
                {
                    const didRespond = isSpotlight || !!triviaClue?.isAllPlayClue();
                    const response = player.responses[PlayerResponseType.Clue];

                    return {
                        title: (didRespond || !spotlightName) ? "Is it right?" : `Is ${spotlightName} right?`,
                        detail: (didRespond && response) ? `You said "${response}"` : undefined
                    };
                }
            case SessionState.ReadingClueDecision:
                {
                    // our own decision is the only one that matters to us, but otherwise show how it went for whoever responded
                    const info = getClueDecision(player);
                    const isOwnDecision = !!info && (isSpotlight || !!triviaClue?.isAllPlayClue());
                    const shownInfo = isOwnDecision ? info : getClueDecision(spotlightResponder);

                    if (!shownInfo) {
                        const isAllPlay = !!triviaClue?.isAllPlayClue();
                        return { title: isAllPlay ? "Here's how everyone did" : "Nobody got it", detail: isAllPlay ? undefined : "The answer is on the big screen" };
                    }

                    const value = formatDollarValueString(shownInfo.clueValue);

                    switch (shownInfo.decision) {
                        case TriviaClueDecision.Correct:
                            return { title: isOwnDecision ? "Correct!" : `${spotlightName} got it!`, detail: `+${value}`, tone: "correct" };
                        case TriviaClueDecision.Incorrect:
                            return { title: isOwnDecision ? "Not quite" : `${spotlightName} missed it`, detail: `-${value}`, tone: "incorrect" };
                        default:
                            return { title: isOwnDecision ? "Be more specific" : `${spotlightName} needs to be more specific`, detail: isOwnDecision ? "Get ready to answer again" : undefined };
                    }
                }
            case SessionState.GameOver:
                {
                    const scores = players.map(player => player.score);
                    const place = getPlace(player.score, scores);
                    const isTied = scores.filter(score => score === player.score).length > 1;

                    if (place === 1) {
                        return { title: isTied ? "It's a tie for first!" : "You won!", detail: formatDollarValueString(player.score), tone: "correct" };
                    }

                    return { title: `You finished ${formatOrdinal(place)}`, detail: `with ${formatDollarValueString(player.score)}` };
                }
            default:
                return { title: "" };
        }
    }

    const status = getStatus();
    const hasManyDecisions = Object.values(context.sessionPlayers).filter(player => player.clueDecisionInfo).length > 1;

    return (
        <Stack direction={"column"} gap={"1em"}>
            <PlayerClue />

            <Box>
                {isLobby && <Heading fontSize={"3em"} className={"logo-text"} marginBottom={"0.25em"}>jparty!</Heading>}

                <Box role={"status"} key={`${status.title}-${status.detail}`} className={`player-status ${status.tone || ""}`}>
                    <Text className={"title-text"} fontSize={"1.75em"} lineHeight={1.2} overflowWrap={"anywhere"}>{status.title}</Text>
                    {status.detail && <Text className={status.tone ? "score-text" : "muted-text"} fontSize={status.tone ? "1.75em" : "1em"} overflowWrap={"anywhere"}>{status.detail}</Text>}
                </Box>

                {isLobby && (
                    <Stack direction={"column"} marginTop={"1em"} marginBottom={"1em"} gap={"0.5em"}>
                        {promptStartGame &&
                            <Button onClick={emitStartGame} isLoading={isLoading} loadingText={"Starting"} className={"primary-button"} size={"lg"}>Start game</Button>}

                        <Button onClick={handleEditSignature} className={"secondary-button"}>
                            {player.signatureImageBase64 ? "Edit your signature" : "Draw your signature"}
                        </Button>
                    </Stack>
                )}

                {/* when everyone responded at once, there are too many decisions to put above the scoreboard */}
                {!hasManyDecisions && <PlayerDecisions />}
                <PlayerScoreboard />
                {hasManyDecisions && <PlayerDecisions />}
            </Box>
        </Stack>
    );
}
