import { Box, Button, Flex, Input, Text } from "@chakra-ui/react";
import {
    canHostOverturnDecision,
    HostSocket,
    MAX_SCORE_ADJUSTMENT,
    type Player,
    SessionState,
    type SocketID,
    TriviaClueBonus,
    TriviaClueDecision,
    type TriviaClueDecisionInfo
} from "clues-shared";
import { useState } from "react";

import Signature from "../common/Signature";
import { formatDollarValueString, formatPlayerName } from "../../misc/client-utils";
import { NO_AUTOFILL } from "../../misc/no-autofill";
import { socket } from "../../misc/socket";
import { useSession } from "../../session/session-context";

const DEFAULT_SCORE_ADJUSTMENT = "200";

// the host has the last word on every score, no matter what the judge or the players think
function ScoreFixer({ playerID, player }: { playerID: SocketID; player: Player }) {
    const context = useSession();
    const [amountText, setAmountText] = useState(DEFAULT_SCORE_ADJUSTMENT);

    const amount = parseInt(amountText, 10);
    const isAmountInvalid = !(amount > 0 && amount <= MAX_SCORE_ADJUSTMENT);

    const name = formatPlayerName(player.name);
    const { clueDecisionInfo, previousClueDecisionInfo } = player;

    // don't spoil a decision that the big screen hasn't revealed yet
    const isRevealed = context.sessionState !== SessionState.WaitingForClueDecision || clueDecisionInfo?.clue.bonus === TriviaClueBonus.AllWager;

    // the next clue might've already started by the time that anyone complains about the last one
    const infos = [isRevealed && clueDecisionInfo, previousClueDecisionInfo].filter(
        info => !!info && canHostOverturnDecision(info)
    ) as TriviaClueDecisionInfo[];

    return (
        <Box className={"score-fixer"}>
            {infos.map(info => (
                <Flex key={info.clue.id} className={"score-fixer-row"}>
                    <Box flex={1} minWidth={0} overflowWrap={"anywhere"}>
                        <Text>
                            {info === previousClueDecisionInfo && "Earlier: "}
                            {info.response ? `Said "${info.response}"` : "Didn't answer"}, ruled <b>{info.decision}</b>
                        </Text>
                        {/* it's still a secret if someone else might get to answer */}
                        {info.clue.answer && (
                            <Text>
                                Correct answer: <b>{info.clue.answer}</b>
                            </Text>
                        )}
                    </Box>
                    <Button
                        onClick={() => socket.emit(HostSocket.OverturnRuling, playerID, info.clue.id)}
                        className={"primary-button"}
                        size={"sm"}
                        flexShrink={0}
                        aria-label={`Rule ${name}'s ${info === previousClueDecisionInfo ? "earlier" : "last"} answer ${info.decision === TriviaClueDecision.Correct ? "incorrect" : "correct"}`}
                    >
                        {info.decision === TriviaClueDecision.Correct ? "Make it incorrect" : "Make it correct"}
                    </Button>
                </Flex>
            ))}

            <Flex className={"score-fixer-row"}>
                <Text flex={1}>Change their score by</Text>
                <Button
                    onClick={() => socket.emit(HostSocket.AdjustScore, playerID, -amount)}
                    isDisabled={isAmountInvalid}
                    className={"secondary-button"}
                    size={"sm"}
                    aria-label={`Take ${formatDollarValueString(amount || 0)} away from ${name}`}
                >
                    Take away
                </Button>
                <Input
                    {...NO_AUTOFILL}
                    value={amountText}
                    onChange={e => setAmountText(e.target.value.replace(/\D/g, ""))}
                    aria-label={"Dollars"}
                    inputMode={"numeric"}
                    maxLength={7}
                    size={"sm"}
                    width={"6em"}
                    textAlign={"center"}
                />
                <Button
                    onClick={() => socket.emit(HostSocket.AdjustScore, playerID, amount)}
                    isDisabled={isAmountInvalid}
                    className={"secondary-button"}
                    size={"sm"}
                    aria-label={`Give ${formatDollarValueString(amount || 0)} to ${name}`}
                >
                    Give
                </Button>
            </Flex>
        </Box>
    );
}

export default function HostPlayers() {
    const context = useSession();
    const [removingPlayerID, setRemovingPlayerID] = useState<SocketID | undefined>();
    // a player's socket ID changes when they reconnect, but this doesn't
    const [fixingClientID, setFixingClientID] = useState<string | undefined>();

    const isLobby = context.sessionState === SessionState.Lobby;
    const isInGame = !isLobby && context.sessionState !== SessionState.GameOver;
    // sorted by name instead of score. otherwise, fixing a score could move someone else under the cursor
    const players = Object.entries(context.sessionPlayers).sort(([_a, a], [_b, b]) => a.name.localeCompare(b.name));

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
                const isFixing = !isLobby && !context.isSpectator && !player.removed && !isRemoving && player.clientID === fixingClientID;

                return (
                    <Box key={player.clientID} className={"host-player"}>
                        <Flex alignItems={"center"} gap={"0.75em"}>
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
                                        : `${player.removed ? "Kicked" : player.botLevel ? "Bot" : player.connected ? "Here" : "Away"}${isLobby ? "" : `, ${formatDollarValueString(player.score)}`}`}
                                </Text>
                            </Box>

                            {!context.isSpectator &&
                                !player.removed &&
                                (isRemoving ? (
                                    <Flex gap={"0.5em"}>
                                        <Button onClick={() => setRemovingPlayerID(undefined)} className={"secondary-button"} size={"sm"}>
                                            Cancel
                                        </Button>
                                        <Button onClick={() => emitRemovePlayer(playerID)} className={"danger-button"} size={"sm"}>
                                            Kick
                                        </Button>
                                    </Flex>
                                ) : (
                                    <Flex gap={"0.5em"}>
                                        {!isLobby && (
                                            <Button
                                                onClick={() => setFixingClientID(isFixing ? undefined : player.clientID)}
                                                className={"secondary-button"}
                                                size={"sm"}
                                                aria-expanded={isFixing}
                                                aria-label={`Fix ${formatPlayerName(player.name)}'s score`}
                                            >
                                                {isFixing ? "Done" : "Fix score"}
                                            </Button>
                                        )}
                                        <Button
                                            onClick={() => setRemovingPlayerID(playerID)}
                                            className={"secondary-button"}
                                            size={"sm"}
                                            aria-label={`Kick ${formatPlayerName(player.name)}`}
                                        >
                                            Kick
                                        </Button>
                                    </Flex>
                                ))}
                        </Flex>

                        {isFixing && <ScoreFixer playerID={playerID} player={player} />}
                    </Box>
                );
            })}
        </Box>
    );
}
