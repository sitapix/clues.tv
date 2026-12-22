
import { ExternalLinkIcon, RepeatIcon } from "@chakra-ui/icons";
import { Box, Button, Center, Heading, Input, Link, ListItem, Select, Stack, Tab, TabList, TabPanel, TabPanels, Tabs, Text, UnorderedList } from "@chakra-ui/react";
import {
    getClueYearOptions, getPresetGameSettings, getSortedSessionPlayerIDs, HostSocket, LeaderboardPlayers, LeaderboardPlayerSchema,
    LeaderboardStatsSchema, LeaderboardType, Player, SocketID, TriviaGameSettingsPreset
} from "jparty-shared";
import { QRCodeSVG } from "qrcode.react";
import { FormEvent, useContext, useEffect, useState } from "react";

import { LayoutContext } from "../common/Layout";
import Signature from "../common/Signature";
import { emitLeaveSession } from "../common/MenuPanel_Settings";
import { formatDollarValueString, formatPlayerName, getClientID } from "../../misc/client-utils";
import { socket } from "../../misc/socket";
import { LocalStorageKey, PATCH_NOTES_LINK } from "../../misc/ui-constants";

import "../../style/components/HostLobby.css";

const CLUE_YEAR_OPTIONS = getClueYearOptions();
const START_GAME_TIMEOUT_MS = 30000;

function JoinedPlayerBox(player: Player) {
    let nameFontSize = "2em";
    if (player.name.length > 14) {
        nameFontSize = "1em";
    }
    else if (player.name.length > 10) {
        nameFontSize = "1.2em";
    }
    else if (player.name.length > 6) {
        nameFontSize = "1.5em";
    }

    return (
        <Stack key={player.clientID} direction={"row"} justifyContent={"center"} paddingTop={"1em"} gap={"1em"} opacity={player.connected ? 1 : 0.5}>
            <Box className={"child-box"} height={"4em"} minHeight={"4em"} width={"4em"} minWidth={"4em"}>
                <Signature player={player} />
            </Box>

            <Box className={"child-box"} height={"4em"} width={"8em"} overflow={"hidden"} display={"flex"} justifyContent={"center"} alignItems={"center"} padding={"0.5em"}>
                <Text fontSize={nameFontSize} lineHeight={"1.1em"} textAlign={"center"} overflowWrap={"anywhere"}>
                    <b>{formatPlayerName(player.name)}</b>
                </Text>
            </Box>
        </Stack>
    );
}

function LeaderboardPlayerBox(leaderboardType: LeaderboardType, leaderboardPlayer: LeaderboardPlayerSchema, index: number) {
    return (
        <Box key={`${leaderboardType}-${leaderboardPlayer.name}-${leaderboardPlayer.timestampMs}`}
            className={"child-box"} height={"4em"} paddingLeft={"0.5em"} marginTop={"1em"} width={"80%"} marginLeft={"auto"} marginRight={"auto"}>

            <Stack direction={"column"} paddingRight={"1em"} overflow={"hidden"}>
                <Box textAlign={"left"} whiteSpace={"nowrap"}>
                    <b>{index + 1}. {formatPlayerName(leaderboardPlayer.name)}</b>
                </Box>

                <Box textAlign={"left"} whiteSpace={"nowrap"}>
                    <Text fontSize={"2em"} position={"relative"} bottom={"0.4em"}>
                        <i>{formatDollarValueString(leaderboardPlayer.score)}</i>
                    </Text>
                </Box>
            </Stack>
        </Box>
    );
}

function clueYearSelect(value: number, onSelect: (year: number) => void, id: string, label: string, isDisabled: boolean) {
    return (
        <Select id={id} aria-label={label} value={value} onChange={(e) => onSelect(parseInt(e.target.value))} isDisabled={isDisabled}
            size={"sm"} width={"6.75em"} borderRadius={"md"} textAlign={"center"} cursor={"pointer"}>

            {CLUE_YEAR_OPTIONS.map(year => (
                <option key={`${id}-${year}`} value={year}>{year}</option>
            ))}
        </Select>
    );
}

interface HostLobbyProps {
    allTimeLeaderboardPlayers: LeaderboardPlayers | undefined;
    monthlyLeaderboardPlayers: LeaderboardPlayers | undefined;
    weeklyLeaderboardPlayers: LeaderboardPlayers | undefined;
    allTimeLeaderboardStats: LeaderboardStatsSchema | undefined;
    monthlyLeaderboardStats: LeaderboardStatsSchema | undefined;
    weeklyLeaderboardStats: LeaderboardStatsSchema | undefined;
    gameSettingsPreset: TriviaGameSettingsPreset;
    setGameSettingsPreset: Function;
    minClueYear: number;
    setMinClueYear: Function;
    maxClueYear: number;
    setMaxClueYear: Function;
    gamePreviewCategoryNames: string[] | undefined;
    setGamePreviewCategoryNames: Function;
}

