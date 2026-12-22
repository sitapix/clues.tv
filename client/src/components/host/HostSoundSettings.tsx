import { Box, Button, Select, Text } from "@chakra-ui/react";
import { AudioType, DEFAULT_VOICE_SPEED, HostSocket, MAX_VOICE_SPEED, MIN_VOICE_SPEED, SessionState, VoiceType, VolumeType } from "jparty-shared";
import { useContext, useEffect, useRef, useState } from "react";
import { GoMute, GoPlay, GoUnmute } from "react-icons/go";

import { SettingSlider } from "./HostControls";
import { LayoutContext } from "../common/Layout";
import {
    getAutomaticClassicVoice, getAvailableClassicVoices, getClassicVoiceOverrideURI, getVolume, playAudio, playLocalVoice, playSpeechSynthesisVoice,
    updateClassicVoiceOverrideURI, updateVolume
} from "../../misc/audio";
import { loadLocalVoice } from "../../misc/local-voice";
import { socket } from "../../misc/socket";

const DEFAULT_UNMUTED_VOLUME = 50;
const VOICE_PREVIEW_LINE = "Welcome to j-party! This is how I'll sound.";

const VOICE_SPEED_SLIDER_MAX = 100;
const VOICE_SPEED_SLIDER_STEP = 5;

// each step sounds like the same amount of change, and normal speed ends up right in the middle
function voiceSpeedToSliderPosition(voiceSpeed: number) {
    return Math.round((Math.log(voiceSpeed / MIN_VOICE_SPEED) / Math.log(MAX_VOICE_SPEED / MIN_VOICE_SPEED)) * VOICE_SPEED_SLIDER_MAX);
}

function sliderPositionToVoiceSpeed(sliderPosition: number) {
    const voiceSpeed = MIN_VOICE_SPEED * Math.pow(MAX_VOICE_SPEED / MIN_VOICE_SPEED, sliderPosition / VOICE_SPEED_SLIDER_MAX);
    return Math.round(voiceSpeed * 100) / 100;
}

interface VolumeSliderProps {
    label: string;
    volumeType: VolumeType;
    onChangeEnd?: () => void;
}

function VolumeSlider({ label, volumeType, onChangeEnd }: VolumeSliderProps) {
    // volumes are stored from 0 to 1
    const [volume, setVolume] = useState(Math.round(getVolume(volumeType) * 100));
    const unmutedVolumeRef = useRef(volume || DEFAULT_UNMUTED_VOLUME);

    const selectVolume = (newVolume: number) => {
        setVolume(newVolume);
        updateVolume(volumeType, newVolume / 100);
    }

    const toggleMuted = () => {
        if (volume) {
            unmutedVolumeRef.current = volume;
        }

        selectVolume(volume ? 0 : unmutedVolumeRef.current);
    }

    return (
        <SettingSlider label={label} value={volume} displayValue={volume ? `${volume}%` : "Off"} onChange={selectVolume} onChangeEnd={onChangeEnd}
            button={(
                <button className={"mute-button"} aria-label={`${volume ? "Mute" : "Unmute"} ${label.toLowerCase()}`} onClick={toggleMuted}>
                    {volume ? <GoUnmute size={"1.4em"} /> : <GoMute size={"1.4em"} />}
                </button>
            )} />
    );
}

interface HostSoundSettingsProps {
    voiceType: VoiceType;
    voiceSpeed: number;
    modernVoicesDisabled: boolean;
}

