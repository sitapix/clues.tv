import { DEFAULT_VOICE_SPEED, HostSocket, VoiceType, VolumeType } from "clues-shared";

import { setHostSpeaking } from "./audio-context";
import { getSpeechSynthesisVoice } from "./classic-voices";
import { estimateRemainingVoiceMs, type SpokenWord } from "./voice-progress";
import { getEffectiveVolume, onVolumeChange } from "./volume";
import { socket } from "../misc/socket";
import { BUZZER_OPEN_DELAY_MS, LocalStorageKey } from "../misc/ui-constants";

// the host's voice. only one line can be spoken at a time, so a new one always interrupts the last

const BASE_VOICE_VOLUME = 0.75;

// hearing that a line is over is always better than guessing, so give that a chance to get there first
const VOICE_END_SLACK_SEC = 0.4;

let currentVoiceAudio: HTMLAudioElement | undefined;

function getVoiceVolume() {
    return getEffectiveVolume(VolumeType.Voice, BASE_VOICE_VOLUME);
}

function applyVoiceVolume() {
    if (currentVoiceAudio) {
        const volume = getVoiceVolume();
        currentVoiceAudio.volume = volume;

        // iphones ignore the volume, but they can still turn it off
        currentVoiceAudio.muted = !volume;
    }
}

onVolumeChange(applyVoiceVolume);

// which engine speaks depends on the voice. modern voices are streamed from the server, as long as it's able to
export function speak(voiceType: VoiceType, voiceLine: string, voiceSpeed: number = DEFAULT_VOICE_SPEED, streamAudio: boolean = false) {
    if (streamAudio) {
        playOpenAIVoice(voiceType, voiceLine, voiceSpeed);
    } else if (voiceType === VoiceType.LocalFeminine) {
        playLocalVoice(voiceLine, voiceSpeed);
    } else {
        playSpeechSynthesisVoice(voiceType, voiceLine, voiceSpeed);
    }
}

// it knows how to say thousands of names, and not everyone needs it. older phones also can't read some of it, so it can't be part of everything else.
// they get the built-in voice instead
const importLocalVoice = () => import("../misc/local-voice");

// download the local voice ahead of time so that it's ready for its first line
export async function prepareVoice(voiceType: VoiceType) {
    if (voiceType === VoiceType.LocalFeminine) {
        const { loadLocalVoice } = await importLocalVoice();
        await loadLocalVoice();
    }
}

const SPEECH_SYNTHESIS_START_DELAY_MS = 400;

let speechSynthesisStartTimeout: ReturnType<typeof setTimeout> | undefined;

// each voice line gets its own token. anything that finishes late can use it to check whether it's still the current one
let currentVoiceToken = 0;

