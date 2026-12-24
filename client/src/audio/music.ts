import { AudioType, getEnumValues, VolumeType } from "clues-shared";

import { getAudioContext, getBackgroundOutput, isAudioContextRunning, onAudioContextStateChange } from "./audio-context";
import { createAudio } from "./create-audio";
import { getEffectiveVolume, onVolumeChange } from "./volume";

import GameMusic1MP3 from "../assets/game-music-1.mp3";
import GameMusic2MP3 from "../assets/game-music-2.mp3";
import GameMusic3MP3 from "../assets/game-music-3.mp3";
import LobbyMusicM4A from "../assets/lobby-music.m4a";
import ThinkingMusicMP3 from "../assets/thinking-music.mp3";

// music fades from one track to the next, and there's only ever one playing at a time

const musicAudios: { [key in AudioType]?: HTMLAudioElement } = {
    [AudioType.LobbyMusic]: createAudio(LobbyMusicM4A),
    [AudioType.GameMusic]: createAudio(GameMusic1MP3),
    [AudioType.GameMusic2]: createAudio(GameMusic2MP3),
    [AudioType.GameMusic3]: createAudio(GameMusic3MP3),
    [AudioType.ThinkingMusic]: createAudio(ThinkingMusicMP3)
};

const MUSIC_AUDIO_TYPES = getEnumValues(AudioType).filter(audioType => musicAudios[audioType]);

const GAME_MUSIC_ROTATION: AudioType[] = [AudioType.GameMusic, AudioType.GameMusic2, AudioType.GameMusic3];
let currentGameMusicAudioType: AudioType = AudioType.GameMusic;

const MUSIC_FADE_IN_DURATION_MS = 800;
const MUSIC_FADE_OUT_DURATION_MS = 800;
const MUSIC_FADE_TICK_MS = 50;
const THINKING_MUSIC_ENDING_SEC = 5;

// how far into the thinking music its last chord is. that's the sound of time running out
export const THINKING_MUSIC_SEC = 30;

const musicFadeLevels: { [key in AudioType]?: number } = {
    [AudioType.LobbyMusic]: 0,
    [AudioType.GameMusic]: 0,
    [AudioType.GameMusic2]: 0,
    [AudioType.GameMusic3]: 0,
    [AudioType.ThinkingMusic]: 0
};

let currentMusicAudioType: AudioType | undefined;
let musicFadeInterval: ReturnType<typeof setTimeout> | undefined;

let pendingMusicAudioType: AudioType | undefined;

let musicPlaying = false;
const muteStateListeners = new Set<(muted: boolean) => void>();

let musicEndingAfterCurrentTrack = false;

// once this is set, the current track is the last one
export function setMusicEndingAfterCurrentTrack(ending: boolean) {
    musicEndingAfterCurrentTrack = ending;
}

const MUSIC_SILENCE_GRACE_MS = 500;
let musicSilenceTimeout: ReturnType<typeof setTimeout> | undefined;

// when time runs out for whoever's thinking
let thinkingMusicEndTimeMs: number | undefined;

export function setThinkingMusicEndTime(endTimeMs: number) {
    thinkingMusicEndTimeMs = endTimeMs;
}

// skips the beginning if there isn't enough time for all of it, so that it always ends right on time
function getThinkingMusicStartSec() {
    if (thinkingMusicEndTimeMs === undefined) {
        return 0;
    }

    const remainingSec = (thinkingMusicEndTimeMs - Date.now()) / 1000;
    return Math.min(Math.max(THINKING_MUSIC_SEC - remainingSec, 0), THINKING_MUSIC_SEC);
}

// whatever was playing when the game was paused
let pausedMusicAudios: HTMLAudioElement[] | undefined;

// whatever should be playing once the game isn't paused anymore, if that's something else
let queuedMusicAudioType: AudioType | undefined;

