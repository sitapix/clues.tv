import { Box, Button, Flex, Text } from "@chakra-ui/react";
import { getSortedSessionPlayers, HostSocket, SessionState, type SocketID } from "jparty-shared";
import { useState } from "react";

import Signature from "../common/Signature";
import { formatDollarValueString, formatPlayerName } from "../../misc/client-utils";
import { socket } from "../../misc/socket";
import { useSession } from "../../session/session-context";

export default function HostPlayers() {
    const context = useSession();
    const [removingPlayerID, setRemovingPlayerID] = useState<SocketID | undefined>();

    const isInGame = context.sessionState !== SessionState.Lobby && context.sessionState !== SessionState.GameOver;
    const players = getSortedSessionPlayers(context.sessionPlayers);

    const emitRemovePlayer = (playerID: SocketID) => {
        socket.emit(HostSocket.RemovePlayer, playerID);
        setRemovingPlayerID(undefined);
    };

    if (!players.length) {
        return <Text className={"muted-text"}>Nobody's here yet</Text>;
    }

    return (
        <Box id={"host-players"}>
            {players.map(([playerID, player]) => {
                const isRemoving = playerID === removingPlayerID;

                return (
                    <Flex key={player.clientID} className={"host-player"}>
                        <Box className={"signature-tile"}>
                            <Signature player={player} />
                        </Box>

                        <Box flex={1} minWidth={0} textAlign={"left"}>
                            <Text className={"setting-name"} noOfLines={1}>
                                {formatPlayerName(player.name)}
                            </Text>
                            <Text className={"setting-description"}>
                                {isRemoving
                                    ? `They can't rejoin this game${isInGame ? ". Their score stays up" : ""}`
                                    : `${player.removed ? "Removed" : player.connected ? "Here" : "Away"}${isInGame ? `, ${formatDollarValueString(player.score)}` : ""}`}
                            </Text>
                        </Box>

                        {!context.isSpectator &&
                            !player.removed &&
                            (isRemoving ? (
                                <Flex gap={"0.5em"}>
                                    <Button onClick={() => setRemovingPlayerID(undefined)} className={"secondary-button"} size={"sm"}>
                                        Keep
                                    </Button>
                                    <Button onClick={() => emitRemovePlayer(playerID)} className={"danger-button"} size={"sm"}>
                                        Remove
                                    </Button>
                                </Flex>
                            ) : (
                                <Button
                                    onClick={() => setRemovingPlayerID(playerID)}
                                    className={"secondary-button"}
                                    size={"sm"}
                                    aria-label={`Remove ${formatPlayerName(player.name)}`}
                                >
                                    Remove
                                </Button>
                            ))}
                    </Flex>
                );
            })}
        </Box>
    );
}
