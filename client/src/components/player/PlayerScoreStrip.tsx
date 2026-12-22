import { Box, Flex } from "@chakra-ui/react";
import { getSortedSessionPlayerIDs } from "jparty-shared";
import { useContext } from "react";

import { LayoutContext } from "../common/Layout";
import { formatDollarValueString, formatPlayerName } from "../../misc/client-utils";
import { socket } from "../../misc/socket";

// a small version of the scoreboard that fits underneath whatever a player is being asked to do
export default function PlayerScoreStrip() {
    const context = useContext(LayoutContext);
    const playerIDs = getSortedSessionPlayerIDs(context.sessionPlayers);

    if (playerIDs.length <= 1) {
        return null;
    }

    return (
        <Flex id={"player-score-strip"} role={"group"} aria-label={"Scoreboard"}>
            {playerIDs.map(playerID => {
                const player = context.sessionPlayers[playerID];

                return (
                    <Box key={player.clientID} className={`score-chip ${(playerID === socket.id) ? "you" : ""}`} opacity={player.connected ? 1 : 0.5}>
                        <span className={"score-chip-name"}>{(playerID === socket.id) ? "You" : formatPlayerName(player.name)}</span> <span className={"score-text"}>{formatDollarValueString(player.score)}</span>
                    </Box>
                );
            })}
        </Flex>
    );
}
