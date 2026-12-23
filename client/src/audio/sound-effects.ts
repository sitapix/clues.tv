import { AudioType, getEnumValues, VolumeType } from "jparty-shared";

import { getAudioContext, getBackgroundOutput, isAudioContextRunning } from "./audio-context";
import { getEffectiveVolume, onVolumeChange } from "./volume";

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
import BuzzersOpenMP3 from "../assets/buzzers-open.mp3";
import CountdownTickMP3 from "../assets/countdown-tick.mp3";
import BoardFillMP3 from "../assets/board-fill.mp3";

interface SoundEffect {
    src: string;
    // these make up for how loud each file is, so that the buzzer is the loudest and the countdown is the quietest
    gainDb: number;
    // the host might talk over this
    isBackground?: boolean;
}

const SOUND_EFFECTS: { [key in AudioType]?: SoundEffect } = {
    [AudioType.Buzz]: { src: BuzzMP3, gainDb: -5 },
    [AudioType.AllWagerCategoryRevealed]: { src: AllWagerCategoryRevealedMP3, gainDb: -10 },
    [AudioType.FoundWagerBonus]: { src: FoundWagerBonusMP3, gainDb: -1 },
    [AudioType.CorrectDecision]: { src: CorrectDecisionMP3, gainDb: -7.5 },
    [AudioType.IncorrectDecision]: { src: IncorrectDecisionMP3, gainDb: -8.5 },
    [AudioType.BuzzWindowTimeout]: { src: BuzzWindowTimeoutMP3, gainDb: 0 },
    [AudioType.Applause]: { src: ApplauseMP3, gainDb: 5, isBackground: true },
    [AudioType.LongApplause]: { src: LongApplauseMP3, gainDb: -2, isBackground: true },
    [AudioType.ClueSelected]: { src: ClueSelectedMP3, gainDb: -6 },
    [AudioType.ClueResponseSubmitted]: { src: ClueResponseSubmittedMP3, gainDb: -6 },
    [AudioType.WagerResponseSubmitted]: { src: WagerResponseSubmittedMP3, gainDb: -7 },
    [AudioType.BoardFill]: { src: BoardFillMP3, gainDb: -12 },
    [AudioType.BuzzersOpen]: { src: BuzzersOpenMP3, gainDb: -7 },
    [AudioType.CountdownTick]: { src: CountdownTickMP3, gainDb: -6 }
};

const BASE_VOLUME = 0.75;
const SILENCE_THRESHOLD = 0.003;
const STOP_TIME_CONSTANT_SEC = 0.05;

interface LoadedSoundEffect {
    buffer: AudioBuffer;
    startSec: number;
}

const loadedSoundEffects = new Map<AudioType, LoadedSoundEffect>();
const loadingAudioTypes = new Set<AudioType>();

const playingSoundEffects = new Map<AudioType, { source: AudioBufferSourceNode; gain: GainNode }>();

function getGain(soundEffect: SoundEffect) {
    return (10 ** (soundEffect.gainDb / 20) * getEffectiveVolume(VolumeType.SoundEffects, BASE_VOLUME)) / BASE_VOLUME;
}

onVolumeChange(() => {
    for (const [audioType, { gain }] of playingSoundEffects) {
        const soundEffect = SOUND_EFFECTS[audioType];
        if (soundEffect) {
            gain.gain.value = getGain(soundEffect);
        }
    }
});

// every mp3 starts with a bit of silence, which would make it late
function getStartSec(buffer: AudioBuffer) {
    const channels = [...Array(buffer.numberOfChannels)].map((_, channel) => buffer.getChannelData(channel));

    for (let i = 0; i < buffer.length; i++) {
        if (channels.some(samples => Math.abs(samples[i] ?? 0) > SILENCE_THRESHOLD)) {
            return i / buffer.sampleRate;
        }
    }

    return 0;
}

async function loadSoundEffect(audioType: AudioType, src: string) {
    if (loadedSoundEffects.has(audioType) || loadingAudioTypes.has(audioType)) {
        return;
    }

    loadingAudioTypes.add(audioType);

    try {
        const response = await fetch(src);
        if (!response.ok) {
            throw new Error(`couldn't load sound effect: ${response.status}`);
        }

        const buffer = await getAudioContext().decodeAudioData(await response.arrayBuffer());
        loadedSoundEffects.set(audioType, { buffer, startSec: getStartSec(buffer) });
    } finally {
        loadingAudioTypes.delete(audioType);
    }
}

export function loadSoundEffects() {
    for (const audioType of getEnumValues(AudioType)) {
        const soundEffect = SOUND_EFFECTS[audioType];
        if (soundEffect) {
            loadSoundEffect(audioType, soundEffect.src).catch(console.error);
        }
    }
}

export function playSoundEffect(audioType: AudioType) {
    const soundEffect = SOUND_EFFECTS[audioType];
    if (!soundEffect) {
        return;
    }

    // a late sound effect is worse than none at all, so only the next one gets to play
    const loadedSoundEffect = loadedSoundEffects.get(audioType);
    if (!loadedSoundEffect) {
        loadSoundEffect(audioType, soundEffect.src).catch(console.error);
        return;
    }

    // browsers won't play anything until the user interacts with the page, and then they'd play everything they missed at once
    if (!isAudioContextRunning()) {
        return;
    }

    // correct decision sound effect should take priority over any other that might be playing right now
    if (audioType === AudioType.CorrectDecision) {
        stopSoundEffect(AudioType.ClueResponseSubmitted);
        stopSoundEffect(AudioType.WagerResponseSubmitted);
    }

    stopSoundEffect(audioType);

    const context = getAudioContext();
    const gain = context.createGain();
    gain.gain.value = getGain(soundEffect);
    gain.connect(soundEffect.isBackground ? getBackgroundOutput() : context.destination);

    const source = context.createBufferSource();
    source.buffer = loadedSoundEffect.buffer;
    source.connect(gain);
    source.onended = () => {
        gain.disconnect();

        if (playingSoundEffects.get(audioType)?.source === source) {
            playingSoundEffects.delete(audioType);
        }
    };

    playingSoundEffects.set(audioType, { source, gain });
    source.start(0, loadedSoundEffect.startSec);
}

// fades out quickly, because cutting it off would make a click
export function stopSoundEffect(audioType: AudioType) {
    const playing = playingSoundEffects.get(audioType);
    if (!playing) {
        return;
    }

    playingSoundEffects.delete(audioType);

    const { currentTime } = getAudioContext();
    playing.gain.gain.setTargetAtTime(0, currentTime, STOP_TIME_CONSTANT_SEC);
    playing.source.stop(currentTime + STOP_TIME_CONSTANT_SEC * 6);
}
