import { CloseIcon } from "@chakra-ui/icons";
import { Box, Button, Center, Flex, Heading, IconButton, Popover, PopoverContent, PopoverTrigger, Text } from "@chakra-ui/react";
import {
    BotLevel,
    getEnumName,
    getSortedSessionPlayers,
    HostServerSocket,
    HostSocket,
    MAX_BOTS,
    type Player,
    type SocketID,
    TriviaGameDifficulty,
    type TriviaGameSettings,
    TriviaGameSettingsPreset
} from "clues-shared";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { GoArrowLeft } from "react-icons/go";

import { ChoiceButton, ClueYearSlider } from "./HostControls";
import Signature from "../common/Signature";
import { formatPlayerName } from "../../misc/client-utils";
import { useBackButton } from "../../misc/back-button";
import { emitLeaveSession } from "../../misc/leave-session";
import { useJoinOrigin } from "../../misc/join-origin";
import { GAME_PRESETS } from "../../misc/game-presets";
import { socket } from "../../misc/socket";
import { onServerEvent } from "../../session/server-events";
import { useSession } from "../../session/session-context";
import { selectClueYearRange, selectGameSettingsPreset, retryGamePreview } from "../../session/session-store";

import "../../style/components/HostLobby.css";

const BOT_LEVELS = [
    { level: BotLevel.Easy, name: "Easy", description: "Knows a few" },
    { level: BotLevel.Medium, name: "Medium", description: "Good at trivia" },
    { level: BotLevel.Hard, name: "Hard", description: "TV contestant" }
];

const START_GAME_TIMEOUT_MS = 30000;

// everyone's name is as large as it can be. these are the most players that fit before they have to get smaller
const MAX_ROOMY_PLAYERS = 4;
const MAX_CROWDED_PLAYERS = 9;

function getListClassName(numPlayers: number) {
    if (numPlayers <= MAX_ROOMY_PLAYERS) {
        return "";
    }

    return numPlayers <= MAX_CROWDED_PLAYERS ? "crowded" : "crowded packed";
}

// a very large group still has to scroll, but nobody should have to look for their name after they buzz
function scrollToBuzz(buzz: HTMLElement | null) {
    const player = buzz?.parentElement;
    const list = player?.parentElement;

    if (player && list && list.scrollHeight > list.clientHeight) {
        list.scrollTop += player.getBoundingClientRect().top - list.getBoundingClientRect().top - (list.clientHeight - player.clientHeight) / 2;
    }
}

function JoinedPlayerBox(player: Player, numPracticeBuzzes = 0, onRemove?: () => void) {
    return (
        <Flex key={player.clientID} className={"lobby-player"} opacity={player.connected ? 1 : 0.5}>
            {/* a new key starts the animation over with every buzz */}
            {numPracticeBuzzes > 0 && <Box key={numPracticeBuzzes} ref={scrollToBuzz} className={"lobby-player-buzz"} />}
            <Box className={`signature-tile ${player.signatureImageBase64 ? "" : "blank"}`}>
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
                    className={"quiet-button remove-bot-button"}
                    size={"sm"}
                    marginLeft={"auto"}
                    aria-label={`Remove ${formatPlayerName(player.name)}`}
                />
            )}
        </Flex>
    );
}

const pluralize = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

function CustomGameSummary({ gameSettings }: { gameSettings: TriviaGameSettings }) {
    const { roundSettings, difficulty, minClueYear, maxClueYear } = gameSettings;

    return (
        <Box id={"custom-game-summary"}>
            <Text>
                <b>{pluralize(gameSettings.getTotalNumClues(), "clue")}</b>, about {gameSettings.getEstimatedGameDuration()} minutes
            </Text>
            <Text className={"muted-text"}>
                {pluralize(roundSettings.length, "round")}, {getEnumName(TriviaGameDifficulty, difficulty).toLowerCase()},{" "}
                {minClueYear === maxClueYear ? minClueYear : `${minClueYear} to ${maxClueYear}`}
            </Text>
        </Box>
    );
}

