import { Box, Button, Flex, Heading, Text } from "@chakra-ui/react";
import {
    FinalRevealStage,
    HostSocket,
    type Player,
    PlayerResponseType,
    PlayerSocket,
    PlayerState,
    SessionAnnouncement,
    SessionState,
    TriviaClueBonus,
    TriviaClueDecision
} from "clues-shared";
import { useEffect, useState } from "react";

import PlayerClue, { PlayerBonusCard, PlayerCategoryCard } from "./PlayerClue";
import PlayerDecisions from "./PlayerDecisions";
import PlayerPracticeBuzzer from "./PlayerPracticeBuzzer";
import PlayerScoreboard, { MAX_LIVE_SCOREBOARD_PLAYERS } from "./PlayerScoreboard";
import PlayerScoreTiles from "./PlayerScoreTiles";
import PlayerStatus, { type PlayerStatusInfo } from "./PlayerStatus";
import { getAnsweringStatus, getJudgingStatus, getRuledStatus, getVoteStatus } from "./responder-status";
import RulingVote from "./RulingVote";
import SignatureButton from "./SignatureButton";
import SkipButton from "./SkipButton";
import { formatDollarValueString, formatOrdinal, formatPlayerName, getPlace } from "../../misc/client-utils";
import { isMobile } from "../../misc/device";
import { emitLeaveSession } from "../../misc/leave-session";
import { socket } from "../../misc/socket";
import { SESSION_ANNOUNCEMENT_DETAILS, SESSION_ANNOUNCEMENT_MESSAGES } from "../../misc/ui-constants";
import { canKeepScreenAwake } from "../../misc/wake-lock";
import { useClueView, useSession } from "../../session/session-context";
import { setSettingUpSolo } from "../../session/session-store";

interface PlayerIdleProps {
    player: Player;
    onEditSignature: () => void;
    promptStartGame?: boolean;
}

