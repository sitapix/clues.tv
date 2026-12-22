import { Box, Flex } from "@chakra-ui/react";
import { getSortedSessionPlayerIDs } from "jparty-shared";

import { formatDollarValueString, formatPlayerName } from "../../misc/client-utils";
import { useSession } from "../../session/session-context";

// a small version of the scoreboard that fits underneath whatever a player is being asked to do
export default function PlayerScoreStrip() {
    const context = useSession();
    const playerIDs = getSortedSessionPlayerIDs(context.sessionPlayers);

    if (playerIDs.length <= 1) {
        return null;
    }

    return (
        <Flex id={"player-score-strip"} role={"group"} aria-label={"Scoreboard"}>
            {playerIDs.map(playerID => {
                const player = context.sessionPlayers[playerID];

                return (
                    <Box key={player.clientID} className={`score-chip ${(playerID === context.ownPlayerID) ? "you" : ""}`} opacity={player.connected ? 1 : 0.5}>
                        <span className={"score-chip-name"}>{(playerID === context.ownPlayerID) ? "You" : formatPlayerName(player.name)}</span> <span className={"score-text"}>{formatDollarValueString(player.score)}</span>
                    </Box>
                );
            })}
        </Flex>
    );
}
