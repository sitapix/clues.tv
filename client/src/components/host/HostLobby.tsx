import { CloseIcon, ExternalLinkIcon, RepeatIcon } from "@chakra-ui/icons";
import { Box, Button, Center, Flex, Heading, IconButton, Input, Link, Stack, Text } from "@chakra-ui/react";
import { BotLevel, getSortedSessionPlayers, HostServerSocket, HostSocket, MAX_BOTS, type Player, type SocketID, TriviaGameSettingsPreset } from "jparty-shared";
import { QRCodeSVG } from "qrcode.react";
import { type FormEvent, useEffect, useState } from "react";

import { ChoiceButton, ClueYearSlider } from "./HostControls";
import Signature from "../common/Signature";
import { formatPlayerName, getClientID } from "../../misc/client-utils";
import { emitLeaveSession } from "../../misc/leave-session";
import { socket } from "../../misc/socket";
import { LocalStorageKey, PATCH_NOTES_LINK } from "../../misc/ui-constants";
import { onServerEvent } from "../../session/server-events";
import { useSession } from "../../session/session-context";
import { selectClueYearRange, selectGameSettingsPreset, setSettingUpSolo, shuffleGamePreview } from "../../session/session-store";

import "../../style/components/HostLobby.css";

const BOT_LEVELS = [
    { level: BotLevel.Easy, name: "Easy", description: "Knows a few" },
    { level: BotLevel.Medium, name: "Medium", description: "Good at trivia" },
    { level: BotLevel.Hard, name: "Hard", description: "TV contestant" }
];

const START_GAME_TIMEOUT_MS = 30000;

// any more than this and they'll need to sit side by side
const MAX_SINGLE_COLUMN_PLAYERS = 5;

function JoinedPlayerBox(player: Player, numPracticeBuzzes = 0, onRemove?: () => void) {
    return (
        <Flex key={player.clientID} className={"lobby-player"} opacity={player.connected ? 1 : 0.5}>
            {/* a new key starts the animation over with every buzz */}
            {numPracticeBuzzes > 0 && <Box key={numPracticeBuzzes} className={"lobby-player-buzz"} />}
            <Box className={"signature-tile"}>
                <Signature player={player} />
            </Box>
            <Text className={"lobby-player-name"} noOfLines={2}>
                {formatPlayerName(player.name)}
                {player.botLevel && <span className={"lobby-bot-level"}>{BOT_LEVELS.find(({ level }) => level === player.botLevel)?.name} bot</span>}
            </Text>
            {/* bots don't mind, so there's no need to ask twice */}
            {player.botLevel && onRemove && (
                <IconButton
                    onClick={onRemove}
                    icon={<CloseIcon />}
                    className={"quiet-button"}
                    size={"xs"}
                    marginLeft={"auto"}
                    aria-label={`Remove ${formatPlayerName(player.name)}`}
                />
            )}
        </Flex>
    );
}

interface HostLobbyProps {
    openCustomGameMenu: () => void;
}