export function setMusicPaused(paused: boolean) {
    if (paused === !!pausedMusicAudios) {
        return;
    }

    if (paused) {
        pausedMusicAudios = Object.values(musicAudios).filter(audio => !!audio && !audio.paused);
        pausedMusicAudios.forEach(audio => audio.pause());
        return;
    }

    const audios = pausedMusicAudios || [];
    pausedMusicAudios = undefined;

    const currentMusicAudio = currentMusicAudioType !== undefined ? musicAudios[currentMusicAudioType] : undefined;
    audios.filter(audio => audio === currentMusicAudio).forEach(audio => audio.play().catch(() => recomputeMusicPlaying()));

    if (queuedMusicAudioType !== undefined) {
        const audioType = queuedMusicAudioType;
        queuedMusicAudioType = undefined;
        playMusic(audioType);
    }
}

// nobody can hear anything until the browser allows it, even if there's a track playing
function isAnyMusicPlaying() {
    return isAudioContextRunning() && Object.values(musicAudios).some(audio => !!audio && !audio.paused);
}

function setMusicPlaying(playing: boolean) {
    if (playing === musicPlaying) {
        return;
    }

    musicPlaying = playing;
    muteStateListeners.forEach(listener => listener(!musicPlaying));
}

function recomputeMusicPlaying() {
    if (isAnyMusicPlaying()) {
        if (musicSilenceTimeout) {
            clearTimeout(musicSilenceTimeout);
            musicSilenceTimeout = undefined;
        }

        setMusicPlaying(true);
        return;
    }

    if (musicEndingAfterCurrentTrack || pausedMusicAudios) {
        return;
    }

    // nothing's playing right now. wait out a short grace period before considering ourselves muted, so that
    // momentary silence between tracks doesn't briefly reveal the mute icon
    if (!musicPlaying || musicSilenceTimeout) {
        return;
    }

    musicSilenceTimeout = setTimeout(() => {
        musicSilenceTimeout = undefined;

        if (!isAnyMusicPlaying()) {
            setMusicPlaying(false);
        }
    }, MUSIC_SILENCE_GRACE_MS);
}

for (const audio of Object.values(musicAudios)) {
    if (!audio) {
        continue;
    }

    audio.addEventListener("playing", recomputeMusicPlaying);
    audio.addEventListener("pause", recomputeMusicPlaying);
    audio.addEventListener("ended", recomputeMusicPlaying);
}

onAudioContextStateChange(recomputeMusicPlaying);

musicAudios[AudioType.ThinkingMusic]?.addEventListener("ended", () => {
    if (pendingMusicAudioType !== undefined) {
        const nextAudioType = pendingMusicAudioType;
        pendingMusicAudioType = undefined;
        playMusic(nextAudioType);
    }
});

GAME_MUSIC_ROTATION.forEach((audioType, rotationIndex) => {
    musicAudios[audioType]?.addEventListener("ended", () => {
        const nextAudioType = GAME_MUSIC_ROTATION[(rotationIndex + 1) % GAME_MUSIC_ROTATION.length] ?? AudioType.GameMusic;

        currentGameMusicAudioType = nextAudioType;

        if (currentMusicAudioType === audioType) {
            playMusic(nextAudioType);
        }
    });
});

export function subscribeToMuteState(listener: (muted: boolean) => void) {
    muteStateListeners.add(listener);
    listener(!musicPlaying);

    return () => {
        muteStateListeners.delete(listener);
    };
}

const BASE_VOLUME = 0.5;

// how loud each file is, so that no track is louder than it should be. to measure one: ffmpeg -i <file> -af ebur128 -f null -
const MUSIC_LOUDNESS_LUFS: { [key in AudioType]?: number } = {
    [AudioType.LobbyMusic]: -21.5,
    [AudioType.GameMusic]: -9.5,
    [AudioType.GameMusic2]: -9.2,
    [AudioType.GameMusic3]: -10.4,
    [AudioType.ThinkingMusic]: -21.8
};
const TARGET_LOUDNESS_LUFS = -21.8;

// people are reading and thinking during the game, so its music is a little quieter
const GAME_MUSIC_OFFSET_DB = -3;

function getLoudnessGain(audioType: AudioType) {
    const offsetDb = GAME_MUSIC_ROTATION.includes(audioType) ? GAME_MUSIC_OFFSET_DB : 0;
    return 10 ** ((TARGET_LOUDNESS_LUFS + offsetDb - (MUSIC_LOUDNESS_LUFS[audioType] ?? TARGET_LOUDNESS_LUFS)) / 20);
}

const MUSIC_VOLUME_TIME_CONSTANT_SEC = 0.02;