interface HostLobbyProps {
    openCustomGameMenu: () => void;
}

export default function HostLobby({ openCustomGameMenu }: HostLobbyProps) {
    const context = useSession();
    const { gameSettingsPreset, minClueYear, maxClueYear, gamePreviewCategoryNames } = context;
    const [isStarting, setIsStarting] = useState(false);
    const [isConfirmingLeave, setIsConfirmingLeave] = useState(false);
    const [numPracticeBuzzes, setNumPracticeBuzzes] = useState<Record<SocketID, number>>({});

    useEffect(() => {
        const handlePracticeBuzz = (playerID: SocketID) => {
            setNumPracticeBuzzes(current => ({ ...current, [playerID]: (current[playerID] || 0) + 1 }));
        };

        return onServerEvent(HostServerSocket.PracticeBuzz, handlePracticeBuzz);
    }, []);

    const joinOrigin = useJoinOrigin();
    const stayButtonRef = useRef<HTMLButtonElement>(null);

    const emitStartGame = () => {
        setIsStarting(true);
        socket.timeout(START_GAME_TIMEOUT_MS).emit(HostSocket.StartGame, () => setIsStarting(false));
    };

    const sortedSessionPlayers = getSortedSessionPlayers(context.sessionPlayers);

    const numPlayers = Object.values(context.sessionPlayers).filter(player => player.connected).length;

    const numBots = Object.values(context.sessionPlayers).filter(player => player.botLevel).length;
    const numPeople = Object.values(context.sessionPlayers).filter(player => player.connected && !player.botLevel).length;

    // leaving takes this game along with it, and everyone who already joined
    const endsGameForOthers = numPeople > 0 && !context.isSpectator;

    const leave = () => {
        if (endsGameForOthers) {
            setIsConfirmingLeave(true);
        } else {
            emitLeaveSession(false);
        }
    };

    // this goes back to the home page
    useBackButton(true, leave, true);

    const isCustomGame = gameSettingsPreset === TriviaGameSettingsPreset.Custom;

    const ModeButton = (name: string, description: string, isSelected: boolean, onClick: () => void) => (
        <ChoiceButton key={name} isDisabled={context.isSpectator} isSelected={isSelected} onClick={onClick}>
            <b>{name}</b>
            <span className={"choice-description"}>{description}</span>
        </ChoiceButton>
    );

    return (
        <>
            {/* across from the menu. it's as far away from the start button as possible */}
            <Box id={"lobby-leave"}>
                <Popover
                    isOpen={isConfirmingLeave}
                    onOpen={leave}
                    onClose={() => setIsConfirmingLeave(false)}
                    initialFocusRef={stayButtonRef}
                    placement={"bottom-start"}
                >
                    <PopoverTrigger>
                        <Button leftIcon={<GoArrowLeft size={"1.2em"} />}>{context.isSpectator ? "Stop watching" : "Leave"}</Button>
                    </PopoverTrigger>
                    <PopoverContent className={"host-panel"} aria-label={"Leave this game?"}>
                        <Text marginBottom={"0.75em"}>End this game for everyone who joined?</Text>
                        <Flex gap={"0.5em"}>
                            <Button ref={stayButtonRef} onClick={() => setIsConfirmingLeave(false)} className={"secondary-button"} flex={1}>
                                Stay
                            </Button>
                            <Button onClick={() => emitLeaveSession(false)} className={"danger-button"} flex={1}>
                                Leave
                            </Button>
                        </Flex>
                    </PopoverContent>
                </Popover>
            </Box>

            <Box id={"host-lobby"} className={"host-panel"}>
                <Box id={"lobby-header"}>
                    <Heading className={"logo-text"} fontSize={"4.5em"}>
                        Clues!
                    </Heading>
                    <Text className={"title-text"} fontSize={"1.4em"}>
                        A free couch co-op trivia game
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

                    {/* who's here. this is what everyone is looking at while they wait */}
                    <Box id={"joined-players-box"} className={"lobby-box"}>
                        <Flex id={"joined-players-header"}>
                            <Box textAlign={"left"}>
                                <Heading className={"title-text"} fontSize={"2.25em"}>
                                    {numPlayers ? `Players (${numPlayers})` : "Players"}
                                </Heading>
                                {numPeople > 0 && <Text className={"muted-text"}>Tap your buzzer to light up your name</Text>}
                            </Box>

                            {!context.isSpectator && (
                                <Flex id={"add-bot-box"} className={"choices"}>
                                    <Text className={"setting-name"}>{numBots < MAX_BOTS ? "Add a bot" : "No more bots"}</Text>
                                    {BOT_LEVELS.map(({ level, name, description }) => (
                                        <ChoiceButton
                                            key={level}
                                            title={description}
                                            isDisabled={numBots >= MAX_BOTS}
                                            onClick={() => socket.emit(HostSocket.AddBot, level)}
                                        >
                                            {name}
                                        </ChoiceButton>
                                    ))}
                                </Flex>
                            )}
                        </Flex>

                        <Box id={"joined-players-list-box"} className={getListClassName(sortedSessionPlayers.length)}>
                            {sortedSessionPlayers.length ? (
                                sortedSessionPlayers.map(([playerID, player]) =>
                                    JoinedPlayerBox(
                                        player,
                                        numPracticeBuzzes[playerID],
                                        context.isSpectator ? undefined : () => socket.emit(HostSocket.RemovePlayer, playerID)
                                    )
                                )
                            ) : (
                                <Center id={"no-players"}>
                                    <Text>
                                        <b>Nobody's here yet</b>
                                        <br />
                                        Players will show up as they join
                                    </Text>
                                </Center>
                            )}
                        </Box>

                        {/* what we're playing */}
                        <Box id={"game-box"}>
                            {context.isUsingTestClues && (
                                <Text id={"test-clues-notice"} role={"status"}>
                                    <b>These aren't real clues.</b> This server isn't connected to a clue database, so it's only good for testing
                                </Text>
                            )}

                            <Flex id={"game-choices"}>
                                <Flex className={"choices"} role={"group"} aria-label={"Game"}>
                                    {GAME_PRESETS.map(({ preset, name, description }) =>
                                        ModeButton(name, description, gameSettingsPreset === preset, () => selectGameSettingsPreset(preset))
                                    )}
                                    {ModeButton(
                                        "Custom",
                                        isCustomGame && !context.isSpectator ? "Change settings" : "Your own rules",
                                        isCustomGame,
                                        openCustomGameMenu
                                    )}
                                </Flex>

                                {isCustomGame ? (
                                    context.customGameSettings && <CustomGameSummary gameSettings={context.customGameSettings} />
                                ) : (
                                    <ClueYearSlider
                                        minClueYear={minClueYear}
                                        maxClueYear={maxClueYear}
                                        isDisabled={context.isSpectator}
                                        onChangeEnd={selectClueYearRange}
                                    />
                                )}
                            </Flex>

                            <Box aria-live={"polite"}>
                                {!isCustomGame && gamePreviewCategoryNames?.length === 0 && (
                                    <Flex id={"no-clues-notice"}>
                                        <Text>Couldn't find enough clues. Try again, or use a wider range of years</Text>
                                        {!context.isSpectator && (
                                            <Button onClick={retryGamePreview} className={"secondary-button"} size={"sm"} flexShrink={0}>
                                                Try again
                                            </Button>
                                        )}
                                    </Flex>
                                )}
                            </Box>
                        </Box>

                        {context.isSpectator ? (
                            <Text>You're watching this game. It'll start when the host is ready</Text>
                        ) : (
                            <Flex id={"start-buttons"}>
                                <Button
                                    onClick={emitStartGame}
                                    isDisabled={!numPeople}
                                    isLoading={isStarting}
                                    loadingText={"Starting"}
                                    className={"primary-button"}
                                    size={"lg"}
                                >
                                    {numPeople ? "Start game" : numBots ? "Join on your phone to play" : "Waiting for players"}
                                </Button>
                            </Flex>
                        )}
                    </Box>
                </Box>
            </Box>
        </>
    );
}
