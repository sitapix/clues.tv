import { Box, Flex, Text } from "@chakra-ui/react";
import type { Player } from "jparty-shared";

import Signature from "../common/Signature";
import { formatDollarValueString, formatOrdinal, getPlace } from "../../misc/client-utils";
import { useSession } from "../../session/session-context";

interface PlayerHeaderProps {
    player: Player;
    hidePlace?: boolean;
}

// a player should never have to go looking for how they're doing
export default function PlayerHeader({ player, hidePlace }: PlayerHeaderProps) {
    const context = useSession();

    const scores = Object.values(context.sessionPlayers).map(sessionPlayer => sessionPlayer.score);
    const place = getPlace(player.score, scores);
    const isTied = scores.filter(score => score === player.score).length > 1;

    return (
        <Flex id={"player-header"}>
            {/* the timer covers this up while the clock is running */}
            <Box id={"player-header-signature"} className={"signature-tile"}>
                <Signature player={player} />
            </Box>

            <Box textAlign={"left"} lineHeight={1.15} whiteSpace={"nowrap"} aria-label={"Your score"} role={"group"}>
                <Text className={"score-text"} fontSize={"1.6em"}>
                    {formatDollarValueString(player.score)}
                </Text>
                {!hidePlace && scores.length > 1 && (
                    <Text className={"muted-text"} fontSize={"0.85em"}>
                        {isTied ? "Tied for " : ""}
                        {formatOrdinal(place)} of {scores.length}
                    </Text>
                )}
            </Box>
        </Flex>
    );
}