const musicGains = new Map<AudioType, GainNode>();

// an audio element can only be connected once, and it's silent everywhere else after that
function connectMusic(audioType: AudioType, musicAudio: HTMLAudioElement) {
    if (musicGains.has(audioType)) {
        return;
    }

    const context = getAudioContext();
    const gain = context.createGain();
    gain.gain.value = 0;

    context.createMediaElementSource(musicAudio).connect(gain).connect(getBackgroundOutput());
    musicGains.set(audioType, gain);
}

function applyMusicVolume(audioType: AudioType) {
    const volume = getEffectiveVolume(VolumeType.Music, BASE_VOLUME * (musicFadeLevels[audioType] ?? 0)) * getLoudnessGain(audioType);
    musicGains.get(audioType)?.gain.setTargetAtTime(volume, getAudioContext().currentTime, MUSIC_VOLUME_TIME_CONSTANT_SEC);
}

function tickMusicFade() {
    let anyStillFading = false;

    for (const audioType of MUSIC_AUDIO_TYPES) {
        const target = audioType === currentMusicAudioType ? 1 : 0;
        const level = musicFadeLevels[audioType] ?? 0;

        if (level === target) {
            continue;
        }

        const durationMs = target > level ? MUSIC_FADE_IN_DURATION_MS : MUSIC_FADE_OUT_DURATION_MS;
        const step = durationMs > 0 ? MUSIC_FADE_TICK_MS / durationMs : 1;
        const newLevel = target > level ? Math.min(level + step, 1) : Math.max(level - step, 0);

        musicFadeLevels[audioType] = newLevel;
        applyMusicVolume(audioType);

        // this track is done fading out, so it can stop playing for real
        if (newLevel === 0) {
            musicAudios[audioType]?.pause();
        }

        if (newLevel !== target) {
            anyStillFading = true;
        }
    }

    if (!anyStillFading && musicFadeInterval) {
        clearInterval(musicFadeInterval);
        musicFadeInterval = undefined;
    }
}

onVolumeChange(() => {
    MUSIC_AUDIO_TYPES.forEach(applyMusicVolume);
});

// fades out whatever is playing right now
export function stopMusic() {
    currentMusicAudioType = undefined;
    pendingMusicAudioType = undefined;
    queuedMusicAudioType = undefined;

    if (!musicFadeInterval) {
        musicFadeInterval = setInterval(tickMusicFade, MUSIC_FADE_TICK_MS);
    }
}

export function playMusic(audioType: AudioType) {
    if (audioType === AudioType.GameMusic) {
        audioType = currentGameMusicAudioType;
    }

    if (musicEndingAfterCurrentTrack && GAME_MUSIC_ROTATION.includes(audioType)) {
        return;
    }

    const musicAudio = musicAudios[audioType];
    if (!musicAudio) {
        return;
    }

    if (pausedMusicAudios) {
        queuedMusicAudioType = audioType;
        return;
    }

    // let thinking music play its last few notes. if everyone finished early, it fades out like any other music
    const thinkingMusic = musicAudios[AudioType.ThinkingMusic];
    const isThinkingMusicEnding = !!thinkingMusic && !thinkingMusic.paused && thinkingMusic.duration - thinkingMusic.currentTime <= THINKING_MUSIC_ENDING_SEC;
    if (audioType !== AudioType.ThinkingMusic && isThinkingMusicEnding) {
        pendingMusicAudioType = audioType;
        return;
    }

    currentMusicAudioType = audioType;
    pendingMusicAudioType = undefined;

    connectMusic(audioType, musicAudio);

    if (musicAudio.paused || !musicAudio.currentTime) {
        applyMusicVolume(audioType);

        // game music tracks don't loop themselves; their "ended" listeners chain to the next track in the rotation
        musicAudio.loop = audioType === AudioType.LobbyMusic;

        if (audioType === AudioType.ThinkingMusic) {
            musicAudio.currentTime = getThinkingMusicStartSec();
        }

        musicAudio.play().catch(() => recomputeMusicPlaying());
    }

    if (!musicFadeInterval) {
        musicFadeInterval = setInterval(tickMusicFade, MUSIC_FADE_TICK_MS);
    }
}
