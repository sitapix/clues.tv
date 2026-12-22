
import { Box, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { getSortedSessionPlayerIDs, LeaderboardType, SessionState, SocketID } from "jparty-shared";
import { useContext, useRef } from "react";
import { PiCrownSimpleFill } from "react-icons/pi";

import { LayoutContext } from "../common/Layout";
import Signature from "../common/Signature";
import { formatDollarValueString, formatPlayerName, getScoreFontSize } from "../../misc/client-utils";

const LEADERBOARD_SPOT_LABELS: Record<LeaderboardType, string> = {
    [LeaderboardType.AllTime]: "on the all time leaderboard",
    [LeaderboardType.Monthly]: "on the monthly leaderboard",
    [LeaderboardType.Weekly]: "on the weekly leaderboard"
};

const NUM_PODIUM_PLAYERS = 3;

export default function HostScoreboard() {
    const context = useContext(LayoutContext);

    const frozenSessionPlayersRef = useRef(context.sessionPlayers);
    if (context.sessionState === SessionState.GameOver) {
        frozenSessionPlayersRef.current = context.sessionPlayers;
    }

    const sessionPlayers = frozenSessionPlayersRef.current;

    const sortedPlayerIDs = getSortedSessionPlayerIDs(sessionPlayers);
    const remainingPlayerIDs = sortedPlayerIDs.slice(NUM_PODIUM_PLAYERS);

    return (
        <Stack direction={"column"} gap={"1em"} width={"fit-content"} marginLeft={"auto"} marginRight={"auto"}>
            {sortedPlayerIDs.slice(0, NUM_PODIUM_PLAYERS).map((playerID: SocketID, index: number) => {
                const player = sessionPlayers[playerID];
                const isEvenPlayerIndex = index % 2 == 0;

                return (
                    <Stack key={player.clientID} className={`scoreboard-player-box ${isEvenPlayerIndex ? "even" : "odd"}`} direction={"row"}>
                        {/* signature */}
                        <Box className={"child-box"} marginRight={"0.5em"} height={"7em"} width={"10.5em"} flexShrink={0} display={"flex"} justifyContent={"center"} alignItems={"center"}>
                            <Signature player={player} />
                        </Box>

                        {/* name and score */}
                        <Box className={"child-box"} minWidth={"15vw"} height={"7em"} paddingLeft={"0.5em"} flexGrow={1}>
                            <Stack direction={"column"} paddingRight={"1em"} overflow={"hidden"}>
                                <Box textAlign={"left"} whiteSpace={"nowrap"}>
                                    <Stack direction={"row"} gap={"0.2em"} fontSize={"1.5em"}>
                                        <Box position={"relative"} top={"0.35em"}>
                                            {(index === 0 && player.score > 0) && <PiCrownSimpleFill style={{ display: "block" }} />}
                                        </Box>
                                        <b>{formatPlayerName(player.name)}</b>
                                        {player.claimedLeaderboardSpot && (
                                            <Text fontSize={"0.8em"} alignSelf={"center"}>
                                                <i>(#{player.claimedLeaderboardSpot.spot} {LEADERBOARD_SPOT_LABELS[player.claimedLeaderboardSpot.type]})</i>
                                            </Text>
                                        )}
                                    </Stack>
                                </Box>

                                <Box textAlign={"left"} whiteSpace={"nowrap"}>
                                    <Text fontSize={getScoreFontSize(player.score, 4)} position={"relative"} bottom={"0.3em"}>
                                        <i>{formatDollarValueString(player.score)}</i>
                                    </Text>
                                </Box>
                            </Stack>
                        </Box>
                    </Stack>
                );
            })}

            {/* everyone gets to see how they did, even if they didn't make the podium */}
            {(remainingPlayerIDs.length > 0) && (
                <SimpleGrid columns={2} spacingX={"2em"} textAlign={"left"}>
                    {remainingPlayerIDs.map((playerID: SocketID, index: number) => (
                        <Text key={sessionPlayers[playerID].clientID}>
                            {NUM_PODIUM_PLAYERS + index + 1}. <b>{formatPlayerName(sessionPlayers[playerID].name)}</b> <i>{formatDollarValueString(sessionPlayers[playerID].score)}</i>
                        </Text>
                    ))}
                </SimpleGrid>
            )}
        </Stack>
    );
}