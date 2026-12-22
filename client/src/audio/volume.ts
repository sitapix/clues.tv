import { VolumeType } from "jparty-shared";

// each kind of sound has its own volume, and they're all remembered on this device

const NEUTRAL_VOLUME = 0.5;
const DEFAULT_VOLUME = NEUTRAL_VOLUME;

const volumeListeners = new Set<() => void>();

export function getVolume(volumeType: VolumeType) {
    const volume = parseFloat(localStorage.getItem(volumeType) || `${DEFAULT_VOLUME}`);
    if (Number.isNaN(volume)) {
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

export function getEffectiveVolume(volumeType: VolumeType, baseVolume: number) {
    return clampVolume(baseVolume * getVolumeGain(volumeType) * getVolumeGain(VolumeType.Master));
}

export function updateVolume(volumeType: VolumeType, volume: number) {
    localStorage.setItem(volumeType, `${volume}`);
    volumeListeners.forEach(listener => listener());
}

// anything that might already be playing needs to know when its volume changes. this also applies whatever the volume is right now
export function onVolumeChange(listener: () => void) {
    volumeListeners.add(listener);
    listener();
}
