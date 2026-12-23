import { Box, Button, Select, Text } from "@chakra-ui/react";
import { HostSocket, isEnumValue, MAX_VOICE_SPEED, MIN_VOICE_SPEED, SessionState, VoiceType, VolumeType } from "jparty-shared";
import { useEffect, useRef, useState } from "react";
import { GoMute, GoPlay, GoUnmute } from "react-icons/go";

import { SettingSlider } from "./HostControls";
import { getAutomaticClassicVoice, getAvailableClassicVoices, getClassicVoiceOverrideURI, updateClassicVoiceOverrideURI } from "../../audio/classic-voices";
import { previewSoundEffects, previewVoice } from "../../audio/host-audio";
import { getVolume, updateVolume } from "../../audio/volume";
import { socket } from "../../misc/socket";
import { useSession } from "../../session/session-context";

const DEFAULT_UNMUTED_VOLUME = 50;

const VOICE_SPEED_SLIDER_MAX = 100;
const VOICE_SPEED_SLIDER_STEP = 5;

// each step sounds like the same amount of change, and normal speed ends up right in the middle
function voiceSpeedToSliderPosition(voiceSpeed: number) {
    return Math.round((Math.log(voiceSpeed / MIN_VOICE_SPEED) / Math.log(MAX_VOICE_SPEED / MIN_VOICE_SPEED)) * VOICE_SPEED_SLIDER_MAX);
}

function sliderPositionToVoiceSpeed(sliderPosition: number) {
    const voiceSpeed = MIN_VOICE_SPEED * (MAX_VOICE_SPEED / MIN_VOICE_SPEED) ** (sliderPosition / VOICE_SPEED_SLIDER_MAX);
    return Math.round(voiceSpeed * 100) / 100;
}

interface VolumeSliderProps {
    label: string;
    volumeType: VolumeType;
    onChangeEnd?: (() => void) | undefined;
}

export function VolumeSlider({ label, volumeType, onChangeEnd }: VolumeSliderProps) {
    // volumes are stored from 0 to 1
    const [volume, setVolume] = useState(Math.round(getVolume(volumeType) * 100));
    const unmutedVolumeRef = useRef(volume || DEFAULT_UNMUTED_VOLUME);

    const selectVolume = (newVolume: number) => {
        setVolume(newVolume);
        updateVolume(volumeType, newVolume / 100);
    };

    const toggleMuted = () => {
        if (volume) {
            unmutedVolumeRef.current = volume;
        }

        selectVolume(volume ? 0 : unmutedVolumeRef.current);
    };

    return (
        <SettingSlider
            label={label}
            value={volume}
            displayValue={volume ? `${volume}%` : "Off"}
            onChange={selectVolume}
            onChangeEnd={onChangeEnd}
            button={
                <button type={"button"} className={"mute-button"} aria-label={`${volume ? "Mute" : "Unmute"} ${label.toLowerCase()}`} onClick={toggleMuted}>
                    {volume ? <GoUnmute size={"1.4em"} /> : <GoMute size={"1.4em"} />}
                </button>
            }
        />
    );
}

interface VoiceSpeedSliderProps {
    onSelect?: (voiceSpeed: number) => void;
}

export function VoiceSpeedSlider({ onSelect }: VoiceSpeedSliderProps) {
    const { voiceSpeed, isSpectator } = useSession();
    const [position, setPosition] = useState(voiceSpeedToSliderPosition(voiceSpeed));

    useEffect(() => {
        setPosition(currentPosition => (sliderPositionToVoiceSpeed(currentPosition) === voiceSpeed ? currentPosition : voiceSpeedToSliderPosition(voiceSpeed)));
    }, [voiceSpeed]);

    const selectVoiceSpeed = (sliderPosition: number) => {
        const newVoiceSpeed = sliderPositionToVoiceSpeed(sliderPosition);
        socket.emit(HostSocket.UpdateVoiceSpeed, newVoiceSpeed);
        onSelect?.(newVoiceSpeed);
    };

    return (
        <SettingSlider
            label={"Talking speed"}
            value={position}
            displayValue={`${sliderPositionToVoiceSpeed(position)}x`}
            max={VOICE_SPEED_SLIDER_MAX}
            step={VOICE_SPEED_SLIDER_STEP}
            isDisabled={isSpectator}
            onChange={setPosition}
            onChangeEnd={selectVoiceSpeed}
        />
    );
}

