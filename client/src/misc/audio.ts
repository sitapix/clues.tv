
import { AudioType, DEFAULT_VOICE_SPEED, HostSocket, VoiceType, VolumeType } from "jparty-shared";

import { isMobile } from "react-device-detect";

import { synthesizeLocalVoice } from "./local-voice";
import { socket } from "./socket";
import { LocalStorageKey } from "./ui-constants";

import GameMusic1MP3 from "../assets/game-music-1.mp3";
import GameMusic2MP3 from "../assets/game-music-2.mp3";
import GameMusic3MP3 from "../assets/game-music-3.mp3";
import LobbyMusicMP3 from "../assets/lobby-music.mp3";
import ThinkingMusicMP3 from "../assets/thinking-music.mp3";

import BuzzWindowTimeoutMP3 from "../assets/buzz-window-timeout.mp3";
import ApplauseMP3 from "../assets/applause.mp3";
import LongApplauseMP3 from "../assets/long-applause.mp3";
import BuzzMP3 from "../assets/buzz.mp3";
import ClueResponseSubmittedMP3 from "../assets/clue-response-submitted.mp3";
import WagerResponseSubmittedMP3 from "../assets/wager-response-submitted.mp3";
import CorrectDecisionMP3 from "../assets/correct-decision.mp3";
import IncorrectDecisionMP3 from "../assets/incorrect-decision.mp3";
import ClueSelectedMP3 from "../assets/clue-selected.mp3";
import FoundWagerBonusMP3 from "../assets/found-wager-bonus.mp3";
import AllWagerCategoryRevealedMP3 from "../assets/all-wager-category-revealed.mp3";

// phones never play any of these, so don't make them download it all
function createAudio(src: string) {
    const audio = new Audio();
    audio.preload = isMobile ? "none" : "auto";
    audio.src = src;

    return audio;
}

const musicAudios: { [key in AudioType]?: HTMLAudioElement } = {
    [AudioType.LobbyMusic]: createAudio(LobbyMusicMP3),
    [AudioType.GameMusic]: createAudio(GameMusic1MP3),
    [AudioType.GameMusic2]: createAudio(GameMusic2MP3),
    [AudioType.GameMusic3]: createAudio(GameMusic3MP3),
    [AudioType.ThinkingMusic]: createAudio(ThinkingMusicMP3)
};

const GAME_MUSIC_ROTATION = [AudioType.GameMusic, AudioType.GameMusic2, AudioType.GameMusic3];
let currentGameMusicAudioType = GAME_MUSIC_ROTATION[0];

const MUSIC_FADE_IN_DURATION_MS = 800;
const MUSIC_FADE_OUT_DURATION_MS = 800;
const MUSIC_FADE_TICK_MS = 50;
const THINKING_MUSIC_ENDING_SEC = 5;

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

export function setMusicEndingAfterCurrentTrack(ending: boolean) {
    musicEndingAfterCurrentTrack = ending;
}

const MUSIC_SILENCE_GRACE_MS = 500;
let musicSilenceTimeout: ReturnType<typeof setTimeout> | undefined;

// whatever was playing when the game was paused
let pausedMusicAudios: HTMLAudioElement[] | undefined;

// whatever should be playing once the game isn't paused anymore, if that's something else
let queuedMusicAudioType: AudioType | undefined;

// the server repeats whatever the host was saying, so there's no need to hold on to that
export function setAudioPaused(paused: boolean) {
    if (paused === !!pausedMusicAudios) {
        return;
    }

    if (paused) {
        pausedMusicAudios = Object.values(musicAudios).filter(audio => !!audio && !audio.paused);
        pausedMusicAudios.forEach(audio => audio.pause());
        stopVoiceInProgress();
        return;
    }

    const audios = pausedMusicAudios || [];
    pausedMusicAudios = undefined;

    const currentMusicAudio = (currentMusicAudioType !== undefined) ? musicAudios[currentMusicAudioType] : undefined;
    audios.filter(audio => audio === currentMusicAudio).forEach(audio => audio.play().catch(() => recomputeMusicPlaying()));

    if (queuedMusicAudioType !== undefined) {
        const audioType = queuedMusicAudioType;
        queuedMusicAudioType = undefined;
        playAudio(audioType);
    }
}