export default function HostSoundSettings({ voiceType, voiceSpeed, modernVoicesDisabled }: HostSoundSettingsProps) {
    const context = useContext(LayoutContext);
    const [voiceSpeedPosition, setVoiceSpeedPosition] = useState(voiceSpeedToSliderPosition(voiceSpeed ?? DEFAULT_VOICE_SPEED));
    const [classicVoiceURI, setClassicVoiceURI] = useState(getClassicVoiceOverrideURI());
    const [classicVoices, setClassicVoices] = useState(getAvailableClassicVoices());

    // don't talk over a game that's already in progress
    const canPreview = context.sessionState === SessionState.Lobby;

    // the server only reads out lines that belong to a game, so these can't be heard ahead of time
    const isModernVoice = !modernVoicesDisabled && ((voiceType === VoiceType.ModernMasculine) || (voiceType === VoiceType.ModernFeminine));

    useEffect(() => {
        setVoiceSpeedPosition(currentPosition => (sliderPositionToVoiceSpeed(currentPosition) === voiceSpeed) ? currentPosition : voiceSpeedToSliderPosition(voiceSpeed));
    }, [voiceSpeed]);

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

    const previewVoice = (previewVoiceType: VoiceType = voiceType, previewVoiceSpeed: number = sliderPositionToVoiceSpeed(voiceSpeedPosition)) => {
        if (!canPreview) {
            return;
        }

        switch (previewVoiceType) {
            case VoiceType.LocalFeminine:
                loadLocalVoice().then(() => playLocalVoice(VOICE_PREVIEW_LINE, previewVoiceSpeed)).catch(console.error);
                break;
            case VoiceType.ModernMasculine:
            case VoiceType.ModernFeminine:
                if (!isModernVoice) {
                    playSpeechSynthesisVoice(previewVoiceType, VOICE_PREVIEW_LINE, previewVoiceSpeed);
                }
                break;
            default:
                playSpeechSynthesisVoice(previewVoiceType, VOICE_PREVIEW_LINE, previewVoiceSpeed);
        }
    }

    const getVoiceOptions = (isMasculine: boolean) => {
        const classicVoiceType = isMasculine ? VoiceType.ClassicMasculine : VoiceType.ClassicFeminine;
        const options: { value: string, label: string }[] = [];

        if (!modernVoicesDisabled) {
            options.push(isMasculine ? { value: VoiceType.ModernMasculine, label: "OpenAI Echo" } : { value: VoiceType.ModernFeminine, label: "OpenAI Nova" });
        }

        if (!isMasculine) {
            options.push({ value: VoiceType.LocalFeminine, label: "Heart" });
        }

        for (const voice of (isMasculine ? classicVoices.masculine : classicVoices.feminine)) {
            options.push({ value: `${classicVoiceType}:${voice.voiceURI}`, label: voice.name });
        }

        return options.map(({ value, label }) => <option key={value} value={value}>{label}</option>);
    }

    const getSelectedVoice = () => {
        if ((voiceType === VoiceType.LocalFeminine) || isModernVoice) {
            return voiceType;
        }

        const isFeminine = (voiceType === VoiceType.ClassicFeminine) || (voiceType === VoiceType.ModernFeminine);
        const classicVoiceType = isFeminine ? VoiceType.ClassicFeminine : VoiceType.ClassicMasculine;
        const hasOverride = (isFeminine ? classicVoices.feminine : classicVoices.masculine).some(voice => voice.voiceURI === classicVoiceURI);
        const voiceURI = hasOverride ? classicVoiceURI : getAutomaticClassicVoice(classicVoiceType)?.voiceURI;

        return voiceURI ? `${classicVoiceType}:${voiceURI}` : "";
    }

    const selectVoice = (value: string) => {
        // classic voices also say which one of the browser's voices to use
        const separatorIndex = value.indexOf(":");
        const newVoiceType = ((separatorIndex < 0) ? value : value.substring(0, separatorIndex)) as VoiceType;

        if (separatorIndex >= 0) {
            const voiceURI = value.substring(separatorIndex + 1);
            setClassicVoiceURI(voiceURI);
            updateClassicVoiceOverrideURI(voiceURI);
        }

        socket.emit(HostSocket.UpdateVoiceType, newVoiceType);
        previewVoice(newVoiceType);
    }

    const selectVoiceSpeed = (sliderPosition: number) => {
        const newVoiceSpeed = sliderPositionToVoiceSpeed(sliderPosition);
        socket.emit(HostSocket.UpdateVoiceSpeed, newVoiceSpeed);
        previewVoice(voiceType, newVoiceSpeed);
    }

    return (
        <Box className={"setting-columns"}>
            <Box className={"setting-group"}>
                <Text className={"setting-group-name"}>Volume</Text>
                <VolumeSlider label={"Everything"} volumeType={VolumeType.Master} />
                <VolumeSlider label={"Music"} volumeType={VolumeType.Music} />
                <VolumeSlider label={"Host"} volumeType={VolumeType.Voice} onChangeEnd={() => previewVoice()} />
                <VolumeSlider label={"Sound effects"} volumeType={VolumeType.SoundEffects} onChangeEnd={() => canPreview && playAudio(AudioType.Buzz)} />
            </Box>

            <Box className={"setting-group"}>
                <Text className={"setting-group-name"}>Host</Text>

                <Box className={"setting"}>
                    <Text className={"setting-name"} marginBottom={"0.5em"}>Voice</Text>
                    <Select aria-label={"Host voice"} isDisabled={context.isSpectator} value={getSelectedVoice()} onChange={(e) => selectVoice(e.target.value)}>
                        <optgroup label={"Masculine"}>{getVoiceOptions(true)}</optgroup>
                        <optgroup label={"Feminine"}>{getVoiceOptions(false)}</optgroup>
                    </Select>
                </Box>

                <SettingSlider label={"Talking speed"} value={voiceSpeedPosition} displayValue={`${sliderPositionToVoiceSpeed(voiceSpeedPosition)}x`}
                    max={VOICE_SPEED_SLIDER_MAX} step={VOICE_SPEED_SLIDER_STEP} isDisabled={context.isSpectator} onChange={setVoiceSpeedPosition} onChangeEnd={selectVoiceSpeed} />

                {canPreview && !isModernVoice && (
                    <Button onClick={() => previewVoice()} className={"secondary-button"} leftIcon={<GoPlay size={"1.2em"} />} width={"100%"}>Hear the host</Button>
                )}
            </Box>
        </Box>
    );
}
