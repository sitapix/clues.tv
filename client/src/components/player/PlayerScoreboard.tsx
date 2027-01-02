import { Box, Flex, Heading, SimpleGrid, Text } from "@chakra-ui/react";
import { getSortedSessionPlayers, type SocketID } from "clues-shared";
import { PiCrownSimpleFill } from "react-icons/pi";

import Signature from "../common/Signature";
import { formatDollarValueString, formatPlayerName, getPlace, getScoreFontSize } from "../../misc/client-utils";
import { useClueView, useSession } from "../../session/session-context";

import "../../style/components/PlayerScoreboard.css";

// a small phone has room for this many without having to shrink anything
export const MAX_LIVE_SCOREBOARD_PLAYERS = 8;

interface PlayerScoreboardProps {
    // the game is still going, so this says whose turn it is. it only has room for this many players. that always includes us, and whoever
    // everyone's waiting on
    maxLivePlayers?: number | undefined;
}

// how everyone is doing whenever there's nothing else to look at. otherwise, there's only room for PlayerScoreTiles
export default function PlayerScoreboard({ maxLivePlayers }: PlayerScoreboardProps) {
    const context = useSession();
    const { getActivity } = useClueView();
    const isLive = maxLivePlayers !== undefined;

    const sortedSessionPlayers = getSortedSessionPlayers(context.sessionPlayers);
    const mustShow = (playerID: SocketID) => playerID === context.ownPlayerID || !!getActivity(playerID);
    const numOthersShown = (maxLivePlayers ?? sortedSessionPlayers.length) - sortedSessionPlayers.filter(([playerID]) => mustShow(playerID)).length;
    const shownOthers = new Set(sortedSessionPlayers.filter(([playerID]) => !mustShow(playerID)).slice(0, Math.max(numOthersShown, 0)));
    const shownPlayers = sortedSessionPlayers.filter(entry => mustShow(entry[0]) || shownOthers.has(entry));
    const numPlayers = sortedSessionPlayers.length;
    const scores = sortedSessionPlayers.map(([_, player]) => player.score);

    return (
        <>
            <Heading as={"h2"} className={"section-label"}>
                Scoreboard
            </Heading>

            <SimpleGrid className={"player-scoreboard"} columns={1}>
                {shownPlayers.map(([playerID, player], index) => {
                    const activity = isLive && !context.pauseReason && getActivity(playerID);
                    const place = getPlace(player.score, scores);

                    // as the player scoreboard boxes animate, players with a higher score are rendered above those with a lower score
                    const zIndex = numPlayers - index;
                    // nobody trades places while they're only waiting
                    const positionChange = isLive ? 0 : player.positionChange;

                    return (
                        <Flex
                            key={`${player.clientID}-${positionChange}`}
                            className={`player-scoreboard-box ${playerID === context.ownPlayerID ? "you" : ""} ${activity ? "active" : ""}`}
                            style={{ "--position-change": positionChange } as React.CSSProperties}
                            zIndex={zIndex}
                            opacity={player.connected ? 1 : 0.5}
                        >
                            <Box className={"player-scoreboard-signature signature-tile"}>
                                <Signature player={player} />
                            </Box>

                            <Box className={"player-scoreboard-player"}>
                                <Text className={"player-scoreboard-name"}>
                                    {playerID === context.ownPlayerID ? `${formatPlayerName(player.name)} (you)` : formatPlayerName(player.name)}
                                    {!player.connected && (player.removed ? " (kicked)" : " (away)")}
                                </Text>
                                {activity && <span className={"player-scoreboard-activity"}>{activity}</span>}
                            </Box>

                            <Flex alignItems={"center"} gap={"var(--space-together)"} flexShrink={0} whiteSpace={"nowrap"}>
                                {place === 1 && player.score > 0 && <PiCrownSimpleFill aria-label={"In the lead"} />}
                                <Text
                                    className={`score-text ${player.score < 0 ? "in-debt" : ""}`}
                                    fontSize={`max(${getScoreFontSize(player.score, 1.2)}, var(--text-small))`}
                                >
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
