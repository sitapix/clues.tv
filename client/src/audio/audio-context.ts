// music and sound effects are mixed by the browser's audio engine. it can play sounds on top of each other without any delay, and unlike an audio
// element's own volume, its volumes work on iphones too
//
// only create this on a screen that makes noise. phones that are just buzzers don't need it

const DUCKED_LEVEL = 0.4;
const DUCK_TIME_CONSTANT_SEC = 0.08;

// slow enough that the background doesn't jump up in between two sentences
const UNDUCK_TIME_CONSTANT_SEC = 0.5;

let audioContext: AudioContext | undefined;
let backgroundGain: GainNode | undefined;
let isHostSpeaking = false;

const stateListeners = new Set<() => void>();

export function getAudioContext() {
    if (audioContext) {
        return audioContext;
    }

    // otherwise iphones treat this like a ringtone, and the silent switch turns it off
    const { audioSession } = navigator as Navigator & { audioSession?: { type: string } };
    if (audioSession) {
        audioSession.type = "playback";
    }

    audioContext = new AudioContext({ latencyHint: "interactive" });
    audioContext.addEventListener("statechange", () => stateListeners.forEach(listener => listener()));

    // browsers don't allow any sound until someone interacts with the page. a phone call can also take it away again later
    for (const eventType of ["click", "keydown", "touchend"]) {
        window.addEventListener(eventType, resumeAudioContext, { capture: true, passive: true });
    }

    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) {
            resumeAudioContext();
        }
    });

    return audioContext;
}

export function resumeAudioContext() {
    if (audioContext && audioContext.state !== "running") {
        audioContext.resume().catch(() => {});
    }
}

export function isAudioContextRunning() {
    return audioContext?.state === "running";
}

export function onAudioContextStateChange(listener: () => void) {
    stateListeners.add(listener);
}

// anything that goes through here gets quieter while the host is speaking
export function getBackgroundOutput() {
    const context = getAudioContext();

    if (!backgroundGain) {
        backgroundGain = context.createGain();
        backgroundGain.gain.value = isHostSpeaking ? DUCKED_LEVEL : 1;
        backgroundGain.connect(context.destination);
    }

    return backgroundGain;
}

export function setHostSpeaking(speaking: boolean) {
    if (speaking === isHostSpeaking) {
        return;
    }

    isHostSpeaking = speaking;

    if (audioContext && backgroundGain) {
        const timeConstantSec = speaking ? DUCK_TIME_CONSTANT_SEC : UNDUCK_TIME_CONSTANT_SEC;
        backgroundGain.gain.setTargetAtTime(speaking ? DUCKED_LEVEL : 1, audioContext.currentTime, timeConstantSec);
    }
}
