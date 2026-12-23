import { CloseIcon } from "@chakra-ui/icons";
import { Box, Button, Center, Flex, Heading, IconButton, Stack, Text } from "@chakra-ui/react";
import {
    BotLevel,
    getEnumName,
    getSortedSessionPlayers,
    HostServerSocket,
    HostSocket,
    MAX_BOTS,
    type Player,
    SESSION_NAME_LENGTH,
    type SocketID,
    TriviaGameDifficulty,
    type TriviaGameSettings,
    TriviaGameSettingsPreset
} from "jparty-shared";
import { QRCodeSVG } from "qrcode.react";
import { type FormEvent, useEffect, useState } from "react";

import { ChoiceButton, ClueYearSlider } from "./HostControls";
import SessionNameInput from "../common/SessionNameInput";
import Signature from "../common/Signature";
import { formatPlayerName, getClientID } from "../../misc/client-utils";
import { emitLeaveSession } from "../../misc/leave-session";
import { socket } from "../../misc/socket";
import { LocalStorageKey } from "../../misc/ui-constants";
import { onServerEvent } from "../../session/server-events";
import { useSession } from "../../session/session-context";
import { selectClueYearRange, selectGameSettingsPreset, setSettingUpSolo, retryGamePreview } from "../../session/session-store";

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

const CHECK_SESSION_NAME_TIMEOUT_MS = 8000;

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

interface JoinFormProps {
    ownSessionName: string;
    endsGameForOthers: boolean;
    onCancel?: () => void;
}

// for anyone who ended up here with someone else's game code
function JoinForm({ ownSessionName, endsGameForOthers, onCancel }: JoinFormProps) {
    const [sessionName, setSessionName] = useState("");
    const [isChecking, setIsChecking] = useState(false);
    const [error, setError] = useState("");
    const code = sessionName.trim();
    const canJoin = !!code && code.toLowerCase() !== ownSessionName.toLowerCase();

    const joinAsPlayer = (e: FormEvent) => {
        e.preventDefault();

        if (!canJoin || isChecking) {
            return;
        }

        setIsChecking(true);
        setError("");

        // our own game is gone as soon as we leave, so a typo can't be the reason for it
        socket.timeout(CHECK_SESSION_NAME_TIMEOUT_MS).emit(HostSocket.CheckSessionName, code, (timeoutError: Error | null, exists: boolean) => {
            if (timeoutError || !exists) {
                setIsChecking(false);
                setError(timeoutError ? "Couldn't reach the server. Try again in a moment" : `Couldn't find a game with the code "${code.toUpperCase()}"`);
                return;
            }

            // the same thing that a QR code does. all that's left to ask for is their name
            localStorage.setItem(LocalStorageKey.IsPlayer, "true");
            history.replaceState(null, "", `/?join=${encodeURIComponent(code)}`);
            emitLeaveSession(false);
        });
    };

    return (
        <form onSubmit={joinAsPlayer}>
            <Stack direction={"row"} alignItems={"center"} justifyContent={"center"}>
                <SessionNameInput
                    aria-label={"Code of the game to join"}
                    placeholder={`Have a ${SESSION_NAME_LENGTH}-letter code?`}
                    value={sessionName}
                    onChange={setSessionName}
                    autoFocus={!!onCancel}
                    enterKeyHint={"go"}
                    size={"sm"}
                    width={"12em"}
                />
                <Button type={"submit"} isDisabled={!canJoin} isLoading={isChecking} className={"primary-button"} size={"sm"}>
                    Join
                </Button>
                {onCancel && (
                    <Button onClick={onCancel} size={"sm"} className={"footer-button"}>
                        Cancel
                    </Button>
                )}
            </Stack>
            {error && (
                <Text role={"alert"} className={"lobby-footer-error"}>
                    {error}
                </Text>
            )}
            {endsGameForOthers && code && (
                <Text color={"white"} marginTop={"0.5em"}>
                    Joining closes your own game for everyone who's in it
                </Text>
            )}
        </form>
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
    const [spectateError, setSpectateError] = useState("");
    const [isStarting, setIsStarting] = useState(false);
    const [isJoinOpen, setIsJoinOpen] = useState(false);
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

    const closeSpectate = () => {
        setIsSpectateOpen(false);
        setSpectateError("");
    };

    const emitAttemptSpectate = (e: FormEvent) => {
        e.preventDefault();

        socket.emit(HostSocket.AttemptSpectate, spectateSessionName.trim(), getClientID(), (success, errorMessage = "") => {
            setSpectateError(errorMessage);

            // otherwise, they're probably about to fix a typo
            if (success) {
                setSpectateSessionName("");
                setIsSpectateOpen(false);
            }
        });
    };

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

            {/* a small window could belong to a tablet or a laptop that's here to join, and the footer is a long way down */}
            <Box id={"lobby-join-instead"}>
                <JoinForm ownSessionName={context.sessionName} endsGameForOthers={endsGameForOthers} />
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
                                {PresetButton(TriviaGameSettingsPreset.Normal, "Normal", "Standard rules")}
                                {PresetButton(TriviaGameSettingsPreset.Party, "Party", "Short and easy")}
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
                            {!numPeople && (
                                <Button onClick={() => setSettingUpSolo(true)} className={"secondary-button"} size={"lg"}>
                                    Play solo on this computer
                                </Button>
                            )}
                        </Flex>
                    )}
                </Box>
            </Box>

            {/* nobody needs any of this in order to play a normal game, so keep it out of the way */}
            <Box id={"lobby-footer"}>
                {isSpectateOpen ? (
                    <form onSubmit={emitAttemptSpectate}>
                        <Stack direction={"row"} alignItems={"center"}>
                            <SessionNameInput
                                aria-label={"Code of the game to watch"}
                                placeholder={`${SESSION_NAME_LENGTH}-letter code`}
                                value={spectateSessionName}
                                onChange={setSpectateSessionName}
                                autoFocus
                                size={"sm"}
                                width={"10em"}
                            />
                            <Button type={"submit"} isDisabled={!spectateSessionName.trim()} className={"primary-button"} size={"sm"}>
                                Watch
                            </Button>
                            <Button onClick={closeSpectate} size={"sm"} className={"footer-button"}>
                                Cancel
                            </Button>
                            {endsGameForOthers && <Text>This closes your own game for everyone who joined</Text>}
                        </Stack>
                        {spectateError && (
                            <Text role={"alert"} className={"lobby-footer-error"}>
                                {spectateError}
                            </Text>
                        )}
                    </form>
                ) : (
                    <Button onClick={() => setIsSpectateOpen(true)} size={"sm"} className={"footer-button"}>
                        Watch another game
                    </Button>
                )}

                <Box className={"wide-only"}>
                    {isJoinOpen ? (
                        <JoinForm ownSessionName={context.sessionName} endsGameForOthers={endsGameForOthers} onCancel={() => setIsJoinOpen(false)} />
                    ) : (
                        <Button onClick={() => setIsJoinOpen(true)} size={"sm"} className={"footer-button"}>
                            Join a game on this computer
                        </Button>
                    )}
                </Box>
            </Box>
        </Box>
    );
}