export function stopVoice() {
    currentVoiceToken++;
    setHostSpeaking(false);
    clearInterval(utteranceStartedInterval);

    if (speechSynthesisStartTimeout) {
        clearTimeout(speechSynthesisStartTimeout);
        speechSynthesisStartTimeout = undefined;
    }

    if (currentVoiceAudio) {
        // detach the handlers before pausing so that interrupting a stream doesn't trigger the fallback voice
        currentVoiceAudio.onplaying = null;
        currentVoiceAudio.ondurationchange = null;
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

// safari never finds out how long a stream is, and it doesn't even notice when one is over. that goes for every browser on an iphone too
const canFollowStreams = !navigator.vendor.startsWith("Apple");

async function playOpenAIVoice(voiceType: VoiceType, voiceLine: string, voiceSpeed: number) {
    stopVoice();

    // stream the audio straight from the server so playback can begin before the whole file is ready
    const sessionName = localStorage[LocalStorageKey.SessionName] || "";
    const src = `/api/voice?sessionName=${encodeURIComponent(sessionName)}&voiceType=${voiceType}&voiceLine=${encodeURIComponent(voiceLine)}`;

    // if the API stream fails for some reason: fall back to the browser's built-in voice
    const playFallbackVoice = () => playSpeechSynthesisVoice(voiceType, voiceLine, voiceSpeed);

    if (canFollowStreams) {
        playVoiceAudio(src, voiceLine, voiceSpeed, playFallbackVoice);
        return;
    }

    // it starts a little later this way, but that's a lot better than everyone waiting for a host who's already done
    const voiceToken = currentVoiceToken;

    try {
        const response = await fetch(src);
        const audioBlob = await response.blob();

        if (voiceToken !== currentVoiceToken) {
            return;
        }

        if (!response.ok || !audioBlob.size) {
            throw new Error(`there's no audio for this voice line (${response.status})`);
        }

        playVoiceAudio(getVoiceObjectURL(audioBlob), voiceLine, voiceSpeed, playFallbackVoice);
    } catch (e) {
        if (voiceToken === currentVoiceToken) {
            console.error(e);
            playFallbackVoice();
        }
    }
}

let voiceObjectURL: string | undefined;

function getVoiceObjectURL(audioBlob: Blob) {
    if (voiceObjectURL) {
        URL.revokeObjectURL(voiceObjectURL);
    }

    voiceObjectURL = URL.createObjectURL(audioBlob);
    return voiceObjectURL;
}

async function playLocalVoice(voiceLine: string, voiceSpeed: number) {
    stopVoice();

    const voiceToken = currentVoiceToken;
    const playFallbackVoice = () => playSpeechSynthesisVoice(VoiceType.ClassicFeminine, voiceLine, voiceSpeed);

    try {
        const { synthesizeLocalVoice } = await importLocalVoice();
        const audioBlob = await synthesizeLocalVoice(voiceLine);

        // another voice line started while this one was being generated
        if (voiceToken !== currentVoiceToken) {
            return;
        }

        // we have the whole line with the silence trimmed off. nobody should have to wait much longer than that
        playVoiceAudio(getVoiceObjectURL(audioBlob), voiceLine, voiceSpeed, playFallbackVoice, BUZZER_OPEN_DELAY_MS / 1000);
    } catch (e) {
        if (voiceToken === currentVoiceToken) {
            console.error(e);
            playFallbackVoice();
        }
    }
}

function playVoiceAudio(src: string, voiceLine: string, voiceSpeed: number, playFallbackVoice: () => void, endSlackSec = VOICE_END_SLACK_SEC) {
    const voiceToken = currentVoiceToken;
    const audio = modernVoiceAudio;

    let isPlaying = false;

    // without this, the server would wait for twice as long as it takes if it never heard that we're done
    const reportDuration = () => {
        if (isPlaying && Number.isFinite(audio.duration)) {
            const remainingSec = (audio.duration - audio.currentTime) / audio.playbackRate;
            socket.emit(HostSocket.UpdateVoiceDuration, voiceLine, remainingSec + endSlackSec);
        }
    };

    audio.onplaying = () => {
        isPlaying = true;
        setHostSpeaking(true);
        reportDuration();
    };

    // nobody knows how long a stream is until all of it is here, which is usually a couple of seconds before it's over
    audio.ondurationchange = reportDuration;

    audio.onended = () => {
        setHostSpeaking(false);
        socket.emit(HostSocket.UpdateVoiceDuration, voiceLine, 0);
    };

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

// the closer we are to the end, the better we can tell when it is. nobody needs to know any sooner than this
const MAX_ESTIMATE_MS = 2500;

function playSpeechSynthesisVoice(voiceType: VoiceType, voiceLine: string, voiceSpeed: number) {
    stopVoice();
    speechSynthesisStartTimeout = setTimeout(() => playSpeechSynthesisVoiceInternal(voiceType, voiceLine, voiceSpeed), SPEECH_SYNTHESIS_START_DELAY_MS);
}

function playSpeechSynthesisVoiceInternal(voiceType: VoiceType, voiceLine: string, voiceSpeed: number, retryCount: number = 0) {
    stopVoice();

    // if we can't speak, don't tell the server that we're done. it'll wait for about as long as it takes to read this line instead
    const voice = getSpeechSynthesisVoice(voiceType);
    if (!voice || retryCount >= MAX_UTTERANCE_RETRIES) {
        return;
    }

    const voiceToken = currentVoiceToken;

    // some of these voices would say "quote" out loud
    const utterance = new SpeechSynthesisUtterance(voiceLine.replaceAll('"', ""));

    // an interrupted utterance only finds out later, and someone else might be speaking by then
    const finishSpeaking = () => {
        if (voiceToken === currentVoiceToken) {
            setHostSpeaking(false);
        }
    };

    utterance.volume = getVoiceVolume();
    utterance.voice = voice;
    utterance.rate = voiceSpeed;
    utterance.onstart = () => {
        utteranceStarted = true;
        clearInterval(utteranceStartedInterval);
        setHostSpeaking(voiceToken === currentVoiceToken);
    };

    const words: SpokenWord[] = [];

    utterance.onboundary = e => {
        if (voiceToken !== currentVoiceToken || e.name !== "word") {
            return;
        }

        words.push({ charIndex: e.charIndex, timeMs: performance.now() });

        const remainingMs = estimateRemainingVoiceMs(utterance.text, words);
        if (remainingMs !== undefined && remainingMs < MAX_ESTIMATE_MS) {
            socket.emit(HostSocket.UpdateVoiceDuration, voiceLine, remainingMs / 1000 + VOICE_END_SLACK_SEC);
        }
    };

    utterance.onend = () => {
        finishSpeaking();

        // this utterance has ended so our new duration should be... nothing cause we're done!
        socket.emit(HostSocket.UpdateVoiceDuration, voiceLine, 0);
    };
    utterance.onerror = e => {
        finishSpeaking();
        console.log(e);
    };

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
