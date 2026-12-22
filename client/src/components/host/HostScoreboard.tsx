import { Box, Flex, Text } from "@chakra-ui/react";
import { getSortedSessionPlayers, LeaderboardType, type Player, type SessionPlayers } from "jparty-shared";

import Signature from "../common/Signature";
import { formatDollarValueString, formatOrdinal, formatPlayerName, getPlace, getScoreFontSize } from "../../misc/client-utils";

import "../../style/components/HostScoreboard.css";

const LEADERBOARD_SPOT_LABELS: Record<LeaderboardType, string> = {
    [LeaderboardType.AllTime]: "all time",
    [LeaderboardType.Monthly]: "this month",
    [LeaderboardType.Weekly]: "this week"
};

const NUM_PODIUM_PLAYERS = 3;

interface PodiumProps {
    player: Player;
    place: number;
    // the winner shows up last
    index: number;
}

// the screens on the front of a contestant's podium: their score, and their name the way that they wrote it
function Podium({ player, place, index }: PodiumProps) {
    return (
        <Box className={`podium ${place === 1 ? "winner" : ""}`} style={{ animationDelay: `${(NUM_PODIUM_PLAYERS - 1 - index) * 0.25}s` }}>
            <Box className={"podium-front"}>
                <Flex className={`podium-screen podium-score score-text ${player.score < 0 ? "negative" : ""}`}>
                    <span style={{ fontSize: getScoreFontSize(player.score, 1) }}>{formatDollarValueString(player.score)}</span>
                </Flex>
                <Box className={"podium-screen podium-signature"}>
                    <Signature player={player} />
                </Box>
            </Box>

            <Text className={"podium-name"}>
                {formatOrdinal(place)} · {formatPlayerName(player.name)}
            </Text>
            {player.claimedLeaderboardSpot && (
                <Text className={"podium-leaderboard-spot"}>
                    #{player.claimedLeaderboardSpot.spot} {LEADERBOARD_SPOT_LABELS[player.claimedLeaderboardSpot.type]}
                </Text>
            )}
        </Box>
    );
}

export default function HostScoreboard({ sessionPlayers }: { sessionPlayers: SessionPlayers }) {
    const players = getSortedSessionPlayers(sessionPlayers).map(([_, player]) => player);
    const scores = players.map(player => player.score);

    const podiums = players
        .slice(0, NUM_PODIUM_PLAYERS)
        .map((player, index) => <Podium key={player.clientID} player={player} place={getPlace(player.score, scores)} index={index} />);

    // the winner stands in the middle
    if (podiums.length === NUM_PODIUM_PLAYERS) {
        podiums.unshift(...podiums.splice(1, 1));
    }

    const remainingPlayers = players.slice(NUM_PODIUM_PLAYERS);

    return (
        <>
            <Flex id={"podiums"}>{podiums}</Flex>

            {/* everyone gets to see how they did, even if they didn't make the podium */}
            {remainingPlayers.length > 0 && (
                <Flex id={"remaining-players"}>
                    {remainingPlayers.map(player => (
                        <Text key={player.clientID}>
                            {formatOrdinal(getPlace(player.score, scores))} · <b>{formatPlayerName(player.name)}</b>{" "}
                            <span className={"score-text"}>{formatDollarValueString(player.score)}</span>
                        </Text>
                    ))}
                </Flex>
            )}
        </>
    );
}
