import { ExternalLinkIcon, RepeatIcon } from "@chakra-ui/icons";
import { Box, Button, Center, Flex, Heading, Input, Link, Stack, Tab, TabList, TabPanel, TabPanels, Tabs, Text } from "@chakra-ui/react";
import {
    getSortedSessionPlayers,
    HostServerSocket,
    HostSocket,
    type LeaderboardPlayerSchema,
    LeaderboardType,
    type Player,
    type SocketID,
    TriviaGameSettingsPreset
} from "jparty-shared";
import { QRCodeSVG } from "qrcode.react";
import { type FormEvent, useEffect, useState } from "react";

import { ChoiceButton, ClueYearSlider } from "./HostControls";
import Signature from "../common/Signature";
import { formatDollarValueString, formatPlayerName, getClientID } from "../../misc/client-utils";
import { emitLeaveSession } from "../../misc/leave-session";
import { socket } from "../../misc/socket";
import { LocalStorageKey, PATCH_NOTES_LINK } from "../../misc/ui-constants";
import { onServerEvent } from "../../session/server-events";
import { useSession } from "../../session/session-context";
import { selectClueYearRange, selectGameSettingsPreset, shuffleGamePreview } from "../../session/session-store";

import "../../style/components/HostLobby.css";

const START_GAME_TIMEOUT_MS = 30000;

// any more than this and they'll need to sit side by side
const MAX_SINGLE_COLUMN_PLAYERS = 5;

function JoinedPlayerBox(player: Player, numPracticeBuzzes = 0) {
    return (
        <Flex key={player.clientID} className={"lobby-player"} opacity={player.connected ? 1 : 0.5}>
            {/* a new key starts the animation over with every buzz */}
            {numPracticeBuzzes > 0 && <Box key={numPracticeBuzzes} className={"lobby-player-buzz"} />}
            <Box className={"signature-tile"}>
                <Signature player={player} />
            </Box>
            <Text className={"lobby-player-name"} noOfLines={2}>
                {formatPlayerName(player.name)}
            </Text>
        </Flex>
    );
}

function LeaderboardPlayerBox(leaderboardType: LeaderboardType, leaderboardPlayer: LeaderboardPlayerSchema, index: number) {
    return (
        <Flex key={`${leaderboardType}-${leaderboardPlayer.name}-${leaderboardPlayer.timestampMs}`} className={"leaderboard-player"}>
            <Text className={"muted-text"} width={"1.5em"} flexShrink={0}>
                {index + 1}
            </Text>
            <Text flex={1} textAlign={"left"} fontWeight={"bold"} noOfLines={1}>
                {formatPlayerName(leaderboardPlayer.name)}
            </Text>
            <Text className={"score-text"} fontSize={"1.25em"}>
                {formatDollarValueString(leaderboardPlayer.score)}
            </Text>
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
    const [currentLeaderboardType, setCurrentLeaderboardType] = useState<LeaderboardType>(LeaderboardType.AllTime);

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

    const leaderboardPlayers = context.leaderboardPlayers[currentLeaderboardType];
    const currentLeaderboardStats = context.leaderboardStats[currentLeaderboardType];

    const numPlayers = Object.values(context.sessionPlayers).filter(player => player.connected).length;
    const isCustomGame = gameSettingsPreset === TriviaGameSettingsPreset.Custom;

    const ModeButton = (name: string, description: string, isSelected: boolean, onClick: () => void) => (
        <ChoiceButton isDisabled={context.isSpectator} isSelected={isSelected} onClick={onClick}>
            <b>{name}</b>
            <span className={"choice-description"}>{description}</span>
        </ChoiceButton>
    );

    const PresetButton = (preset: TriviaGameSettingsPreset, name: string, description: string) =>
        ModeButton(name, description, gameSettingsPreset === preset, () => selectGameSettingsPreset(preset));

    const LeaderboardButton = (leaderboardType: LeaderboardType, name: string) => (
        <ChoiceButton isSelected={currentLeaderboardType === leaderboardType} onClick={() => setCurrentLeaderboardType(leaderboardType)}>
            {name}
        </ChoiceButton>
    );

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
                    {numPlayers > 0 && <Text className={"muted-text"}>Tap your buzzer to light up your name</Text>}

                    <Box id={"joined-players-list-box"} className={sortedSessionPlayers.length > MAX_SINGLE_COLUMN_PLAYERS ? "crowded" : ""}>
                        {sortedSessionPlayers.length ? (
                            sortedSessionPlayers.map(([playerID, player]) => JoinedPlayerBox(player, numPracticeBuzzes[playerID]))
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

                    {context.isSpectator ? (
                        <Text>You're watching this game. It'll start when the host is ready</Text>
                    ) : (
                        <Button
                            onClick={emitStartGame}
                            isDisabled={!numPlayers}
                            isLoading={isStarting}
                            loadingText={"Starting"}
                            className={"primary-button"}
                            size={"lg"}
                            width={"100%"}
                            flexShrink={0}
                        >
                            {numPlayers ? "Start game" : "Waiting for players"}
                        </Button>
                    )}
                </Box>

                {/* what we're playing */}
                <Box id={"game-box"} className={"lobby-box"}>
                    <Tabs isFitted variant={"unstyled"} display={"flex"} flexDirection={"column"} height={"100%"}>
                        <TabList>
                            <Tab>Game</Tab>
                            <Tab>Leaderboard</Tab>
                        </TabList>

                        <TabPanels flexGrow={1} minHeight={0}>
                            <TabPanel>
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
                                                    <Text className={"muted-text"}>
                                                        Not enough clues from {minClueYear} to {maxClueYear}. Try a wider range
                                                    </Text>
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
                            </TabPanel>

                            <TabPanel>
                                <Flex className={"choices"}>
                                    {LeaderboardButton(LeaderboardType.AllTime, "All time")}
                                    {LeaderboardButton(LeaderboardType.Monthly, "Month")}
                                    {LeaderboardButton(LeaderboardType.Weekly, "Week")}
                                </Flex>

                                {currentLeaderboardStats && (
                                    <Text className={"muted-text"} marginTop={"0.75em"} fontSize={"0.9em"}>
                                        {currentLeaderboardStats.gamesPlayed} games played, {formatDollarValueString(currentLeaderboardStats.moneyEarned)}{" "}
                                        earned
                                    </Text>
                                )}

                                <Box id={"leaderboard-players-box"}>
                                    {leaderboardPlayers?.length ? (
                                        leaderboardPlayers.map((leaderboardPlayer, index) =>
                                            LeaderboardPlayerBox(currentLeaderboardType, leaderboardPlayer, index)
                                        )
                                    ) : (
                                        <Center height={"100%"}>
                                            <Text className={"muted-text"}>No scores yet. Yours could be the first!</Text>
                                        </Center>
                                    )}
                                </Box>
                            </TabPanel>
                        </TabPanels>
                    </Tabs>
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
                        </Stack>
                    </form>
                ) : (
                    <Button onClick={() => setIsSpectateOpen(true)} variant={"link"} color={"white"}>
                        Watch another game
                    </Button>
                )}

                <Button onClick={switchToPlayer} variant={"link"} color={"white"}>
                    Use this computer as a player
                </Button>
                <Link href={PATCH_NOTES_LINK} isExternal fontWeight={"semibold"}>
                    Patch notes <ExternalLinkIcon marginX={"2px"} />
                </Link>
            </Box>
        </Box>
    );
}
