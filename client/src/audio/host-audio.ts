import { AudioType, HostServerSocket, type PauseReason, ServerSocket, SessionState, TriviaClueBonus, type VoiceType } from "jparty-shared";
import { useEffect, useState } from "react";

import { getSpeechSynthesisVoices } from "./classic-voices";
import { playMusic, setMusicEndingAfterCurrentTrack, setMusicPaused, subscribeToMuteState } from "./music";
import { playSoundEffect, stopSoundEffect } from "./sound-effects";
import { prepareVoice, speak, stopVoice, unlockVoiceAudio } from "./voice";
import { onServerEvents } from "../session/server-events";

// everything that the host's computer plays out loud. the server decides when anyone speaks and when a sound effect plays,
// and the music follows along with whatever is on screen

const VOICE_PREVIEW_LINE = "Welcome to j-party! This is how I'll sound.";

function handleUpdatePaused(pauseReason: PauseReason | null | undefined) {
    setMusicPaused(!!pauseReason);

    // the server repeats whatever the host was saying, so there's no need to hold on to that
    if (pauseReason) {
        stopVoice();
    }
}

function startServerAudio() {
    // these can take a moment to load, so ask for them ahead of time
    getSpeechSynthesisVoices();

    return onServerEvents({
        [ServerSocket.UpdatePaused]: handleUpdatePaused,
        [HostServerSocket.PlayAudio]: (audioType: AudioType) => playSoundEffect(audioType),
        [HostServerSocket.PlayVoice]: (voiceType: VoiceType, voiceLine: string, streamAudio?: boolean, voiceSpeed?: number) =>
            speak(voiceType, voiceLine, voiceSpeed, streamAudio),
        [HostServerSocket.UpdateVoiceType]: (voiceType: VoiceType) => {
            prepareVoice(voiceType).catch(console.error);
        }
    });
}

function getMusic(sessionState: SessionState, clueBonus: TriviaClueBonus | undefined, isResponseWindowOpen: boolean) {
    if (sessionState === SessionState.Lobby) {
        return AudioType.LobbyMusic;
    }

    const isThinking = isResponseWindowOpen && sessionState === SessionState.ClueResponse && clueBonus === TriviaClueBonus.AllWager;
    return isThinking ? AudioType.ThinkingMusic : AudioType.GameMusic;
}

export function useHostAudio(sessionState: SessionState, clueBonus: TriviaClueBonus | undefined, isResponseWindowOpen: boolean) {
    // keep this in sync with whether audio is actually playing, so that nobody's told to turn on the sound while it's on
    const [isMuted, setIsMuted] = useState(true);
    const music = getMusic(sessionState, clueBonus, isResponseWindowOpen);

    useEffect(startServerAudio, []);
    useEffect(() => subscribeToMuteState(setIsMuted), []);

    useEffect(() => {
        const isGameOver = sessionState === SessionState.GameOver;
        setMusicEndingAfterCurrentTrack(isGameOver);

        if (!isGameOver) {
            stopSoundEffect(AudioType.LongApplause);
        }

        playMusic(music);
    }, [sessionState, music]);

    // browsers won't play anything until someone interacts with the page
    const unlockAudio = () => {
        playMusic(music);
        unlockVoiceAudio();
    };

    return { isMuted, unlockAudio };
}

export function previewVoice(voiceType: VoiceType, voiceSpeed: number) {
    prepareVoice(voiceType)
        .then(() => speak(voiceType, VOICE_PREVIEW_LINE, voiceSpeed))
        .catch(console.error);
}

export function previewSoundEffects() {
    playSoundEffect(AudioType.Buzz);
}
