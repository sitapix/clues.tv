import { AudioType, getEnumValues, VolumeType } from "jparty-shared";

import { createAudio } from "./create-audio";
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
    [AudioType.AllWagerCategoryRevealed]: createAudio(AllWagerCategoryRevealedMP3)
};

const DEFAULT_BASE_VOLUME = 0.75;

// override per-track if a particular mp3 is unusually loud or quiet
const baseVolumeOverrides: { [key in AudioType]?: number } = {
    [AudioType.LongApplause]: 0.5,
    [AudioType.CorrectDecision]: 0.2,
    [AudioType.IncorrectDecision]: 0.2,
    [AudioType.AllWagerCategoryRevealed]: 0.4
};

onVolumeChange(() => {
    for (const audioType of getEnumValues(AudioType)) {
        const soundEffectAudio = soundEffectAudios[audioType];
        if (soundEffectAudio) {
            soundEffectAudio.volume = getEffectiveVolume(VolumeType.SoundEffects, baseVolumeOverrides[audioType] ?? DEFAULT_BASE_VOLUME);
        }
    }
});

export function playSoundEffect(audioType: AudioType) {
    const soundEffectAudio = soundEffectAudios[audioType];
    if (!soundEffectAudio) {
        return;
    }

    // correct decision sound effect should take priority over any other that might be playing right now
    if (audioType === AudioType.CorrectDecision) {
        soundEffectAudios[AudioType.ClueResponseSubmitted]?.pause();
        soundEffectAudios[AudioType.WagerResponseSubmitted]?.pause();
    }

    soundEffectAudio.currentTime = 0;

    // browsers won't play anything until the user interacts with the page. that's what the mute icon is for
    soundEffectAudio.play().catch(() => {});
}

let soundEffectsUnlocked = false;

// iphones only play what's been played by a tap before. call this from one, and every sound effect gets to play by itself from then on
export function unlockSoundEffects() {
    if (soundEffectsUnlocked) {
        return;
    }

    soundEffectsUnlocked = true;

    for (const soundEffectAudio of Object.values(soundEffectAudios)) {
        if (!soundEffectAudio?.paused) {
            continue;
        }

        const reset = () => {
            soundEffectAudio.pause();
            soundEffectAudio.muted = false;
        };

        soundEffectAudio.muted = true;
        soundEffectAudio.play().then(reset, reset);
    }
}

// this is done by pausing it. it'll always be restarted the next time it plays anyway
export function stopSoundEffect(audioType: AudioType) {
    soundEffectAudios[audioType]?.pause();
}
