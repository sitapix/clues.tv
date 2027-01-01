import { Box, Button, Flex, FormControl, Heading, Input, Text } from "@chakra-ui/react";
import {
    BotLevel,
    clampVoiceSpeed,
    DEFAULT_GAME_SETTINGS_PRESET,
    getPresetGameSettings,
    HostSocket,
    isClueYearRangeValid,
    isEnumValue,
    MAX_BOTS,
    type SoloSetup as SoloSetupOptions,
    TriviaGameSettings,
    type TriviaGameSettingsPreset,
    VoiceType
} from "clues-shared";
import { type FormEvent, useEffect, useRef, useState } from "react";

import PlayerBackButton from "./PlayerBackButton";
import { MAX_PLAYER_NAME_LENGTH, PlayerNameLabel } from "./PlayerLobby";
import SignatureButton from "./SignatureButton";
import { prepareVoice } from "../../audio/voice";
import { useBackButton } from "../../misc/back-button";
import { getClientID } from "../../misc/client-utils";
import { GAME_PRESETS } from "../../misc/game-presets";
import { NO_AUTOFILL } from "../../misc/no-autofill";
import { socket } from "../../misc/socket";
import { useFocusOnMount } from "../../misc/still-page";
import { LocalStorageKey } from "../../misc/ui-constants";
import { useSession } from "../../session/session-context";
import { sendSavedSignature, setSettingUpSolo } from "../../session/session-store";
import { ChoiceButton, ClueYearSlider } from "../host/HostControls";

import "../../style/components/PhoneLobby.css";

const START_TIMEOUT_MS = 30000;

const BOT_LEVELS = [
    { level: BotLevel.Easy, name: "Easy", description: "Knows a few" },
    { level: BotLevel.Medium, name: "Medium", description: "Good at trivia" },
    { level: BotLevel.Hard, name: "Hard", description: "TV contestant" }
];

type Setup = Required<Omit<SoloSetupOptions, "voiceSpeed">>;

function getPresetClueYears(preset: TriviaGameSettingsPreset) {
    const { minClueYear, maxClueYear } = getPresetGameSettings(preset);
    return { minClueYear, maxClueYear };
}

// three players is a normal game
const DEFAULT_SETUP: Setup = {
    numBots: 2,
    botLevel: BotLevel.Easy,
    preset: DEFAULT_GAME_SETTINGS_PRESET,
    ...getPresetClueYears(DEFAULT_GAME_SETTINGS_PRESET)
};

// most people want the same thing as last time
function loadSetup(): Setup {
    try {
        const saved = JSON.parse(localStorage[LocalStorageKey.SoloSetup]);
        const { numBots, botLevel, minClueYear, maxClueYear = TriviaGameSettings.MAX_CLUE_YEAR } = saved;
        const preset = GAME_PRESETS.some(option => option.preset === saved.preset) ? saved.preset : DEFAULT_SETUP.preset;

        return {
            numBots: Number.isInteger(numBots) && numBots >= 0 && numBots <= MAX_BOTS ? numBots : DEFAULT_SETUP.numBots,
            botLevel: isEnumValue(BotLevel, botLevel) ? botLevel : DEFAULT_SETUP.botLevel,
            preset,
            ...(isClueYearRangeValid(minClueYear, maxClueYear) ? { minClueYear, maxClueYear } : getPresetClueYears(preset))
        };
    } catch {
        return DEFAULT_SETUP;
    }
}

function saveSetup(setup: Setup) {
    // "up to now" should still mean that next year
    const maxClueYear = setup.maxClueYear === TriviaGameSettings.MAX_CLUE_YEAR ? undefined : setup.maxClueYear;
    localStorage.setItem(LocalStorageKey.SoloSetup, JSON.stringify({ ...setup, maxClueYear }));
}

interface SoloSetupProps {
    onEditSignature: () => void;
}