export default function HostLobby({ openCustomGameMenu }: HostLobbyProps) {
    const context = useSession();
    const { gameSettingsPreset, minClueYear, maxClueYear, gamePreviewCategoryNames } = context;
    const [isSpectateOpen, setIsSpectateOpen] = useState(false);
    const [spectateSessionName, setSpectateSessionName] = useState("");
    const [isStarting, setIsStarting] = useState(false);
    const [isConfirmingSwitch, setIsConfirmingSwitch] = useState(false);
    const [numPracticeBuzzes, setNumPracticeBuzzes] = useState<Record<SocketID, number>>({});

    useEffect(() => {
        const handlePracticeBuzz = (playerID: SocketID) => {
            setNumPracticeBuzzes(current => ({ ...current, [playerID]: (current[playerID] || 0) + 1 }));
        };

        return onServerEvent(HostServerSocket.PracticeBuzz, handlePracticeBuzz);
    }, []);

    // "localhost" only means something to this computer. everyone else needs its address on the local network
    const [joinOrigin, setJoinOrigin] = useState(window.location.origin);

    useEffect(() => {
        if (!["localhost", "127.0.0.1"].includes(window.location.hostname)) {
            return;
        }

        fetch("/api/lan-address")
            .then(response => response.json())
            .then(({ address }) => address && setJoinOrigin(`${window.location.protocol}//${address}:${window.location.port}`))
            .catch(() => {});
    }, []);

    const emitAttemptSpectate = (e: FormEvent) => {
        e.preventDefault();

        socket.emit(HostSocket.AttemptSpectate, spectateSessionName.trim(), getClientID());
        setSpectateSessionName("");
        setIsSpectateOpen(false);
    };

    const emitStartGame = () => {
        setIsStarting(true);
        socket.timeout(START_GAME_TIMEOUT_MS).emit(HostSocket.StartGame, () => setIsStarting(false));
    };

    const switchToPlayer = () => {
        localStorage.setItem(LocalStorageKey.IsPlayer, "true");
        emitLeaveSession(false);
    };

    const sortedSessionPlayers = getSortedSessionPlayers(context.sessionPlayers);

    const numPlayers = Object.values(context.sessionPlayers).filter(player => player.connected).length;

    const numBots = Object.values(context.sessionPlayers).filter(player => player.botLevel).length;
    const numPeople = Object.values(context.sessionPlayers).filter(player => player.connected && !player.botLevel).length;

    // leaving takes this game along with it, and everyone who already joined
    const endsGameForOthers = numPeople > 0 && !context.isSpectator;
    const isCustomGame = gameSettingsPreset === TriviaGameSettingsPreset.Custom;

    const ModeButton = (name: string, description: string, isSelected: boolean, onClick: () => void) => (
        <ChoiceButton isDisabled={context.isSpectator} isSelected={isSelected} onClick={onClick}>
            <b>{name}</b>
            <span className={"choice-description"}>{description}</span>
        </ChoiceButton>
    );

    const PresetButton = (preset: TriviaGameSettingsPreset, name: string, description: string) =>
        ModeButton(name, description, gameSettingsPreset === preset, () => selectGameSettingsPreset(preset));

    return (
        <Box id={"host-lobby"} className={"host-panel"}>
            <Box id={"lobby-header"}>
                <Heading className={"logo-text"} fontSize={"4.5em"}>
                    jparty!
                </Heading>
                <Text className={"title-text"} fontSize={"1.4em"}>
                    A free couch co-op Jeopardy! game
                </Text>
            </Box>

            <Box id={"lobby-columns"}>
                {/* how to join */}
                <Box id={"join-box"} className={"lobby-box"}>
                    <Heading className={"title-text"} fontSize={"1.75em"}>
                        Join on your phone
                    </Heading>
                    <Text className={"muted-text"}>Everyone plays on their own phone</Text>

                    <Box id={"qr-code-box"}>
                        <QRCodeSVG value={`${joinOrigin}/?join=${context.sessionName}`} marginSize={1} title={"Scan to join this game"} />
                    </Box>

                    <Text className={"muted-text"}>Scan with your camera, or go to</Text>
                    <Text fontSize={"1.25em"} fontWeight={"bold"}>
                        {joinOrigin.replace(/^https?:\/\//, "")}
                    </Text>
                    <Text className={"muted-text"} marginTop={"0.75em"}>
                        and enter
                    </Text>
                    <Text id={"lobby-game-code"}>{context.sessionName}</Text>
                </Box>

                {/* who's here */}
                <Box id={"joined-players-box"} className={"lobby-box"}>
                    <Heading className={"title-text"} fontSize={"1.75em"}>
                        {numPlayers ? `Players (${numPlayers})` : "Players"}
                    </Heading>
                    {numPeople > 0 && <Text className={"muted-text"}>Tap your buzzer to light up your name</Text>}

                    <Box id={"joined-players-list-box"} className={sortedSessionPlayers.length > MAX_SINGLE_COLUMN_PLAYERS ? "crowded" : ""}>
                        {sortedSessionPlayers.length ? (
                            sortedSessionPlayers.map(([playerID, player]) =>
                                JoinedPlayerBox(
                                    player,
                                    numPracticeBuzzes[playerID],
                                    context.isSpectator ? undefined : () => socket.emit(HostSocket.RemovePlayer, playerID)
                                )
                            )
                        ) : (
                            <Center height={"100%"}>
                                <Text className={"muted-text"} fontSize={"1.1em"}>
                                    Nobody's here yet.
                                    <br />
                                    Players will show up as they join
                                </Text>
                            </Center>
                        )}
                    </Box>

                    {!context.isSpectator && (
                        <Box id={"add-bot-box"}>
                            <Text className={"setting-name"}>{numBots < MAX_BOTS ? "Add a bot" : "That's as many bots as we have"}</Text>
                            <Flex className={"choices"}>
                                {BOT_LEVELS.map(({ level, name, description }) => (
                                    <ChoiceButton
                                        key={level}
                                        isDisabled={numBots >= MAX_BOTS}
                                        isSelected={false}
                                        onClick={() => socket.emit(HostSocket.AddBot, level)}
                                    >
                                        <b>{name}</b>
                                        <span className={"choice-description"}>{description}</span>
                                    </ChoiceButton>
                                ))}
                            </Flex>
                        </Box>
                    )}

                    {context.isSpectator ? (
                        <Text>You're watching this game. It'll start when the host is ready</Text>
                    ) : (
                        <Button
                            onClick={emitStartGame}
                            isDisabled={!numPeople}
                            isLoading={isStarting}
                            loadingText={"Starting"}
                            className={"primary-button"}
                            size={"lg"}
                            width={"100%"}
                            flexShrink={0}
                        >
                            {numPeople ? "Start game" : numBots ? "Join on your phone to play" : "Waiting for players"}
                        </Button>
                    )}

                    {!context.isSpectator && !numPeople && (
                        <Button onClick={() => setSettingUpSolo(true)} className={"secondary-button"} width={"100%"} flexShrink={0} marginTop={"0.6em"}>
                            Play solo on this computer
                        </Button>
                    )}
                </Box>

                {/* what we're playing */}
                <Box id={"game-box"} className={"lobby-box"}>
                    <Heading className={"title-text"} fontSize={"1.75em"} marginBottom={"0.75em"}>
                        Game
                    </Heading>

                    {context.isUsingTestClues && (
                        <Text id={"test-clues-notice"} role={"status"}>
                            <b>These aren't real clues.</b> This server isn't connected to a clue database, so it's only good for testing
                        </Text>
                    )}

                    <Flex className={"choices"}>
                        {PresetButton(TriviaGameSettingsPreset.Normal, "Normal", "Standard rules")}
                        {PresetButton(TriviaGameSettingsPreset.Party, "Party", "Short and easy")}
                        {ModeButton("Custom", "Your own rules", isCustomGame, openCustomGameMenu)}
                    </Flex>

                    {isCustomGame ? (
                        <Center flex={1} flexDirection={"column"} gap={"0.75em"}>
                            <Text className={"muted-text"}>Your custom game is ready to go</Text>
                            {!context.isSpectator && (
                                <Button onClick={openCustomGameMenu} className={"secondary-button"}>
                                    Change settings
                                </Button>
                            )}
                        </Center>
                    ) : (
                        <>
                            <ClueYearSlider
                                minClueYear={minClueYear}
                                maxClueYear={maxClueYear}
                                isDisabled={context.isSpectator}
                                onChangeEnd={selectClueYearRange}
                            />

                            <Flex className={"setting-row"} alignItems={"center"} marginBottom={"0.5em"}>
                                <Text className={"setting-name"}>First categories</Text>
                                {!context.isSpectator && (
                                    <Button
                                        isDisabled={!gamePreviewCategoryNames}
                                        onClick={shuffleGamePreview}
                                        leftIcon={<RepeatIcon />}
                                        className={"quiet-button"}
                                        size={"sm"}
                                    >
                                        Shuffle
                                    </Button>
                                )}
                            </Flex>

                            <Box id={"game-preview-box"} aria-live={"polite"}>
                                {!gamePreviewCategoryNames ? (
                                    <Center height={"100%"}>
                                        <Text className={"muted-text"}>Picking categories...</Text>
                                    </Center>
                                ) : !gamePreviewCategoryNames.length ? (
                                    <Center height={"100%"}>
                                        <Text className={"muted-text"}>Couldn't find any categories. Shuffle to try again, or use a wider range of years</Text>
                                    </Center>
                                ) : (
                                    <Box id={"game-preview-categories"}>
                                        {gamePreviewCategoryNames.map((categoryName, index) => (
                                            <Center
                                                // biome-ignore lint/suspicious/noArrayIndexKey: two categories could have the same name, and they never change order
                                                key={`game-preview-category-${index}`}
                                                className={"screen category-text"}
                                            >
                                                <Text noOfLines={3}>{categoryName}</Text>
                                            </Center>
                                        ))}
                                    </Box>
                                )}
                            </Box>
                        </>
                    )}
                </Box>
            </Box>

            {/* nobody needs any of this in order to play a normal game, so keep it out of the way */}
            <Box id={"lobby-footer"}>
                {isSpectateOpen ? (
                    <form onSubmit={emitAttemptSpectate}>
                        <Stack direction={"row"} alignItems={"center"}>
                            <Input
                                aria-label={"Code of the game to watch"}
                                placeholder={"Game code"}
                                value={spectateSessionName}
                                onChange={e => setSpectateSessionName(e.target.value)}
                                autoFocus
                                autoComplete={"off"}
                                spellCheck={false}
                                size={"sm"}
                                width={"10em"}
                            />
                            <Button type={"submit"} isDisabled={!spectateSessionName.trim()} className={"primary-button"} size={"sm"}>
                                Watch
                            </Button>
                            <Button onClick={() => setIsSpectateOpen(false)} size={"sm"} variant={"link"} color={"white"}>
                                Cancel
                            </Button>
                            {endsGameForOthers && <Text>This closes your own game for everyone who joined</Text>}
                        </Stack>
                    </form>
                ) : (
                    <Button onClick={() => setIsSpectateOpen(true)} variant={"link"} color={"white"}>
                        Watch another game
                    </Button>
                )}

                {isConfirmingSwitch && endsGameForOthers ? (
                    <Stack direction={"row"} alignItems={"center"}>
                        <Text>This closes the game for everyone who joined</Text>
                        <Button onClick={switchToPlayer} className={"danger-button"} size={"sm"}>
                            Close it
                        </Button>
                        <Button onClick={() => setIsConfirmingSwitch(false)} size={"sm"} variant={"link"} color={"white"}>
                            Cancel
                        </Button>
                    </Stack>
                ) : (
                    <Button onClick={() => (endsGameForOthers ? setIsConfirmingSwitch(true) : switchToPlayer())} variant={"link"} color={"white"}>
                        Use this computer as a player
                    </Button>
                )}
                <Link href={PATCH_NOTES_LINK} isExternal fontWeight={"semibold"}>
                    Patch notes <ExternalLinkIcon marginX={"2px"} />
                </Link>
            </Box>
        </Box>
    );
}
