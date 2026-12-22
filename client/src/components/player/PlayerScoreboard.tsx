import { Box, Flex, Heading, SimpleGrid, Text } from "@chakra-ui/react";
import { getSortedSessionPlayers, SessionState, TriviaClueBonus, TriviaClueDecision } from "jparty-shared";
import { PiCrownSimpleFill } from "react-icons/pi";

import Signature from "../common/Signature";
import { formatDollarValueString, formatPlayerName, getPlace, getScoreFontSize } from "../../misc/client-utils";
import { useSession } from "../../session/session-context";

import "../../style/components/PlayerScoreboard.css";

const ROW_HEIGHT_EM = 2.75;
const ROW_GAP_EM = 0.25;

// the scoreboard for a game with any more players than this only fits when there's nothing else to look at
export const MAX_COMPACT_SCOREBOARD_PLAYERS = 5;

export default function PlayerScoreboard() {
    const context = useSession();

    const sortedSessionPlayers = getSortedSessionPlayers(context.sessionPlayers);
    const numPlayers = sortedSessionPlayers.length;
    const scores = sortedSessionPlayers.map(([_, player]) => player.score);

    return (
        <>
            <Heading as={"h2"} className={"section-label"}>
                Scoreboard
            </Heading>

            <SimpleGrid gap={`${ROW_GAP_EM}em`} marginTop={"0.5em"}>
                {sortedSessionPlayers.map(([playerID, player], index) => {
                    const place = getPlace(player.score, scores);

                    // as the player scoreboard boxes animate, players with a higher score are rendered above those with a lower score
                    const zIndex = numPlayers - index;
                    const heightChange = `${player.positionChange * (ROW_HEIGHT_EM + ROW_GAP_EM)}em`;

                    // show where the money came from while everyone's looking at the decision
                    const info = player.clueDecisionInfo;
                    const showChange =
                        context.sessionState === SessionState.ReadingClueDecision &&
                        !!info &&
                        info.decision !== TriviaClueDecision.NeedsMoreDetail &&
                        // the final decisions are revealed one at a time
                        (info.clue.bonus !== TriviaClueBonus.AllWager || playerID === context.spotlightResponderID);
                    const isCorrect = info?.decision === TriviaClueDecision.Correct;

                    return (
                        <Flex
                            key={`${player.clientID}-${player.positionChange}`}
                            className={`player-scoreboard-box ${playerID === context.ownPlayerID ? "you" : ""}`}
                            style={{ "--height-change": heightChange } as React.CSSProperties}
                            height={`${ROW_HEIGHT_EM}em`}
                            zIndex={zIndex}
                            opacity={player.connected ? 1 : 0.5}
                        >
                            <Box className={"player-scoreboard-signature signature-tile"}>
                                <Signature player={player} />
                            </Box>

                            <Text className={"player-scoreboard-name"}>
                                {playerID === context.ownPlayerID ? `${formatPlayerName(player.name)} (you)` : formatPlayerName(player.name)}
                                {!player.connected && (player.removed ? " (removed)" : " (away)")}
                            </Text>

                            <Flex alignItems={"center"} gap={"0.4em"} flexShrink={0} whiteSpace={"nowrap"}>
                                {showChange && info && (
                                    <Text className={`score-change score-text ${isCorrect ? "correct" : "incorrect"}`}>
                                        {isCorrect ? "+" : ""}
                                        {formatDollarValueString(isCorrect ? info.clueValue : -info.clueValue)}
                                    </Text>
                                )}
                                {place === 1 && player.score > 0 && <PiCrownSimpleFill aria-label={"In the lead"} />}
                                <Text className={"score-text"} fontSize={getScoreFontSize(player.score, 1.25)}>
                                    {formatDollarValueString(player.score)}
                                </Text>
                            </Flex>
                        </Flex>
                    );
                })}
            </SimpleGrid>
        </>
    );
}