// everything there is to decide before playing alone
export default function SoloSetup({ onEditSignature }: SoloSetupProps) {
    const context = useSession();
    const [playerName, setPlayerName] = useState<string>(localStorage[LocalStorageKey.PlayerName] || "");
    const playerNameRef = useRef<HTMLInputElement>(null);
    useFocusOnMount(playerNameRef, !playerName);
    const [setup, setSetup] = useState(loadSetup);
    const [isStarting, setIsStarting] = useState(false);
    const [didTimeOut, setDidTimeOut] = useState(false);

    const canStart = !!playerName.trim();

    const goBack = () => {
        if (!isStarting) {
            setSettingUpSolo(false);
        }
    };

    // there's nowhere to go back to if the next solo game couldn't start
    useBackButton(context.isSettingUpSolo, goBack);

    // the host starts talking right away, so have a voice ready
    useEffect(() => {
        prepareVoice(VoiceType.LocalFeminine).catch(console.error);
    }, []);

    const update = (changes: Partial<Setup>) => setSetup(current => ({ ...current, ...changes }));

    const emitStartSolo = (e: FormEvent) => {
        e.preventDefault();

        if (!canStart || isStarting) {
            return;
        }

        setIsStarting(true);
        setDidTimeOut(false);

        localStorage.setItem(LocalStorageKey.PlayerName, playerName.trim());
        saveSetup(setup);

        // the host starts talking right away, so this can't wait until the game has started
        const voiceSpeed = clampVoiceSpeed(parseFloat(localStorage[LocalStorageKey.SoloVoiceSpeed]));

        socket
            .timeout(START_TIMEOUT_MS)
            .emit(HostSocket.StartSolo, getClientID(), playerName.trim(), { ...setup, voiceSpeed }, (timeoutError: Error | null, success: boolean) => {
                setIsStarting(false);
                setDidTimeOut(!!timeoutError);

                // if it didn't work out, the server already said why
                if (!timeoutError && success) {
                    sendSavedSignature();
                    setSettingUpSolo(false);
                }
            });
    };

    return (
        <Box>
            {context.isSettingUpSolo && <PlayerBackButton label={"Back"} isDisabled={isStarting} onClick={goBack} />}

            <Heading fontSize={"var(--text-message)"} className={"logo-text"}>
                Play solo
            </Heading>

            <form onSubmit={emitStartSolo}>
                <Flex className={"solo-setup"}>
                    <Flex className={"solo-setup-column"}>
                        <Flex alignItems={"flex-end"} gap={"var(--space-together)"}>
                            <FormControl flex={1}>
                                <PlayerNameLabel playerName={playerName} />
                                <Input
                                    ref={playerNameRef}
                                    value={playerName}
                                    onChange={e => setPlayerName(e.target.value)}
                                    placeholder={"Enter your name"}
                                    maxLength={MAX_PLAYER_NAME_LENGTH}
                                    autoCapitalize={"words"}
                                    {...NO_AUTOFILL}
                                    autoCorrect={"off"}
                                    spellCheck={false}
                                    enterKeyHint={"done"}
                                />
                            </FormControl>
                            <SignatureButton onClick={onEditSignature} playerName={playerName} size={"tile"} />
                        </Flex>

                        <Box role={"group"} aria-label={"Number of bots"}>
                            <Text className={"setting-name"} marginBottom={"var(--space-together)"}>
                                Bots to play against
                            </Text>
                            <Flex className={"choices"}>
                                {Array.from({ length: MAX_BOTS + 1 }, (_, numBots) => (
                                    <ChoiceButton
                                        // biome-ignore lint/suspicious/noArrayIndexKey: the index is the number of bots
                                        key={numBots}
                                        isSelected={setup.numBots === numBots}
                                        onClick={() => update({ numBots })}
                                    >
                                        {numBots || "None"}
                                    </ChoiceButton>
                                ))}
                            </Flex>
                        </Box>

                        {setup.numBots > 0 && (
                            <Box role={"group"} aria-label={"How good the bots are"}>
                                <Text className={"setting-name"} marginBottom={"var(--space-together)"}>
                                    How good are they?
                                </Text>
                                <Flex className={"choices"}>
                                    {BOT_LEVELS.map(({ level, name, description }) => (
                                        <ChoiceButton key={level} isSelected={setup.botLevel === level} onClick={() => update({ botLevel: level })}>
                                            {name}
                                            <span className={"choice-description"}>{description}</span>
                                        </ChoiceButton>
                                    ))}
                                </Flex>
                            </Box>
                        )}
                    </Flex>

                    <Flex className={"solo-setup-column"}>
                        <Box role={"group"} aria-label={"Game"}>
                            <Text className={"setting-name"} marginBottom={"var(--space-together)"}>
                                Game
                            </Text>
                            <Flex className={"choices"}>
                                {GAME_PRESETS.map(({ preset, name, description }) => (
                                    <ChoiceButton
                                        key={preset}
                                        isSelected={setup.preset === preset}
                                        onClick={() => update({ preset, ...getPresetClueYears(preset) })}
                                    >
                                        {name}
                                        <span className={"choice-description"}>{description}</span>
                                    </ChoiceButton>
                                ))}
                            </Flex>

                            <Box marginTop={"var(--space-between)"}>
                                <ClueYearSlider
                                    minClueYear={setup.minClueYear}
                                    maxClueYear={setup.maxClueYear}
                                    onChangeEnd={(minClueYear, maxClueYear) => update({ minClueYear, maxClueYear })}
                                />
                            </Box>
                        </Box>

                        <Box className={"stays-on-screen"}>
                            <Button
                                type={"submit"}
                                isDisabled={!canStart}
                                isLoading={isStarting}
                                loadingText={"Starting"}
                                className={"primary-button"}
                                width={"100%"}
                            >
                                Start game
                            </Button>
                        </Box>

                        {didTimeOut && (
                            <Text role={"alert"} className={"error-text"} textAlign={"center"}>
                                Couldn't reach the server. Try again in a moment
                            </Text>
                        )}
                    </Flex>
                </Flex>
            </form>
        </Box>
    );
}
