import { Box, Button, Flex, Heading, Text, useDisclosure } from "@chakra-ui/react";
import { BotLevel, HostSocket, MAX_BOTS, PlayerSocket } from "clues-shared";
import { useState } from "react";
import { FaTimes } from "react-icons/fa";

import PhoneInvite, { PhoneGameCode } from "./PhoneInvite";
import PlayerSheet from "./PlayerSheet";
import SignatureButton from "./SignatureButton";
import FitScreen from "../common/FitScreen";
import Signature from "../common/Signature";
import { formatPlayerName } from "../../misc/client-utils";
import { GAME_PRESETS } from "../../misc/game-presets";
import { socket } from "../../misc/socket";
import { useSession } from "../../session/session-context";
import { retryGamePreview, selectClueYearRange, selectGameSettingsPreset } from "../../session/session-store";
import { ChoiceButton, ClueYearSlider } from "../host/HostControls";

import "../../style/components/PhoneLobby.css";

const BOT_LEVELS = [
    { level: BotLevel.Easy, name: "Easy" },
    { level: BotLevel.Medium, name: "Medium" },
    { level: BotLevel.Hard, name: "Hard" }
];

interface PhoneLobbyProps {
    onEditSignature: () => void;
}

// the lobby of a game without a big screen. everyone can see who's here and invite someone else, and the host gets to decide the rest
export default function PhoneLobby({ onEditSignature }: PhoneLobbyProps) {
    const context = useSession();
    const { isOpen, onOpen, onClose } = useDisclosure();
    const [isStarting, setIsStarting] = useState(false);
    // a player's socket ID changes when they reconnect, but this doesn't
    const [removingClientID, setRemovingClientID] = useState<string | undefined>();

    const { isPhoneHost, sessionPlayers, ownPlayerID, gameSettingsPreset, minClueYear, maxClueYear, gamePreviewCategoryNames } = context;

    const players = Object.entries(sessionPlayers);
    const numBots = players.filter(([_, { botLevel }]) => botLevel).length;
    const isAlone = players.length === 1;

    // the server already looked for clues, and couldn't find enough of them
    const isMissingClues = gamePreviewCategoryNames?.length === 0;

    // they might've left before we made up our mind
    const [removingPlayerID, removingPlayer] = players.find(([_, { clientID }]) => clientID === removingClientID) ?? [];
    const stopRemoving = () => setRemovingClientID(undefined);

    const emitRemovePlayer = (playerID: string | undefined) => {
        if (playerID) {
            socket.emit(HostSocket.RemovePlayer, playerID);
        }

        stopRemoving();
    };

    const emitStartGame = () => {
        setIsStarting(true);
        socket.emit(PlayerSocket.StartGame, () => setIsStarting(false));
    };

    return (
        <Flex className={"phone-lobby"}>
            {/* who's here, and how to get someone else in here */}
            <Flex className={"phone-lobby-column"}>
                {isAlone ? (
                    <PhoneInvite isInLobby />
                ) : (
                    <>
                        <PhoneGameCode />
                        <Button onClick={onOpen} className={"secondary-button"} flexShrink={0}>
                            Invite friends
                        </Button>
                    </>
                )}

                {/* there's no need for a list of just themselves */}
                <Box hidden={isAlone}>
                    <Heading as={"h2"} className={"phone-lobby-heading setting-name"} fontSize={"1em"}>
                        Players ({players.length})
                    </Heading>
                    <Box as={"ul"} className={"phone-lobby-players"}>
                        {players.map(([playerID, player]) => (
                            <Flex as={"li"} key={playerID} className={"phone-lobby-player"} opacity={player.connected ? 1 : 0.5}>
                                <Box className={"phone-lobby-signature signature-tile"}>
                                    <Signature player={player} />
                                </Box>
                                <Text flex={1} minWidth={0} overflowWrap={"anywhere"}>
                                    <b>{formatPlayerName(player.name)}</b>
                                    {playerID === ownPlayerID ? " (you)" : player.botLevel ? " (bot)" : player.connected ? "" : " (away)"}
                                </Text>
                                {isPhoneHost && playerID !== ownPlayerID && (
                                    <button
                                        type={"button"}
                                        className={"phone-lobby-remove"}
                                        aria-label={`Kick ${formatPlayerName(player.name)}`}
                                        // a bot is easy to add again, but a friend couldn't come back
                                        onClick={() => (player.botLevel ? emitRemovePlayer(playerID) : setRemovingClientID(player.clientID))}
                                    >
                                        <FaTimes />
                                    </button>
                                )}
                            </Flex>
                        ))}
                    </Box>
                </Box>
            </Flex>

            {/* what there is to do about it */}
            <Flex className={"phone-lobby-column"}>
                {isPhoneHost && (
                    <>
                        {/* with this many players, there are better things to do with the space */}
                        {numBots < MAX_BOTS && (
                            <Box role={"group"} aria-label={"Add a bot"}>
                                <Text className={"setting-name"} marginBottom={"var(--space-together)"}>
                                    Add a bot
                                </Text>
                                <Flex className={"choices"}>
                                    {BOT_LEVELS.map(({ level, name }) => (
                                        <ChoiceButton key={level} onClick={() => socket.emit(HostSocket.AddBot, level)}>
                                            {name}
                                        </ChoiceButton>
                                    ))}
                                </Flex>
                            </Box>
                        )}

                        <Box role={"group"} aria-label={"Game"}>
                            <Text className={"setting-name"} marginBottom={"var(--space-together)"}>
                                Game
                            </Text>
                            <Flex className={"choices"}>
                                {GAME_PRESETS.map(({ preset, name, description }) => (
                                    <ChoiceButton key={preset} isSelected={gameSettingsPreset === preset} onClick={() => selectGameSettingsPreset(preset)}>
                                        {name}
                                        <span className={"choice-description"}>{description}</span>
                                    </ChoiceButton>
                                ))}
                            </Flex>

                            <Box marginTop={"var(--space-between)"}>
                                <ClueYearSlider minClueYear={minClueYear} maxClueYear={maxClueYear} onChangeEnd={selectClueYearRange} />
                            </Box>
                        </Box>

                        {isMissingClues && (
                            <Box role={"alert"}>
                                <Text className={"error-text"} marginBottom={"var(--space-together)"}>
                                    Couldn't find enough clues. Try again, or use a wider range of years
                                </Text>
                                <Button onClick={retryGamePreview} className={"secondary-button"}>
                                    Try again
                                </Button>
                            </Box>
                        )}
                    </>
                )}

                {!isPhoneHost && <Text role={"status"}>You're in! Waiting for the host to start</Text>}

                {/* next to each other, because the host's phone barely has room for everything else */}
                <Flex className={"phone-lobby-actions stays-on-screen"}>
                    <SignatureButton onClick={onEditSignature} size={"short"} />

                    {isPhoneHost && (
                        <Button onClick={emitStartGame} isLoading={isStarting} loadingText={"Starting"} className={"primary-button"} flex={1}>
                            Start game
                        </Button>
                    )}
                </Flex>
            </Flex>

            <PlayerSheet
                label={"Invite friends"}
                isOpen={isOpen}
                onClose={onClose}
                header={
                    <Heading as={"h2"} className={"title-text"} fontSize={"var(--text-title)"}>
                        Invite friends
                    </Heading>
                }
            >
                <Box className={"player-sheet-body"}>
                    <FitScreen>
                        <PhoneInvite />
                    </FitScreen>
                </Box>
            </PlayerSheet>

            <PlayerSheet
                label={"Kick a player"}
                isOpen={!!removingPlayer}
                onClose={stopRemoving}
                header={
                    <Heading as={"h2"} className={"title-text"} fontSize={"var(--text-title)"} overflowWrap={"anywhere"}>
                        Kick {formatPlayerName(removingPlayer?.name ?? "")}?
                    </Heading>
                }
            >
                <Flex className={"player-sheet-body"} direction={"column"} justifyContent={"flex-start"} gap={"var(--space-together)"}>
                    <Text marginBottom={"var(--space-together)"}>They can't rejoin this game</Text>
                    <Button onClick={stopRemoving} className={"primary-button"} flexShrink={0}>
                        Cancel
                    </Button>
                    <Button onClick={() => emitRemovePlayer(removingPlayerID)} className={"danger-button"} flexShrink={0}>
                        Kick
                    </Button>
                </Flex>
            </PlayerSheet>
        </Flex>
    );
}