export default function HostLobby({ allTimeLeaderboardPlayers, monthlyLeaderboardPlayers, weeklyLeaderboardPlayers,
    allTimeLeaderboardStats, monthlyLeaderboardStats, weeklyLeaderboardStats,
    gameSettingsPreset, setGameSettingsPreset, minClueYear, setMinClueYear, maxClueYear, setMaxClueYear,
    gamePreviewCategoryNames, setGamePreviewCategoryNames }: HostLobbyProps) {
    const context = useContext(LayoutContext);
    const [isSpectateOpen, setIsSpectateOpen] = useState(false);
    const [spectateSessionName, setSpectateSessionName] = useState("");
    const [isStarting, setIsStarting] = useState(false);

    // "localhost" only means something to this computer. everyone else needs its address on the local network
    const [joinOrigin, setJoinOrigin] = useState(window.location.origin);

    useEffect(() => {
        if (!["localhost", "127.0.0.1"].includes(window.location.hostname)) {
            return;
        }

        fetch("/api/lan-address")
            .then(response => response.json())
            .then(({ address }) => address && setJoinOrigin(`${window.location.protocol}//${address}:${window.location.port}`))
            .catch(() => { });
    }, []);
    const [currentLeaderboardType, setCurrentLeaderboardType] = useState(LeaderboardType.AllTime);

    const [pendingGameSettingsPreset, setPendingGameSettingsPreset] = useState<TriviaGameSettingsPreset | undefined>();

    const applyGameSettingsPreset = (preset: TriviaGameSettingsPreset) => {
        setPendingGameSettingsPreset(undefined);

        socket.emit(HostSocket.UpdateGameSettingsPreset, preset);
        setGameSettingsPreset(preset);

        // each preset comes with its own default clue year range
        const presetGameSettings = getPresetGameSettings(preset);
        setMinClueYear(presetGameSettings.minClueYear);
        setMaxClueYear(presetGameSettings.maxClueYear);

        setGamePreviewCategoryNames(undefined);
    }

    const emitUpdateClueYearRange = (newMinClueYear: number, newMaxClueYear: number) => {
        if (context.isSpectator || ((newMinClueYear === minClueYear) && (newMaxClueYear === maxClueYear))) {
            return;
        }

        socket.emit(HostSocket.UpdateClueYearRange, newMinClueYear, newMaxClueYear);
        setMinClueYear(newMinClueYear);
        setMaxClueYear(newMaxClueYear);
        setGamePreviewCategoryNames(undefined);
    }

    const selectMinClueYear = (year: number) => emitUpdateClueYearRange(year, Math.max(year, maxClueYear));
    const selectMaxClueYear = (year: number) => emitUpdateClueYearRange(Math.min(year, minClueYear), year);

    const handleSelectGameSettingsPreset = (preset: TriviaGameSettingsPreset) => {
        if (gameSettingsPreset === TriviaGameSettingsPreset.Custom) {
            setPendingGameSettingsPreset(preset);
            return;
        }

        applyGameSettingsPreset(preset);
    }

    const emitGenerateGamePreview = () => {
        setGamePreviewCategoryNames(undefined);
        socket.emit(HostSocket.GenerateGamePreview);
    }

    const emitAttemptSpectate = (e: FormEvent) => {
        e.preventDefault();

        socket.emit(HostSocket.AttemptSpectate, spectateSessionName.trim(), getClientID());
        setSpectateSessionName("");
        setIsSpectateOpen(false);
    }

    const emitStartGame = () => {
        setIsStarting(true);
        socket.timeout(START_GAME_TIMEOUT_MS).emit(HostSocket.StartGame, () => setIsStarting(false));
    }

    const switchToPlayer = () => {
        localStorage.setItem(LocalStorageKey.IsPlayer, "true");
        emitLeaveSession(false);
    }

    const sortedSessionPlayerIDs = getSortedSessionPlayerIDs(context.sessionPlayers);

    let leaderboardPlayers: LeaderboardPlayers | undefined = undefined;
    let currentLeaderboardStats: LeaderboardStatsSchema | undefined;
    switch (currentLeaderboardType) {
        case LeaderboardType.AllTime:
            {
                leaderboardPlayers = allTimeLeaderboardPlayers;
                currentLeaderboardStats = allTimeLeaderboardStats;
            }
            break;
        case LeaderboardType.Monthly:
            {
                leaderboardPlayers = monthlyLeaderboardPlayers;
                currentLeaderboardStats = monthlyLeaderboardStats;
            }
            break;
        case LeaderboardType.Weekly:
            {
                leaderboardPlayers = weeklyLeaderboardPlayers;
                currentLeaderboardStats = weeklyLeaderboardStats;
            }
            break;
    }

    const numPlayers = Object.values(context.sessionPlayers).filter(player => player.connected).length;
    const isCustomGame = gameSettingsPreset === TriviaGameSettingsPreset.Custom;

    const ModeButton = (preset: TriviaGameSettingsPreset, name: string, description: string) => (
        <Button isDisabled={context.isSpectator} onClick={() => handleSelectGameSettingsPreset(preset)} aria-pressed={gameSettingsPreset === preset}
            colorScheme={"blue"} variant={gameSettingsPreset === preset ? "solid" : "outline"} height={"auto"} padding={"0.6em"} flex={1} flexDirection={"column"} whiteSpace={"normal"}>
            <Text fontSize={"1.1em"}>{name}</Text>
            <Text fontSize={"0.8em"} fontWeight={"normal"}>{description}</Text>
        </Button>
    );

    const LeaderboardButton = (leaderboardType: LeaderboardType, name: string) => (
        <Button onClick={() => setCurrentLeaderboardType(leaderboardType)} aria-pressed={currentLeaderboardType === leaderboardType} size={"sm"}
            colorScheme={"blue"} variant={currentLeaderboardType === leaderboardType ? "solid" : "outline"}>
            {name}
        </Button>
    );

    return (
        <Box id={"host-lobby"}>
            <Box id={"lobby-header"}>
                <Heading className={"logo-text"} fontSize={"4.5em"}>jparty!</Heading>
                <Text className={"title-text"} fontSize={"1.4em"}>A free couch co-op Jeopardy! game</Text>
            </Box>

            <Box id={"lobby-columns"}>
                {/* how to join */}
                <Box id={"join-box"} className={"box lobby-box"}>
                    <Heading className={"title-text"} fontSize={"2em"}>Join on your phone</Heading>

                    <Box className={"child-box"} id={"qr-code-box"}>
                        <QRCodeSVG value={`${joinOrigin}/?join=${context.sessionName}`} marginSize={1} title={"Scan to join this game"} />
                    </Box>

                    <Text>Scan this with your camera</Text>
                    <Text marginTop={"0.75em"}>Or go to <b>{joinOrigin.replace(/^https?:\/\//, "")}</b> and enter</Text>
                    <Heading className={"title-text"} fontSize={"3.5em"} lineHeight={"1.1"} userSelect={"text"} textTransform={"uppercase"}>{context.sessionName}</Heading>
                </Box>

                {/* who's here */}
                <Box id={"joined-players-box"} className={"box lobby-box"}>
                    <Heading className={"title-text"} fontSize={"2em"}>{numPlayers ? `Players (${numPlayers})` : "Players"}</Heading>

                    <Box id={"joined-players-list-box"}>
                        {sortedSessionPlayerIDs.length ?
                            sortedSessionPlayerIDs.map((playerID: SocketID) => JoinedPlayerBox(context.sessionPlayers[playerID])) :
                            <Center height={"100%"}><Text fontSize={"1.2em"} opacity={0.7}>Nobody's here yet.<br />Players will show up as they join</Text></Center>}
                    </Box>

                    {context.isSpectator ?
                        <Text>You're watching this game. It'll start when the host is ready</Text> :
                        <Button onClick={emitStartGame} isDisabled={!numPlayers} isLoading={isStarting} loadingText={"Starting"} colorScheme={"blue"} size={"lg"} width={"100%"} flexShrink={0}>
                            {numPlayers ? "Start game" : "Waiting for players"}
                        </Button>}
                </Box>

                {/* what we're playing */}
                <Box id={"game-box"} className={"box lobby-box"}>
                    <Tabs isFitted colorScheme={"blue"} display={"flex"} flexDirection={"column"} height={"100%"}>
                        <TabList>
                            <Tab className={"title-text"} fontSize={"1.25em"} paddingX={"0.25em"} whiteSpace={"nowrap"}>Game mode</Tab>
                            <Tab className={"title-text"} fontSize={"1.25em"} paddingX={"0.25em"} whiteSpace={"nowrap"}>Leaderboard</Tab>
                        </TabList>

                        <TabPanels flexGrow={1} minHeight={0}>
                            <TabPanel paddingX={0} paddingBottom={0}>
                                <Stack direction={"row"} align={"stretch"}>
                                    {ModeButton(TriviaGameSettingsPreset.Normal, "Normal", "Standard rules. Counts for the leaderboard")}
                                    {ModeButton(TriviaGameSettingsPreset.Party, "Party", "Shorter and easier, with more bonuses")}
                                </Stack>

                                {isCustomGame && <Text marginTop={"0.5em"}><b>Playing with your custom settings</b></Text>}

                                {pendingGameSettingsPreset !== undefined && (
                                    <Box className={"child-box"} padding={"0.5em"} marginTop={"1em"}>
                                        <Text>Your custom game settings will be lost</Text>
                                        <Stack direction={"row"} justifyContent={"center"} marginTop={"0.5em"}>
                                            <Button onClick={() => applyGameSettingsPreset(pendingGameSettingsPreset)} size={"sm"} colorScheme={"red"}>Switch anyway</Button>
                                            <Button onClick={() => setPendingGameSettingsPreset(undefined)} size={"sm"}>Cancel</Button>
                                        </Stack>
                                    </Box>
                                )}

                                <Text marginTop={"1em"}><b>Clues aired between</b></Text>
                                <Stack direction={"row"} justifyContent={"center"} alignItems={"center"} marginTop={"0.25em"}>
                                    {clueYearSelect(minClueYear, selectMinClueYear, "min-clue-year", "Earliest year", context.isSpectator)}
                                    <Text>and</Text>
                                    {clueYearSelect(maxClueYear, selectMaxClueYear, "max-clue-year", "Latest year", context.isSpectator)}
                                </Stack>

                                <Text marginTop={"1em"}><b>First round categories</b></Text>
                                <Center id={"game-preview-box"} aria-live={"polite"}>
                                    {gamePreviewCategoryNames && !gamePreviewCategoryNames.length ? (
                                        <Text><i>Not enough clues between {minClueYear} and {maxClueYear}. Try a wider range</i></Text>
                                    ) : gamePreviewCategoryNames ? (
                                        <UnorderedList listStyleType={"none"} margin={0} width={"100%"}>
                                            {gamePreviewCategoryNames.map((categoryName, index) => (
                                                <ListItem key={`game-preview-category-${index}`} noOfLines={1} textTransform={"uppercase"}>{categoryName}</ListItem>
                                            ))}
                                        </UnorderedList>
                                    ) : isCustomGame ? (
                                        <Text><i>Custom game is ready to go</i></Text>
                                    ) : (
                                        <Text><i>Picking categories...</i></Text>
                                    )}
                                </Center>

                                {!context.isSpectator && !isCustomGame && (
                                    <Button isDisabled={!gamePreviewCategoryNames} onClick={emitGenerateGamePreview} leftIcon={<RepeatIcon />}
                                        variant={"outline"} colorScheme={"blue"} size={"sm"} marginTop={"0.5em"}>
                                        Shuffle categories
                                    </Button>
                                )}
                            </TabPanel>

                            <TabPanel paddingX={0} paddingBottom={0} height={"100%"} display={"flex"} flexDirection={"column"}>
                                <Stack direction={"row"} justifyContent={"center"}>
                                    {LeaderboardButton(LeaderboardType.AllTime, "All time")}
                                    {LeaderboardButton(LeaderboardType.Monthly, "This month")}
                                    {LeaderboardButton(LeaderboardType.Weekly, "This week")}
                                </Stack>

                                {currentLeaderboardStats && (
                                    <Text marginTop={"0.5em"} fontSize={"0.9em"}>
                                        <i>{currentLeaderboardStats.gamesPlayed} games played, {formatDollarValueString(currentLeaderboardStats.moneyEarned)} earned</i>
                                    </Text>
                                )}

                                <Box id={"leaderboard-players-box"}>
                                    {leaderboardPlayers?.length ?
                                        leaderboardPlayers.map((leaderboardPlayer, index) => LeaderboardPlayerBox(currentLeaderboardType, leaderboardPlayer, index)) :
                                        <Text marginTop={"2em"} opacity={0.7}>No scores yet. Yours could be the first!</Text>}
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
                            <Input aria-label={"Code of the game to watch"} placeholder={"Game code"} value={spectateSessionName} onChange={(e) => setSpectateSessionName(e.target.value)}
                                autoFocus autoComplete={"off"} spellCheck={false} size={"sm"} width={"10em"} backgroundColor={"white"} color={"black"} />
                            <Button type={"submit"} isDisabled={!spectateSessionName.trim()} size={"sm"}>Watch</Button>
                            <Button onClick={() => setIsSpectateOpen(false)} size={"sm"} variant={"link"} color={"white"}>Cancel</Button>
                        </Stack>
                    </form>
                ) : (
                    <Button onClick={() => setIsSpectateOpen(true)} variant={"link"} color={"white"}>Watch another game</Button>
                )}

                <Button onClick={switchToPlayer} variant={"link"} color={"white"}>Use this computer as a player</Button>
                <Link href={PATCH_NOTES_LINK} isExternal fontWeight={"semibold"}>Patch notes <ExternalLinkIcon marginX={"2px"} /></Link>
            </Box>
        </Box>
    );
}
