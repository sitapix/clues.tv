import { AudioType, HostServerSocket, type PauseReason, ServerSocket, SessionState, SessionTimeoutType, TriviaClueBonus, type VoiceType } from "clues-shared";
import { useEffect, useEffectEvent, useState } from "react";

import { resumeAudioContext } from "./audio-context";
import { getSpeechSynthesisVoices } from "./classic-voices";
import { playMusic, setMusicEndingAfterCurrentTrack, setMusicPaused, setThinkingMusicEndTime, subscribeToMuteState, THINKING_MUSIC_SEC } from "./music";
import { loadSoundEffects, playSoundEffect, stopSoundEffect } from "./sound-effects";
import { prepareVoice, speak, stopVoice, unlockVoiceAudio } from "./voice";
import { useActionWindow } from "../session/action-window";
import { onServerEvents } from "../session/server-events";

// everything that the host's computer plays out loud. the server decides when anyone speaks and when most sound effects play. the music follows
// along with whatever is on screen, and so does anything that has to be right on time, like the countdown

const COUNTDOWN_SEC = 5;

// there's no point in counting down a window that's barely longer than the countdown
const MIN_COUNTDOWN_WINDOW_MS = 8000;

const VOICE_PREVIEW_LINE = "Welcome to Clues! This is how I'll sound.";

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
    loadSoundEffects();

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

function useMusic(sessionState: SessionState, clueBonus: TriviaClueBonus | undefined) {
    const { type, closeTimeMs = 0, isOpen, isOnHold } = useActionWindow() ?? {};
    const isThinking =
        !!isOpen && type === SessionTimeoutType.ResponseWindow && sessionState === SessionState.ClueResponse && clueBonus === TriviaClueBonus.AllWager;

    // the thinking music ends when time runs out. if there's more time than music, it has to wait
    const [isTimeForThinkingMusic, setIsTimeForThinkingMusic] = useState(false);

    useEffect(() => {
        if (!isThinking) {
            setIsTimeForThinkingMusic(false);
            return;
        }

        if (isOnHold) {
            return;
        }

        setThinkingMusicEndTime(closeTimeMs);

        const delayMs = closeTimeMs - THINKING_MUSIC_SEC * 1000 - Date.now();
        const timeout = setTimeout(() => setIsTimeForThinkingMusic(true), Math.max(delayMs, 0));
        return () => clearTimeout(timeout);
    }, [isThinking, isOnHold, closeTimeMs]);

    if (sessionState === SessionState.Lobby) {
        return AudioType.LobbyMusic;
    }

    return isThinking && isTimeForThinkingMusic ? AudioType.ThinkingMusic : AudioType.GameMusic;
}

// the thinking music already lets everyone know when time's almost up
function useActionWindowSounds(hasCountdown: boolean) {
    const actionWindow = useActionWindow();
    const { type, openTimeMs = 0, closeTimeMs = 0 } = actionWindow ?? {};
    const isOpen = !!actionWindow?.isOpen && !actionWindow.isOnHold;
    const areBuzzersOpen = isOpen && type === SessionTimeoutType.BuzzWindow;
    const isCountingDown = isOpen && hasCountdown && type === SessionTimeoutType.ResponseWindow && closeTimeMs - openTimeMs >= MIN_COUNTDOWN_WINDOW_MS;

    useEffect(() => {
        if (areBuzzersOpen) {
            playSoundEffect(AudioType.BuzzersOpen);
        }
    }, [areBuzzersOpen]);

    useEffect(() => {
        if (!isCountingDown) {
            return;
        }

        const timeouts = [...Array(COUNTDOWN_SEC)]
            .map((_, i) => closeTimeMs - (i + 1) * 1000 - Date.now())
            .filter(delayMs => delayMs >= 0)
            .map(delayMs => setTimeout(() => playSoundEffect(AudioType.CountdownTick), delayMs));

        return () => timeouts.forEach(timeout => clearTimeout(timeout));
    }, [isCountingDown, closeTimeMs]);
}

export function useHostAudio(sessionState: SessionState, clueBonus: TriviaClueBonus | undefined, isAtHome: boolean = false) {
    // keep this in sync with whether audio is actually playing, so that nobody's told to turn on the sound while it's on
    const [isMuted, setIsMuted] = useState(true);
    const music = useMusic(sessionState, clueBonus);

    useActionWindowSounds(music !== AudioType.ThinkingMusic);

    useEffect(startServerAudio, []);
    useEffect(() => subscribeToMuteState(setIsMuted), []);

    // nobody asked for any music yet. the first click still turns on the sound, so it starts as soon as there's a lobby
    useEffect(() => setMusicPaused(isAtHome), [isAtHome]);

    useEffect(() => {
        const isGameOver = sessionState === SessionState.GameOver;
        setMusicEndingAfterCurrentTrack(isGameOver);

        if (!isGameOver) {
            stopSoundEffect(AudioType.LongApplause);
        }

        playMusic(music);
    }, [sessionState, music]);

    const unlockAudio = useEffectEvent(() => {
        // some keys don't count, like escape. trying anyway would waste our only chance to unlock the voice
        if (navigator.userActivation?.hasBeenActive === false) {
            return;
        }

        // the voice is separate from the music, so it could still be blocked while there's music playing
        unlockVoiceAudio();

        if (isMuted) {
            resumeAudioContext();
            playMusic(music);
        }
    });

    // sound is always on, but most browsers won't play any until someone interacts with the page. so the very first click or key turns it on,
    // no matter what it was for
    useEffect(() => {
        const listener = () => unlockAudio();
        window.addEventListener("click", listener);
        window.addEventListener("keydown", listener);

        return () => {
            window.removeEventListener("click", listener);
            window.removeEventListener("keydown", listener);
        };
    }, []);

    return { isMuted };
}

export function previewVoice(voiceType: VoiceType, voiceSpeed: number) {
    prepareVoice(voiceType)
        .then(() => speak(voiceType, VOICE_PREVIEW_LINE, voiceSpeed))
        .catch(console.error);
}

export function previewSoundEffects() {
    playSoundEffect(AudioType.Buzz);
}
