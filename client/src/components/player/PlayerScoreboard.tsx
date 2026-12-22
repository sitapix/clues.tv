import { Box, Flex, Heading, SimpleGrid, Text } from "@chakra-ui/react";
import { getSortedSessionPlayerIDs, SessionState, SocketID, TriviaClueBonus, TriviaClueDecision } from "jparty-shared";
import { useContext } from "react";
import { PiCrownSimpleFill } from "react-icons/pi";

import { LayoutContext } from "../common/Layout";
import Signature from "../common/Signature";
import { formatDollarValueString, formatPlayerName, getPlace, getScoreFontSize } from "../../misc/client-utils";
import { socket } from "../../misc/socket";

import "../../style/components/PlayerScoreboard.css";

const ROW_HEIGHT_EM = 2.75;
const ROW_GAP_EM = 0.25;
const MAX_SINGLE_COLUMN_LOBBY_PLAYERS = 4;

// the scoreboard for a game with any more players than this only fits when there's nothing else to look at
export const MAX_COMPACT_SCOREBOARD_PLAYERS = 5;

export default function PlayerScoreboard() {
    const context = useContext(LayoutContext);

    const sortedSessionPlayerIDs = getSortedSessionPlayerIDs(context.sessionPlayers);
    const numPlayers = sortedSessionPlayerIDs.length;
    const scores = sortedSessionPlayerIDs.map(playerID => context.sessionPlayers[playerID].score);
    const isLobby = context.sessionState === SessionState.Lobby;

    return (
        <>
            <Heading as={"h2"} className={"section-label"}>{isLobby ? "Players" : "Scoreboard"}</Heading>

            {/* there are no scores in the lobby, so there's room for two names next to each other */}
            <SimpleGrid columns={(isLobby && (numPlayers > MAX_SINGLE_COLUMN_LOBBY_PLAYERS)) ? 2 : 1} gap={`${ROW_GAP_EM}em`} marginTop={"0.5em"}>
                {sortedSessionPlayerIDs.map((playerID: SocketID, index: number) => {
                    const player = context.sessionPlayers[playerID];
                    const place = getPlace(player.score, scores);

                    // as the player scoreboard boxes animate, players with a higher score are rendered above those with a lower score
                    const zIndex = numPlayers - index;
                    const heightChange = `${player.positionChange * (ROW_HEIGHT_EM + ROW_GAP_EM)}em`;

                    // show where the money came from while everyone's looking at the decision
                    const info = player.clueDecisionInfo;
                    const showChange = (context.sessionState === SessionState.ReadingClueDecision) && !!info && (info.decision !== TriviaClueDecision.NeedsMoreDetail) &&
                        // the final decisions are revealed one at a time
                        ((info.clue.bonus !== TriviaClueBonus.AllWager) || (playerID === context.spotlightResponderID));
                    const isCorrect = info?.decision === TriviaClueDecision.Correct;

                    return (
                        <Flex key={`${player.clientID}-${player.positionChange}`}
                            className={`player-scoreboard-box ${(playerID === socket.id) ? "you" : ""}`} style={{ "--height-change": heightChange } as React.CSSProperties}
                            height={`${ROW_HEIGHT_EM}em`} zIndex={zIndex} opacity={player.connected ? 1 : 0.5}>

                            <Box className={"player-scoreboard-signature signature-tile"}>
                                <Signature player={player} />
                            </Box>

                            <Text className={"player-scoreboard-name"}>
                                {(playerID === socket.id) ? `${formatPlayerName(player.name)} (you)` : formatPlayerName(player.name)}{!player.connected && " (away)"}
                            </Text>

                            {!isLobby && (
                                <Flex alignItems={"center"} gap={"0.4em"} flexShrink={0} whiteSpace={"nowrap"}>
                                    {showChange && info && (
                                        <Text className={`score-change score-text ${isCorrect ? "correct" : "incorrect"}`}>
                                            {isCorrect ? "+" : ""}{formatDollarValueString(isCorrect ? info.clueValue : -info.clueValue)}
                                        </Text>
                                    )}
                                    {(place === 1) && (player.score > 0) && <PiCrownSimpleFill aria-label={"In the lead"} />}
                                    <Text className={"score-text"} fontSize={getScoreFontSize(player.score, 1.25)}>{formatDollarValueString(player.score)}</Text>
                                </Flex>
                            )}
                        </Flex>
                    );
                })}
            </SimpleGrid>
        </>
    );
}