export default function PlayerIdle({ player: initialPlayer, onEditSignature, promptStartGame }: PlayerIdleProps) {
    const context = useSession();

    // props stop updating while this is on its way out, which would leave us with an old player in a new state
    const player = context.sessionPlayers[context.ownPlayerID] || initialPlayer;
    const { announcement, isSolo, isPhoneHost, hasBigScreen } = context;
    const isAlone = Object.keys(context.sessionPlayers).length === 1;
    const { triviaClue, isPlaying, isLastClue, spotlightResponder, getDecision, getOpenVote } = useClueView();
    const openVoteID = getOpenVote(context.ownPlayerID);
    const votedPlayer = openVoteID ? context.sessionPlayers[openVoteID] : undefined;
    const [isLoading, setIsLoading] = useState(false);

    const isLobby = context.sessionState === SessionState.Lobby;
    const isGameOver = context.sessionState === SessionState.GameOver;

    // with a big screen, whoever could start the first game can start another one from their phone
    const canPlayAgain = isPhoneHost || (hasBigScreen && !!promptStartGame);

    const hasClue = isPlaying || isLastClue;
    const isBonus = announcement === SessionAnnouncement.ClueBonusWager || announcement === SessionAnnouncement.ClueBonusAllPlay;

    // without a big screen, this is the only place to see what the host is reading
    const readingCategory =
        !hasBigScreen && context.sessionState === SessionState.ReadingCategoryNames ? context.triviaRound?.categories[context.readingCategoryIndex] : undefined;

    // biome-ignore lint/correctness/useExhaustiveDependencies: the state isn't used in here, but it's what we're waiting for
    useEffect(() => {
        // turn off the loading animation on state change in case the callback in emitStartGame doesn't work for some reason
        setIsLoading(false);
    }, [context.sessionState]);

    const emitStartGame = () => {
        setIsLoading(true);

        socket.emit(PlayerSocket.StartGame, () => {
            setIsLoading(false);
        });
    };

    const gameStarter = Object.values(context.sessionPlayers).find(player => player.state === PlayerState.PromptStartGame);

    // a player who isn't being asked to do anything should still be able to tell what's going on
    const getStatus = (): PlayerStatusInfo => {
        const players = Object.values(context.sessionPlayers);
        const isSpotlight = context.spotlightResponderID === context.ownPlayerID;
        const spotlightName = spotlightResponder && formatPlayerName(spotlightResponder.name);

        // the game is waiting for this. everything else is still there afterwards
        if (votedPlayer) {
            return getVoteStatus(votedPlayer, openVoteID === context.ownPlayerID);
        }

        // the card already says which one it is, so this is about what happens next. nobody should have to know the rules
        if (announcement === SessionAnnouncement.ClueBonusWager) {
            return isSpotlight
                ? { title: "You found it!", player, detail: "You decide how much it's worth" }
                : {
                      title: spotlightName ? `${spotlightName} found it` : "Somebody found it",
                      player: spotlightResponder,
                      detail: "They decide how much it's worth"
                  };
        }

        if (announcement === SessionAnnouncement.ClueBonusAllPlay) {
            return { title: "Everyone answers", detail: "No buzzing, and wrong guesses are free" };
        }

        // not every announcement has something to say
        const announcementMessage = announcement !== undefined && SESSION_ANNOUNCEMENT_MESSAGES[announcement];

        if (announcementMessage && context.sessionState !== SessionState.GameOver) {
            return { title: announcementMessage, detail: SESSION_ANNOUNCEMENT_DETAILS[announcement] ?? (hasBigScreen ? "Watch the big screen" : undefined) };
        }

        // nobody can wager money that they don't have
        const isFinalClueLive =
            triviaClue?.bonus === TriviaClueBonus.AllWager &&
            (context.sessionState === SessionState.ReadingClue || context.sessionState === SessionState.WagerResponse);

        if (isFinalClueLive && player.score <= 0) {
            return { title: "No wager this time", detail: "Play along for pride" };
        }

        switch (context.sessionState) {
            case SessionState.Lobby: {
                if (promptStartGame) {
                    return { title: "You're in!", detail: "Start the game once everyone's here" };
                }

                return { title: "You're in!", detail: `Waiting for ${gameStarter ? `${formatPlayerName(gameStarter.name)} to start` : "the game to start"}` };
            }
            case SessionState.ReadingCategoryNames: {
                const categories = context.triviaRound?.categories ?? [];

                if (readingCategory) {
                    return { title: `Category ${context.readingCategoryIndex + 1} of ${categories.length}` };
                }

                return { title: "Here come the categories", detail: hasBigScreen ? "Watch the big screen" : undefined };
            }
            case SessionState.PromptClueSelection: {
                const clueSelector = players.find(player => player.state === PlayerState.PromptClueSelection);
                return clueSelector ? { title: `${formatPlayerName(clueSelector.name)} is picking`, player: clueSelector } : { title: "Picking the next clue" };
            }
            case SessionState.ReadingClueSelection:
                return { title: "Get ready" };
            case SessionState.ReadingClue: {
                if (isSpotlight || triviaClue?.isAllPlayClue()) {
                    // this is where the buzzer would usually be
                    const isAllPlay = triviaClue?.bonus === TriviaClueBonus.AllPlay;
                    return { title: "Get ready to type", detail: isAllPlay ? "All Play: everyone answers, no buzzing" : undefined };
                }

                // the wager is on the big screen
                const wager = !hasBigScreen && spotlightResponder?.responses[PlayerResponseType.Wager];

                if (wager) {
                    return { title: `${spotlightName} is playing for`, player: spotlightResponder, amount: wager };
                }

                return spotlightResponder ? { title: `This one's for ${spotlightName}`, player: spotlightResponder } : { title: "Get ready" };
            }
            case SessionState.ClueTossup:
                // anyone who hasn't had a turn yet is looking at their buzzer instead
                return {
                    title: getDecision(player)?.decision === TriviaClueDecision.Correct ? "You were right!" : "You've had your turn",
                    detail: "Everyone else can still buzz in"
                };
            case SessionState.WagerResponse:
            case SessionState.ClueResponse: {
                const isWager = context.sessionState === SessionState.WagerResponse;

                if (player.submitted) {
                    const promptState = isWager ? PlayerState.PromptWager : PlayerState.PromptClueResponse;
                    const numWaiting = players.filter(player => player.connected && !player.submitted && player.state === promptState).length;

                    return {
                        title: "Locked in",
                        detail: numWaiting ? `Waiting on ${numWaiting} more` : undefined,
                        amount: isWager ? player.responses[PlayerResponseType.Wager] : undefined,
                        answer: (!isWager && player.responses[PlayerResponseType.Clue]) || undefined
                    };
                }

                if (isSpotlight || player.state === PlayerState.PromptWager || player.state === PlayerState.PromptClueResponse) {
                    return { title: "You're up!" };
                }

                if (!spotlightResponder) {
                    return { title: isWager ? "Waiting for the wagers" : "Waiting for everyone's answers" };
                }

                if (isWager) {
                    return { title: `${spotlightName} is wagering`, player: spotlightResponder };
                }

                return getAnsweringStatus(spotlightResponder, hasBigScreen);
            }
            case SessionState.WaitingForClueDecision: {
                if (triviaClue?.bonus === TriviaClueBonus.AllWager) {
                    if (!spotlightResponder && players.every(player => player.score <= 0)) {
                        return { title: "No wagers this time", detail: "Nobody finished above $0" };
                    }

                    if (!spotlightResponder) {
                        return { title: "Here come the answers" };
                    }

                    const wager = spotlightResponder.responses[PlayerResponseType.Wager];
                    const stakes = `${formatDollarValueString(spotlightResponder.score + wager)} if ${isSpotlight ? "you're" : "they're"} right`;

                    const name = isSpotlight ? "You" : spotlightName;

                    if (spotlightResponder.finalRevealStage >= FinalRevealStage.Response) {
                        const response = spotlightResponder.responses[PlayerResponseType.Clue] || undefined;
                        return { title: `${name} ${response ? "said" : "didn't answer"}`, player: spotlightResponder, answer: response, detail: stakes };
                    }

                    return { title: `${name} wagered`, player: spotlightResponder, amount: wager, detail: stakes };
                }

                if (spotlightResponder && !isSpotlight) {
                    return getJudgingStatus(spotlightResponder, hasBigScreen);
                }

                const response = player.responses[PlayerResponseType.Clue];
                return response ? { title: "You said", player, answer: response } : { title: "Who got it right?" };
            }
            case SessionState.ReadingClueDecision: {
                // our own decision is the only one that matters to us, but otherwise show how it went for whoever responded
                const info = getDecision(player);
                const isAllPlay = triviaClue?.bonus === TriviaClueBonus.AllPlay;
                const isOwnDecision = !!info && (isSpotlight || isAllPlay);

                // everyone's answers are behind a button, because a long list of them wouldn't leave any room for the clue. this is the short version
                const allPlayDecisions = isAllPlay ? players.map(getDecision).filter(info => !!info) : [];
                const numRight = allPlayDecisions.filter(info => info.decision === TriviaClueDecision.Correct).length;
                const allPlaySummary = numRight ? `${numRight} of ${allPlayDecisions.length} got it` : "Nobody got it";
                const shownInfo = isOwnDecision ? info : getDecision(spotlightResponder);

                if (!shownInfo) {
                    const playAlongNames = players.filter(player => player.playedAlongCorrectly).map(player => formatPlayerName(player.name));

                    if (player.playedAlongCorrectly) {
                        return { title: "You got it!", detail: "Worth nothing but pride" };
                    }

                    if (playAlongNames.length) {
                        return { title: `${playAlongNames.join(", ")} got it too`, detail: "Just for pride", tone: "neutral" };
                    }

                    // nobody was right at first, but then a ruling got overturned
                    const rightPlayer = players.find(player => getDecision(player)?.decision === TriviaClueDecision.Correct);

                    if (rightPlayer && !isAllPlay) {
                        return rightPlayer === player
                            ? { title: "You were right!", tone: "correct" }
                            : { title: `${formatPlayerName(rightPlayer.name)} got it!`, player: rightPlayer, tone: "neutral" };
                    }

                    const didAnyoneAnswer = players.some(getDecision);

                    if (triviaClue?.bonus === TriviaClueBonus.AllWager && !didAnyoneAnswer) {
                        return { title: "No wagers this time", detail: "Nobody finished above $0" };
                    }

                    return { title: isAllPlay ? allPlaySummary : didAnyoneAnswer ? "Nobody got it" : "No one buzzed in", tone: "neutral" };
                }

                // a big splash of color always means that something happened to you
                switch (shownInfo.decision) {
                    case TriviaClueDecision.Correct:
                        if (!isOwnDecision && spotlightResponder) {
                            return getRuledStatus(spotlightResponder, true, shownInfo.clueValue);
                        }

                        return { title: "Correct!", change: shownInfo.clueValue, detail: isAllPlay ? allPlaySummary : undefined, tone: "correct" };
                    case TriviaClueDecision.Incorrect:
                        // a wrong answer doesn't always cost anything
                        if (!isOwnDecision && spotlightResponder) {
                            return getRuledStatus(spotlightResponder, false, shownInfo.clueValue);
                        }

                        return {
                            title: "Not quite",
                            detail: isAllPlay ? `No money lost. ${allPlaySummary}` : undefined,
                            change: -shownInfo.clueValue,
                            tone: "incorrect"
                        };
                    default:
                        return isOwnDecision || !spotlightResponder
                            ? { title: "Be more specific", detail: "Get ready to answer again" }
                            : getAnsweringStatus(spotlightResponder, hasBigScreen);
                }
            }
            case SessionState.GameOver: {
                const scores = players.map(player => player.score);
                const place = getPlace(player.score, scores);

                if (isAlone) {
                    return { title: "Game over!" };
                }

                const isTied = scores.filter(score => score === player.score).length > 1;

                if (place === 1) {
                    return { title: isTied ? "It's a tie for first!" : "You won!", player, detail: formatDollarValueString(player.score), tone: "correct" };
                }

                return { title: `You finished ${formatOrdinal(place)}`, detail: `with ${formatDollarValueString(player.score)}` };
            }
            default:
                return { title: "" };
        }
    };

    const playAgainButton = (
        <Button onClick={() => socket.emit(isPhoneHost ? HostSocket.PlayAgain : PlayerSocket.PlayAgain)} className={"primary-button"}>
            Play again
        </Button>
    );

    // the same places as the buzzer screen: the clue, everyone's scores, and then what's going on. so nothing moves from one moment to the next
    if (!isLobby) {
        return (
            <Flex className={"buzzer-screen"}>
                {isBonus ? (
                    <PlayerBonusCard announcement={announcement} />
                ) : hasClue && !isGameOver ? (
                    <PlayerClue isLarge />
                ) : readingCategory ? (
                    <PlayerCategoryCard label={"The category is"} name={readingCategory.name} />
                ) : isGameOver && isAlone ? (
                    <PlayerCategoryCard label={"You finished with"} name={formatDollarValueString(player.score)} />
                ) : (
                    <Box className={"live-scoreboard"}>
                        {!isAlone && <PlayerScoreboard maxLivePlayers={isGameOver ? undefined : MAX_LIVE_SCOREBOARD_PLAYERS} />}
                    </Box>
                )}

                {hasClue && !isGameOver && <PlayerScoreTiles isChangeInStatus />}

                <Box className={"buzzer-space message-space"}>
                    <PlayerStatus status={getStatus()} variant={"panel"}>
                        {/* this comes first, so that the other button knows to leave room for it */}
                        {isSolo && !isGameOver && <SkipButton />}
                        {openVoteID ? <RulingVote playerID={openVoteID} showName showVotes isAsked /> : <PlayerDecisions />}

                        {isGameOver && (
                            <Box className={"game-over-actions"}>
                                {isSolo && playAgainButton}
                                {!canPlayAgain && (
                                    <Text className={"muted-text"}>
                                        {hasBigScreen && gameStarter ? formatPlayerName(gameStarter.name) : "The host"} can start another game
                                    </Text>
                                )}

                                {/* leaving is always last, just like on the big screen. there's nothing left to lose, so it doesn't have to ask */}
                                <Box className={"button-row"}>
                                    {/* everyone else goes back to the lobby first, which already has all of this */}
                                    {isSolo && (
                                        <Button onClick={() => setSettingUpSolo(true)} className={"secondary-button"}>
                                            Change game
                                        </Button>
                                    )}
                                    {!isSolo && canPlayAgain && playAgainButton}
                                    <Button onClick={() => emitLeaveSession(!isSolo)} className={"secondary-button"}>
                                        Leave game
                                    </Button>
                                </Box>
                            </Box>
                        )}
                    </PlayerStatus>
                </Box>
            </Flex>
        );
    }

    return (
        <Flex className={"buzzer-screen"}>
            <Box className={"idle-screen centered"}>
                <Heading fontSize={"var(--text-huge)"} className={"logo-text"}>
                    Clues!
                </Heading>

                <PlayerStatus status={getStatus()} />

                {promptStartGame && (
                    <Button onClick={emitStartGame} isLoading={isLoading} loadingText={"Starting"} className={"primary-button"}>
                        Start game
                    </Button>
                )}

                <SignatureButton onClick={onEditSignature} />

                {isMobile && !canKeepScreenAwake && (
                    <Text className={"muted-text"} fontSize={"var(--text-small)"}>
                        Turn off auto-lock in your phone's settings so it stays awake
                    </Text>
                )}

                <Text className={"muted-text"} marginTop={"auto"}>
                    Try your buzzer and watch the TV
                </Text>
            </Box>

            {/* right where it's going to be for the entire game */}
            <Box className={"buzzer-space"}>
                <PlayerPracticeBuzzer />
            </Box>
        </Flex>
    );
}