export default function HostSoundSettings() {
    const context = useSession();
    const { voiceType, voiceSpeed, modernVoicesDisabled } = context;
    const [classicVoiceURI, setClassicVoiceURI] = useState(getClassicVoiceOverrideURI());
    const [classicVoices, setClassicVoices] = useState(getAvailableClassicVoices());

    // don't talk over a game that's already in progress
    const canPreview = context.sessionState === SessionState.Lobby;

    // the server only reads out lines that belong to a game, so these can't be heard ahead of time
    const isStreamed = (type: VoiceType) => !modernVoicesDisabled && (type === VoiceType.ModernMasculine || type === VoiceType.ModernFeminine);
    const isModernVoice = isStreamed(voiceType);

    // speech synthesis voices can load in asynchronously after the page does
    useEffect(() => {
        if (!window.speechSynthesis) {
            return;
        }

        const handleVoicesChanged = () => setClassicVoices(getAvailableClassicVoices());

        handleVoicesChanged();
        window.speechSynthesis.addEventListener("voiceschanged", handleVoicesChanged);

        return () => window.speechSynthesis.removeEventListener("voiceschanged", handleVoicesChanged);
    }, []);

    const attemptPreviewVoice = (previewVoiceType: VoiceType = voiceType, previewVoiceSpeed: number = voiceSpeed) => {
        if (canPreview && !isStreamed(previewVoiceType)) {
            previewVoice(previewVoiceType, previewVoiceSpeed);
        }
    };

    const getVoiceOptions = (isMasculine: boolean) => {
        const classicVoiceType = isMasculine ? VoiceType.ClassicMasculine : VoiceType.ClassicFeminine;
        const options: { value: string; label: string }[] = [];

        if (!modernVoicesDisabled) {
            options.push(isMasculine ? { value: VoiceType.ModernMasculine, label: "OpenAI Echo" } : { value: VoiceType.ModernFeminine, label: "OpenAI Nova" });
        }

        if (!isMasculine) {
            options.push({ value: VoiceType.LocalFeminine, label: "Heart" });
        }

        for (const voice of isMasculine ? classicVoices.masculine : classicVoices.feminine) {
            options.push({ value: `${classicVoiceType}:${voice.voiceURI}`, label: voice.name });
        }

        return options.map(({ value, label }) => (
            <option key={value} value={value}>
                {label}
            </option>
        ));
    };

    const getSelectedVoice = () => {
        if (voiceType === VoiceType.LocalFeminine || isModernVoice) {
            return voiceType;
        }

        const isFeminine = voiceType === VoiceType.ClassicFeminine || voiceType === VoiceType.ModernFeminine;
        const classicVoiceType = isFeminine ? VoiceType.ClassicFeminine : VoiceType.ClassicMasculine;
        const hasOverride = (isFeminine ? classicVoices.feminine : classicVoices.masculine).some(voice => voice.voiceURI === classicVoiceURI);
        const voiceURI = hasOverride ? classicVoiceURI : getAutomaticClassicVoice(classicVoiceType)?.voiceURI;

        return voiceURI ? `${classicVoiceType}:${voiceURI}` : "";
    };

    const selectVoice = (value: string) => {
        // classic voices also say which one of the browser's voices to use
        const separatorIndex = value.indexOf(":");
        const newVoiceType = separatorIndex < 0 ? value : value.substring(0, separatorIndex);
        if (!isEnumValue(VoiceType, newVoiceType)) {
            return;
        }

        if (separatorIndex >= 0) {
            const voiceURI = value.substring(separatorIndex + 1);
            setClassicVoiceURI(voiceURI);
            updateClassicVoiceOverrideURI(voiceURI);
        }

        socket.emit(HostSocket.UpdateVoiceType, newVoiceType);
        attemptPreviewVoice(newVoiceType);
    };

    return (
        <Box className={"setting-columns"}>
            <Box className={"setting-group"}>
                <Text className={"setting-group-name"}>Volume</Text>
                <VolumeSlider label={"Everything"} volumeType={VolumeType.Master} />
                <VolumeSlider label={"Music"} volumeType={VolumeType.Music} />
                <VolumeSlider label={"Host"} volumeType={VolumeType.Voice} onChangeEnd={() => attemptPreviewVoice()} />
                <VolumeSlider label={"Sound effects"} volumeType={VolumeType.SoundEffects} onChangeEnd={() => canPreview && previewSoundEffects()} />
            </Box>

            <Box className={"setting-group"}>
                <Text className={"setting-group-name"}>Host</Text>

                <Box className={"setting"}>
                    <Text className={"setting-name"} marginBottom={"0.5em"}>
                        Voice
                    </Text>
                    <Select aria-label={"Host voice"} isDisabled={context.isSpectator} value={getSelectedVoice()} onChange={e => selectVoice(e.target.value)}>
                        <optgroup label={"Masculine"}>{getVoiceOptions(true)}</optgroup>
                        <optgroup label={"Feminine"}>{getVoiceOptions(false)}</optgroup>
                    </Select>
                </Box>

                <VoiceSpeedSlider onSelect={newVoiceSpeed => attemptPreviewVoice(voiceType, newVoiceSpeed)} />

                {canPreview && !isModernVoice && (
                    <Button onClick={() => attemptPreviewVoice()} className={"secondary-button"} leftIcon={<GoPlay size={"1.2em"} />} width={"100%"}>
                        Hear the host
                    </Button>
                )}
            </Box>
        </Box>
    );
}