function isAnyMusicPlaying() {
    return Object.values(musicAudios).some((audio) => !!audio && !audio.paused);
}

function setMusicPlaying(playing: boolean) {
    if (playing === musicPlaying) {
        return;
    }

    musicPlaying = playing;
    muteStateListeners.forEach((listener) => listener(!musicPlaying));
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

musicAudios[AudioType.ThinkingMusic]?.addEventListener("ended", () => {
    if (pendingMusicAudioType !== undefined) {
        const nextAudioType = pendingMusicAudioType;
        pendingMusicAudioType = undefined;
        playAudio(nextAudioType);
    }
});

GAME_MUSIC_ROTATION.forEach((audioType, rotationIndex) => {
    musicAudios[audioType]?.addEventListener("ended", () => {
        const nextAudioType = GAME_MUSIC_ROTATION[(rotationIndex + 1) % GAME_MUSIC_ROTATION.length];

        currentGameMusicAudioType = nextAudioType;

        if (currentMusicAudioType === audioType) {
            playAudio(nextAudioType);
        }
    });
});

export function isAudioMuted() {
    return !musicPlaying;
}

export function subscribeToMuteState(listener: (muted: boolean) => void) {
    muteStateListeners.add(listener);
    listener(!musicPlaying);

    return () => {
        muteStateListeners.delete(listener);
    };
}

// sound FX
const soundEffectAudios: { [key in AudioType]?: HTMLAudioElement } = {
    [AudioType.BuzzWindowTimeout]: createAudio(BuzzWindowTimeoutMP3),
    [AudioType.Applause]: createAudio(ApplauseMP3),
    [AudioType.LongApplause]: createAudio(LongApplauseMP3),
    [AudioType.Buzz]: createAudio(BuzzMP3),
    [AudioType.ClueResponseSubmitted]: createAudio(ClueResponseSubmittedMP3),
    [AudioType.WagerResponseSubmitted]: createAudio(WagerResponseSubmittedMP3),
    [AudioType.CorrectDecision]: createAudio(CorrectDecisionMP3),
    [AudioType.IncorrectDecision]: createAudio(IncorrectDecisionMP3),
    [AudioType.ClueSelected]: createAudio(ClueSelectedMP3),
    [AudioType.FoundWagerBonus]: createAudio(FoundWagerBonusMP3),
    [AudioType.AllWagerCategoryRevealed]: createAudio(AllWagerCategoryRevealedMP3),
};

const NEUTRAL_VOLUME = 0.5;
const DEFAULT_VOLUME = NEUTRAL_VOLUME;

const baseVolumes: { [key in VolumeType]?: number } = {
    [VolumeType.Music]: 0.5,
    [VolumeType.SoundEffects]: 0.75,
    [VolumeType.Voice]: 0.75
};

// override per-track if a particular mp3 is unusually loud or quiet
const baseVolumeOverrides: { [key in AudioType]?: number } = {
    [AudioType.GameMusic]: 0.05625,
    [AudioType.GameMusic2]: 0.05625,
    [AudioType.GameMusic3]: 0.05625,
    [AudioType.ThinkingMusic]: 0.25,
    [AudioType.LongApplause]: 0.5,
    [AudioType.CorrectDecision]: 0.2,
    [AudioType.IncorrectDecision]: 0.2,
    [AudioType.AllWagerCategoryRevealed]: 0.4,
};

function getBaseVolume(audioType: AudioType) {
    const override = baseVolumeOverrides[audioType];
    if (override !== undefined) {
        return override;
    }

    if (musicAudios[audioType]) {
        return baseVolumes[VolumeType.Music] ?? 1;
    }

    if (soundEffectAudios[audioType]) {
        return baseVolumes[VolumeType.SoundEffects] ?? 1;
    }

    return 1;
}

let currentVoiceAudio: HTMLAudioElement | undefined;

export function getVolume(volumeType: VolumeType) {
    const volume = parseFloat(localStorage.getItem(volumeType) || `${DEFAULT_VOLUME}`);
    if (isNaN(volume)) {
        return DEFAULT_VOLUME;
    }

    return volume;
}

function getVolumeGain(volumeType: VolumeType) {
    return getVolume(volumeType) / NEUTRAL_VOLUME;
}

function clampVolume(volume: number) {
    return Math.max(0, Math.min(1, volume));
}

function getEffectiveVolume(volumeType: VolumeType, baseVolume: number) {
    return clampVolume(baseVolume * getVolumeGain(volumeType) * getVolumeGain(VolumeType.Master));
}

function applyVoiceVolume() {
    if (currentVoiceAudio) {
        currentVoiceAudio.volume = getEffectiveVolume(VolumeType.Voice, baseVolumes[VolumeType.Voice] ?? 1);
    }
}

function applyMusicVolume(audioType: AudioType) {
    const musicAudio = musicAudios[audioType];
    if (musicAudio) {
        musicAudio.volume = getEffectiveVolume(VolumeType.Music, getBaseVolume(audioType) * (musicFadeLevels[audioType] ?? 0));
    }
}

function tickMusicFade() {
    let anyStillFading = false;

    for (const audioTypeKey of Object.keys(musicAudios)) {
        const audioType = parseInt(audioTypeKey) as AudioType;
        const target = (audioType === currentMusicAudioType) ? 1 : 0;
        const level = musicFadeLevels[audioType] ?? 0;

        if (level === target) {
            continue;
        }

        const durationMs = (target > level) ? MUSIC_FADE_IN_DURATION_MS : MUSIC_FADE_OUT_DURATION_MS;
        const step = (durationMs > 0) ? (MUSIC_FADE_TICK_MS / durationMs) : 1;
        const newLevel = (target > level) ? Math.min(level + step, 1) : Math.max(level - step, 0);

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

export function updateVolume(volumeType: VolumeType, volume: number) {
    localStorage.setItem(volumeType, `${volume}`);

    for (const audioTypeKey of Object.keys(musicAudios)) {
        applyMusicVolume(parseInt(audioTypeKey) as AudioType);
    }

    for (const audioTypeKey of Object.keys(soundEffectAudios)) {
        const audioType = parseInt(audioTypeKey) as AudioType;
        const audio = soundEffectAudios[audioType];
        if (audio) {
            audio.volume = getEffectiveVolume(VolumeType.SoundEffects, getBaseVolume(audioType));
        }
    }

    applyVoiceVolume();
}

// make sure all of our audios default to this client's current volume settings
updateVolume(VolumeType.Master, getVolume(VolumeType.Master));
updateVolume(VolumeType.Music, getVolume(VolumeType.Music));
updateVolume(VolumeType.SoundEffects, getVolume(VolumeType.SoundEffects));

export function playAudio(audioType: AudioType) {
    if (audioType === AudioType.GameMusic) {
        audioType = currentGameMusicAudioType;
    }

    if (musicEndingAfterCurrentTrack && GAME_MUSIC_ROTATION.includes(audioType)) {
        return;
    }

    const musicAudio = musicAudios[audioType];
    if (musicAudio && pausedMusicAudios) {
        queuedMusicAudioType = audioType;
        return;
    }

    if (musicAudio) {
        // let thinking music play its last few notes. if everyone finished early, it fades out like any other music
        const thinkingMusic = musicAudios[AudioType.ThinkingMusic];
        const isThinkingMusicEnding = !!thinkingMusic && !thinkingMusic.paused && ((thinkingMusic.duration - thinkingMusic.currentTime) <= THINKING_MUSIC_ENDING_SEC);
        if ((audioType !== AudioType.ThinkingMusic) && isThinkingMusicEnding) {
            pendingMusicAudioType = audioType;
            return;
        }

        currentMusicAudioType = audioType;
        pendingMusicAudioType = undefined;

        if (musicAudio.paused || !musicAudio.currentTime) {
            applyMusicVolume(audioType);

            // game music tracks don't loop themselves; their "ended" listeners chain to the next track in the rotation
            musicAudio.loop = (audioType === AudioType.LobbyMusic);

            if (audioType === AudioType.ThinkingMusic) {
                musicAudio.currentTime = 0;
            }

            musicAudio.play().catch(() => recomputeMusicPlaying());
        }

        if (!musicFadeInterval) {
            musicFadeInterval = setInterval(tickMusicFade, MUSIC_FADE_TICK_MS);
        }

        return;
    }

    const soundEffectAudio = soundEffectAudios[audioType];
    if (soundEffectAudio) {
        // correct decision sound effect should take priority over any other that might be playing right now
        if (audioType === AudioType.CorrectDecision) {
            soundEffectAudios[AudioType.ClueResponseSubmitted]?.pause();
            soundEffectAudios[AudioType.WagerResponseSubmitted]?.pause();
        }

        soundEffectAudio.currentTime = 0;

        // browsers won't play anything until the user interacts with the page. that's what the mute icon is for
        soundEffectAudio.play().catch(() => { });
    }
}

// audio "stop" is done by pausing the audio. it'll always be restarted the next time it plays anyway
export function stopAudio(audioType: AudioType) {
    if (audioType === AudioType.GameMusic) {
        audioType = currentGameMusicAudioType;
    }

    const musicAudio = musicAudios[audioType];
    if (musicAudio) {
        if (currentMusicAudioType === audioType) {
            currentMusicAudioType = undefined;
        }

        musicFadeLevels[audioType] = 0;
        musicAudio.pause();
    }

    soundEffectAudios[audioType]?.pause();
}

const FEMININE_VOICE_NAME_HINTS = [
    "female", "zira", "hazel", "susan", "heera", "catherine", "samantha", "victoria", "karen", "moira", "tessa",
    "fiona", "kate", "serena", "allison", "ava", "nicky", "zoe", "aria", "jenny", "michelle", "libby", "sonia",
    "natasha", "clara", "emma", "olivia", "amber", "ashley", "elizabeth", "emily", "jane", "molly", "sara",
    "stephanie", "salli", "joanna", "kendra", "kimberly", "ivy", "anna", "flo", "sandy", "shelley", "martha"
];

const MASCULINE_VOICE_NAME_HINTS = [
    "male", "david", "mark", "george", "james", "richard", "ravi", "sean", "alex", "daniel", "fred", "aaron",
    "arthur", "gordon", "rishi", "oliver", "liam", "ryan", "guy", "christopher", "eric", "brandon", "jacob",
    "roger", "steffan", "thomas", "william", "matthew", "grandpa", "reed", "eddy"
];

export interface ClassicVoiceGroups {
    masculine: SpeechSynthesisVoice[];
    feminine: SpeechSynthesisVoice[];
}

export function getSpeechSynthesisVoices(): SpeechSynthesisVoice[] {
    if (!window.speechSynthesis) {
        return [];
    }

    try {
        return window.speechSynthesis.getVoices() || [];
    }
    catch (e) {
        return [];
    }
}

export function getAvailableClassicVoices(): ClassicVoiceGroups {
    const groups: ClassicVoiceGroups = { masculine: [], feminine: [] };

    const seenVoiceURIs = new Set<string>();

    for (const voice of getSpeechSynthesisVoices()) {
        if (!voice.lang.toLowerCase().startsWith("en") || seenVoiceURIs.has(voice.voiceURI)) {
            continue;
        }

        seenVoiceURIs.add(voice.voiceURI);

        const name = voice.name.toLowerCase();

        // check feminine hints first: "female" contains "male"
        if (FEMININE_VOICE_NAME_HINTS.some(hint => name.includes(hint))) {
            groups.feminine.push(voice);
        }
        else if (MASCULINE_VOICE_NAME_HINTS.some(hint => name.includes(hint))) {
            groups.masculine.push(voice);
        }
    }

    for (const group of [groups.masculine, groups.feminine]) {
        group.sort((a: SpeechSynthesisVoice, b: SpeechSynthesisVoice) => a.name.localeCompare(b.name));
    }

    return groups;
}

export function getClassicVoiceOverrideURI(): string {
    return localStorage[LocalStorageKey.ClassicVoiceURI] || "";
}

export function updateClassicVoiceOverrideURI(voiceURI: string) {
    if (voiceURI) {
        localStorage[LocalStorageKey.ClassicVoiceURI] = voiceURI;
    }
    else {
        localStorage.removeItem(LocalStorageKey.ClassicVoiceURI);
    }
}

// these Google voices will only be available while using Chrome. use them if we possibly can, the alternative default will be whatever
// is built in to this client's device
const PREFERRED_CLASSIC_VOICE_URIS: { [key in VoiceType]?: string } = {
    [VoiceType.ClassicMasculine]: "Google UK English Male",
    [VoiceType.ClassicFeminine]: "Google UK English Female"
};

export function getAutomaticClassicVoice(voiceType: VoiceType) {
    const voiceGroups = getAvailableClassicVoices();
    const voiceGroup = (voiceType === VoiceType.ClassicFeminine) ? voiceGroups.feminine : voiceGroups.masculine;
    const preferredVoiceURI = PREFERRED_CLASSIC_VOICE_URIS[voiceType];

    return voiceGroup.find(voice => voice.voiceURI === preferredVoiceURI) || voiceGroup[0];
}

function getSpeechSynthesisVoice(voiceType: VoiceType) {
    const voices = getSpeechSynthesisVoices();
    if (!voices.length) {
        return;
    }

    const overrideURI = getClassicVoiceOverrideURI();
    if (overrideURI) {
        const overrideVoice = voices.find(voice => voice.voiceURI === overrideURI);
        if (overrideVoice) {
            return overrideVoice;
        }
    }

    return getAutomaticClassicVoice(voiceType) || voices[0];
}

const SPEECH_SYNTHESIS_START_DELAY_MS = 400;

let speechSynthesisStartTimeout: ReturnType<typeof setTimeout> | undefined;

// each voice line gets its own token. anything that finishes late can use it to check whether it's still the current one
let currentVoiceToken = 0;

function stopVoiceInProgress() {
    currentVoiceToken++;
    clearInterval(utteranceStartedInterval);

    if (speechSynthesisStartTimeout) {
        clearTimeout(speechSynthesisStartTimeout);
        speechSynthesisStartTimeout = undefined;
    }

    if (currentVoiceAudio) {
        // detach the handlers before pausing so that interrupting a stream doesn't trigger the fallback voice
        currentVoiceAudio.onended = null;
        currentVoiceAudio.onerror = null;
        currentVoiceAudio.pause();
        currentVoiceAudio = undefined;
    }

    window.speechSynthesis?.cancel();
}

const modernVoiceAudio = new Audio();
let modernVoiceAudioUnlocked = false;

// a tiny silent wav
const SILENT_AUDIO_DATA_URI = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

export function unlockVoiceAudio() {
    if (modernVoiceAudioUnlocked) {
        return;
    }

    modernVoiceAudioUnlocked = true;

    if (!modernVoiceAudio.paused) {
        return;
    }

    modernVoiceAudio.src = SILENT_AUDIO_DATA_URI;
    modernVoiceAudio.play().catch(() => {});
}

export function playOpenAIVoice(voiceType: VoiceType, voiceLine: string, voiceSpeed: number = DEFAULT_VOICE_SPEED) {
    stopVoiceInProgress();

    // stream the audio straight from the server so playback can begin before the whole file is ready
    const sessionName = localStorage[LocalStorageKey.SessionName] || "";
    const src = `/api/voice?sessionName=${encodeURIComponent(sessionName)}&voiceType=${voiceType}&voiceLine=${encodeURIComponent(voiceLine)}`;

    // if the API stream fails for some reason: fall back to the browser's built-in voice
    playVoiceAudio(src, voiceLine, voiceSpeed, () => playSpeechSynthesisVoice(voiceType, voiceLine, voiceSpeed));
}

let localVoiceObjectURL: string | undefined;

export async function playLocalVoice(voiceLine: string, voiceSpeed: number = DEFAULT_VOICE_SPEED) {
    stopVoiceInProgress();

    const voiceToken = currentVoiceToken;
    const playFallbackVoice = () => playSpeechSynthesisVoice(VoiceType.ClassicFeminine, voiceLine, voiceSpeed);

    try {
        const audioBlob = await synthesizeLocalVoice(voiceLine);

        // another voice line started while this one was being generated
        if (voiceToken !== currentVoiceToken) {
            return;
        }

        if (localVoiceObjectURL) {
            URL.revokeObjectURL(localVoiceObjectURL);
        }

        localVoiceObjectURL = URL.createObjectURL(audioBlob);
        playVoiceAudio(localVoiceObjectURL, voiceLine, voiceSpeed, playFallbackVoice);
    }
    catch (e) {
        if (voiceToken === currentVoiceToken) {
            console.error(e);
            playFallbackVoice();
        }
    }
}

function playVoiceAudio(src: string, voiceLine: string, voiceSpeed: number, playFallbackVoice: () => void) {
    const voiceToken = currentVoiceToken;
    const audio = modernVoiceAudio;

    audio.onended = () => {
        socket.emit(HostSocket.UpdateVoiceDuration, voiceLine, 0);
    }

    audio.onerror = playFallbackVoice;

    audio.src = src;
    audio.defaultPlaybackRate = voiceSpeed;
    audio.playbackRate = voiceSpeed;

    currentVoiceAudio = audio;

    applyVoiceVolume();

    // if playback was blocked for some reason: fall back to the built-in voice
    // (being interrupted by the next voice line counts as a failure too, and we definitely don't want to talk over that)
    audio.play().catch(() => {
        if (voiceToken === currentVoiceToken) {
            playFallbackVoice();
        }
    });
}

let utteranceStarted = false;
let utteranceStartedInterval: ReturnType<typeof setTimeout> | undefined;

const MAX_UTTERANCE_RETRIES = 3;

export function playSpeechSynthesisVoice(voiceType: VoiceType, voiceLine: string, voiceSpeed: number = DEFAULT_VOICE_SPEED) {
    stopVoiceInProgress();
    speechSynthesisStartTimeout = setTimeout(() => playSpeechSynthesisVoiceInternal(voiceType, voiceLine, voiceSpeed), SPEECH_SYNTHESIS_START_DELAY_MS);
}

function playSpeechSynthesisVoiceInternal(voiceType: VoiceType, voiceLine: string, voiceSpeed: number, retryCount: number = 0) {
    stopVoiceInProgress();

    // if we can't speak, don't tell the server that we're done. it'll wait for about as long as it takes to read this line instead
    const voice = getSpeechSynthesisVoice(voiceType);
    if (!voice || (retryCount >= MAX_UTTERANCE_RETRIES)) {
        return;
    }

    const utterance = new SpeechSynthesisUtterance(voiceLine);

    utterance.volume = getEffectiveVolume(VolumeType.Voice, baseVolumes[VolumeType.Voice] ?? 1);
    utterance.voice = voice;
    utterance.rate = voiceSpeed;
    utterance.onstart = () => {
        utteranceStarted = true;
        clearInterval(utteranceStartedInterval);
    }
    utterance.onend = () => {
        // this utterance has ended so our new duration should be... nothing cause we're done!
        socket.emit(HostSocket.UpdateVoiceDuration, voiceLine, 0);
    }
    utterance.onerror = (e) => {
        console.log(e);
    }

    utteranceStartedInterval = setInterval(() => {
        if (!utteranceStarted) {
            // utterances randomly fail to start once in a while... not much I can do about an external API so just manually solving this
            // by recursing in order to retry the failed voice line
            playSpeechSynthesisVoiceInternal(voiceType, voiceLine, voiceSpeed, retryCount + 1);
        }
    }, 500);

    utteranceStarted = false;
    window.speechSynthesis.speak(utterance);
}