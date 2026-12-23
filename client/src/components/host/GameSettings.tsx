import { Box, Button, Flex, Text } from "@chakra-ui/react";
import {
    getPresetGameSettings,
    HostSocket,
    NORMAL_GAME_SETTINGS,
    NORMAL_SINGLE_ROUND_SETTINGS,
    PARTY_GAME_SETTINGS,
    SessionState,
    TEST_GAME_SETTINGS,
    TriviaGameDifficulty,
    TriviaGameSettings,
    TriviaGameSettingsPreset,
    TriviaRoundSettings
} from "jparty-shared";
import { useState } from "react";

import { ChoiceButton, ClueYearSlider, SettingSlider } from "./HostControls";
import RoundSettings from "./RoundSettings";
import { socket } from "../../misc/socket";
import { useSession } from "../../session/session-context";

const GENERATE_GAME_TIMEOUT_MS = 30000;

// this form disappears whenever the menu is closed. don't make the host start over if they want to change something
let lastGameSettings: TriviaGameSettings | undefined;

interface GameSettingsProps {
    onCloseHostMenu: () => void;
}

export default function GameSettings({ onCloseHostMenu }: GameSettingsProps) {
    const context = useSession();

    // whatever the next game is going to use right now
    const currentGameSettings = TriviaGameSettings.clone(
        (context.gameSettingsPreset === TriviaGameSettingsPreset.Custom && context.customGameSettings) || getPresetGameSettings(context.gameSettingsPreset)
    );
    currentGameSettings.minClueYear = context.minClueYear;
    currentGameSettings.maxClueYear = context.maxClueYear;

    const [gameSettings, setGameSettings] = useState(TriviaGameSettings.clone(lastGameSettings ?? currentGameSettings));
    const [selectedRoundIndex, setSelectedRoundIndex] = useState(0);
    const [isLoading, setIsLoading] = useState(false);

    const isLobby = context.sessionState === SessionState.Lobby;
    const isDisabled = context.isSpectator || !isLobby;

    const hasUnusedChanges = !isDisabled && JSON.stringify(gameSettings) !== JSON.stringify(currentGameSettings);

    const selectedRoundSettings = gameSettings.roundSettings[selectedRoundIndex];

    // change a copy, otherwise we'd be editing the presets
    const updateGameSettings = (update: (newGameSettings: TriviaGameSettings) => void) => {
        const newGameSettings = TriviaGameSettings.clone(gameSettings);
        update(newGameSettings);

        lastGameSettings = newGameSettings;
        setGameSettings(newGameSettings);
    };

    const updateRoundSettings = (update: (roundSettings: TriviaRoundSettings) => void) =>
        updateGameSettings(({ roundSettings }) => {
            const newRoundSettings = roundSettings[selectedRoundIndex];
            if (newRoundSettings) {
                update(newRoundSettings);
            }
        });

    const applyPreset = (preset: TriviaGameSettings) => {
        lastGameSettings = preset;
        setGameSettings(TriviaGameSettings.clone(preset));
        setSelectedRoundIndex(0);
    };

    const addRound = () => {
        updateGameSettings(settings => settings.roundSettings.push(TriviaRoundSettings.clone(NORMAL_SINGLE_ROUND_SETTINGS)));
        setSelectedRoundIndex(gameSettings.roundSettings.length);
    };

    const deleteRound = () => {
        updateGameSettings(settings => settings.roundSettings.splice(selectedRoundIndex, 1));
        setSelectedRoundIndex(Math.max(selectedRoundIndex - 1, 0));
    };

    const emitGenerateCustomGame = () => {
        setIsLoading(true);

        socket.timeout(GENERATE_GAME_TIMEOUT_MS).emit(HostSocket.GenerateCustomGame, gameSettings, (error: Error | null, success: boolean) => {
            setIsLoading(false);

            if (!error && success) {
                onCloseHostMenu();
            }
        });
    };

    const difficultyButton = (difficulty: TriviaGameDifficulty, name: string) => (
        <ChoiceButton
            isSelected={gameSettings.difficulty === difficulty}
            isDisabled={isDisabled}
            onClick={() => updateGameSettings(settings => (settings.difficulty = difficulty))}
        >
            {name}
        </ChoiceButton>
    );

    const durationSlider = (label: string, key: "buzzWindowDurationSec" | "responseDurationSec" | "revealDecisionDurationSec", min: number, max: number) => (
        <SettingSlider
            label={label}
            value={gameSettings[key]}
            displayValue={`${gameSettings[key]} ${gameSettings[key] === 1 ? "second" : "seconds"}`}
            min={min}
            max={max}
            isDisabled={isDisabled}
            onChange={value => updateGameSettings(settings => (settings[key] = value))}
        />
    );

    return (
        <Flex id={"game-settings"}>
            {isDisabled ? (
                <Text className={"setting-notice"}>
                    {isLobby ? "Only the host can change these" : "This game has already started. You can change these before the next one"}
                </Text>
            ) : (
                <Flex alignItems={"center"} gap={"0.5em"}>
                    <Text className={"muted-text"} marginRight={"0.5em"}>
                        Start from
                    </Text>
                    <Button className={"secondary-button"} size={"sm"} onClick={() => applyPreset(NORMAL_GAME_SETTINGS)}>
                        Normal
                    </Button>
                    <Button className={"secondary-button"} size={"sm"} onClick={() => applyPreset(PARTY_GAME_SETTINGS)}>
                        Party
                    </Button>
                    {context.debugMode && (
                        <Button className={"secondary-button"} size={"sm"} onClick={() => applyPreset(TEST_GAME_SETTINGS)}>
                            Test
                        </Button>
                    )}
                </Flex>
            )}

            <Box id={"game-settings-body"} className={"setting-columns"}>
                <Box className={"setting-group"}>
                    <Text className={"setting-group-name"}>Clues</Text>

                    <Box className={"setting"}>
                        <Text className={"setting-name"} marginBottom={"0.5em"}>
                            Difficulty
                        </Text>
                        <Flex className={"choices"}>
                            {difficultyButton(TriviaGameDifficulty.Easy, "Easy")}
                            {difficultyButton(TriviaGameDifficulty.Normal, "Normal")}
                            {difficultyButton(TriviaGameDifficulty.Hard, "Hard")}
                        </Flex>
                    </Box>

                    <ClueYearSlider
                        minClueYear={gameSettings.minClueYear}
                        maxClueYear={gameSettings.maxClueYear}
                        isDisabled={isDisabled}
                        onChangeEnd={(minClueYear, maxClueYear) =>
                            updateGameSettings(settings => {
                                settings.minClueYear = minClueYear;
                                settings.maxClueYear = maxClueYear;
                            })
                        }
                    />

                    <Text className={"setting-group-name"} marginTop={"1.5em"}>
                        Timers
                    </Text>
                    {durationSlider(
                        "Buzzing in",
                        "buzzWindowDurationSec",
                        TriviaGameSettings.MIN_BUZZ_WINDOW_DURATION_SEC,
                        TriviaGameSettings.MAX_BUZZ_WINDOW_DURATION_SEC
                    )}
                    {durationSlider(
                        "Answering",
                        "responseDurationSec",
                        TriviaGameSettings.MIN_RESPONSE_DURATION_SEC,
                        TriviaGameSettings.MAX_RESPONSE_DURATION_SEC
                    )}
                    {durationSlider(
                        "Seeing the result",
                        "revealDecisionDurationSec",
                        TriviaGameSettings.MIN_REVEAL_DECISION_DURATION_SEC,
                        TriviaGameSettings.MAX_REVEAL_DECISION_DURATION_SEC
                    )}
                </Box>

                <Box className={"setting-group"}>
                    <Text className={"setting-group-name"}>Rounds</Text>

                    <Flex className={"choices round-choices"}>
                        {gameSettings.roundSettings.map((_, roundIndex) => (
                            <ChoiceButton
                                // biome-ignore lint/suspicious/noArrayIndexKey: a round is only known by its number
                                key={roundIndex}
                                isSelected={roundIndex === selectedRoundIndex}
                                onClick={() => setSelectedRoundIndex(roundIndex)}
                            >
                                <span className={"visually-hidden"}>Round </span>
                                {roundIndex + 1}
                            </ChoiceButton>
                        ))}
                        {!isDisabled && gameSettings.canAddRound() && <ChoiceButton onClick={addRound}>+ Add</ChoiceButton>}
                    </Flex>

                    {selectedRoundSettings && (
                        <RoundSettings
                            key={selectedRoundIndex}
                            roundSettings={selectedRoundSettings}
                            isDisabled={isDisabled}
                            updateRoundSettings={updateRoundSettings}
                            deleteRound={gameSettings.canDeleteRound() ? deleteRound : undefined}
                        />
                    )}
                </Box>
            </Box>

            <Flex id={"game-settings-footer"}>
                <Box textAlign={"left"}>
                    <Text>
                        <b>{gameSettings.getTotalNumClues()} clues</b>, about {gameSettings.getEstimatedGameDuration()} minutes
                    </Text>
                    <Text role={"status"} className={"unused-changes"}>
                        {hasUnusedChanges && "Your changes aren't in use yet"}
                    </Text>
                </Box>

                {!isDisabled && (
                    <Button
                        onClick={emitGenerateCustomGame}
                        isDisabled={gameSettings.isInvalid()}
                        isLoading={isLoading}
                        className={"primary-button"}
                        size={"lg"}
                        flexShrink={0}
                    >
                        Use these settings
                    </Button>
                )}
            </Flex>
        </Flex>
    );
}
