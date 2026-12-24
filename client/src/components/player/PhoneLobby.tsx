import { Box, Button, Flex, Heading, Text, useDisclosure } from "@chakra-ui/react";
import { BotLevel, HostSocket, MAX_BOTS, type Player, PlayerSocket } from "clues-shared";
import { useState } from "react";
import { FaTimes } from "react-icons/fa";

import PhoneInvite, { PhoneGameCode } from "./PhoneInvite";
import PlayerSheet from "./PlayerSheet";
import FitScreen from "../common/FitScreen";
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
    player: Player;
    setIsEditingSignature: (isEditingSignature: boolean) => void;
}

// the lobby of a game without a big screen. everyone can see who's here and invite someone else, and the host gets to decide the rest
export default function PhoneLobby({ player, setIsEditingSignature }: PhoneLobbyProps) {
    const context = useSession();
    const { isOpen, onOpen, onClose } = useDisclosure();
    const [isStarting, setIsStarting] = useState(false);

    const { isPhoneHost, sessionPlayers, ownPlayerID, gameSettingsPreset, minClueYear, maxClueYear, gamePreviewCategoryNames } = context;

    const players = Object.entries(sessionPlayers);
    const numBots = players.filter(([_, { botLevel }]) => botLevel).length;
    const isAlone = players.length === 1;

    // the server already looked for clues, and couldn't find enough of them
    const isMissingClues = gamePreviewCategoryNames?.length === 0;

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
                    <Heading as={"h2"} className={"phone-lobby-heading"} fontSize={"1.2em"}>
                        Players ({players.length})
                    </Heading>
                    <Box as={"ul"} className={"phone-lobby-players"}>
                        {players.map(([playerID, { name, connected, botLevel }]) => (
                            <Flex as={"li"} key={playerID} className={"phone-lobby-player"} opacity={connected ? 1 : 0.5}>
                                <Text flex={1} minWidth={0} overflowWrap={"anywhere"}>
                                    <b>{formatPlayerName(name)}</b>
                                    {playerID === ownPlayerID ? " (you)" : botLevel ? " (bot)" : connected ? "" : " (away)"}
                                </Text>
                                {isPhoneHost && playerID !== ownPlayerID && (
                                    <button
                                        type={"button"}
                                        className={"phone-lobby-remove"}
                                        aria-label={`Remove ${formatPlayerName(name)}`}
                                        onClick={() => socket.emit(HostSocket.RemovePlayer, playerID)}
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
                        <Box role={"group"} aria-label={"Add a bot"}>
                            <Text className={"setting-name"} marginBottom={"0.4em"}>
                                {numBots < MAX_BOTS ? "Add a bot" : "No more bots"}
                            </Text>
                            <Flex className={"choices"}>
                                {BOT_LEVELS.map(({ level, name }) => (
                                    <ChoiceButton key={level} isDisabled={numBots >= MAX_BOTS} onClick={() => socket.emit(HostSocket.AddBot, level)}>
                                        {name}
                                    </ChoiceButton>
                                ))}
                            </Flex>
                        </Box>

                        <Box role={"group"} aria-label={"Game"}>
                            <Text className={"setting-name"} marginBottom={"0.4em"}>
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

                            <Box marginTop={"0.75em"}>
                                <ClueYearSlider minClueYear={minClueYear} maxClueYear={maxClueYear} onChangeEnd={selectClueYearRange} />
                            </Box>
                        </Box>

                        {isMissingClues && (
                            <Box role={"alert"}>
                                <Text className={"error-text"} marginBottom={"0.4em"}>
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
                <Flex className={"phone-lobby-actions"}>
                    <Button
                        onClick={() => setIsEditingSignature(true)}
                        className={"secondary-button"}
                        size={isPhoneHost ? "lg" : "md"}
                        flex={1}
                        whiteSpace={"normal"}
                    >
                        {player.signatureImageBase64 ? "Edit signature" : "Draw signature"}
                    </Button>

                    {isPhoneHost && (
                        <Button onClick={emitStartGame} isLoading={isStarting} loadingText={"Starting"} className={"primary-button"} size={"lg"} flex={1}>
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
                    <Heading as={"h2"} className={"title-text"} fontSize={"1.4em"}>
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
        </Flex>
    );
}
