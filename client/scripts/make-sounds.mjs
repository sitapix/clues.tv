// makes the sound effects that aren't recordings, so there's nothing to license and they're easy to change. this needs ffmpeg:
// node client/scripts/make-sounds.mjs
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const SAMPLE_RATE = 44100;
const PEAK = 0.7;
const ASSETS_PATH = join(import.meta.dirname, "../src/assets");

// partials are [frequency ratio, level, how much faster it fades out than the note itself]
const BELL = [
    [1, 1, 1],
    [2, 0.35, 1.6],
    [3.01, 0.15, 2.5],
    [5.4, 0.08, 5]
];
const MARIMBA = [
    [1, 1, 1],
    [3.93, 0.3, 4],
    [9.2, 0.08, 9]
];
const COIN = [
    [1, 1, 1],
    [1.504, 0.5, 1.3],
    [2.76, 0.4, 2],
    [5.4, 0.2, 3.5]
];
const WOODBLOCK = [
    [1, 1, 1],
    [1.62, 0.6, 1.4],
    [2.7, 0.25, 2.5]
];

const createSound = durationSec => new Float32Array(Math.ceil(durationSec * SAMPLE_RATE));

function addNote(sound, partials, startSec, frequency, level, decaySec) {
    const start = Math.round(startSec * SAMPLE_RATE);

    for (let i = start; i < sound.length; i++) {
        const t = (i - start) / SAMPLE_RATE;
        const attack = Math.min(t / 0.002, 1);

        for (const [ratio, partialLevel, fade] of partials) {
            sound[i] += level * attack * partialLevel * Math.exp((-t * fade) / decaySec) * Math.sin(2 * Math.PI * frequency * ratio * t);
        }
    }
}

// noise through a band-pass filter that moves from one frequency to another
function addWhoosh(sound, durationSec, fromFrequency, toFrequency, level) {
    const length = Math.min(Math.round(durationSec * SAMPLE_RATE), sound.length);
    let seed = 1;
    let low = 0;
    let band = 0;

    for (let i = 0; i < length; i++) {
        // always the same noise, so that this makes the same file every time
        seed = (seed * 48271) % 2147483647;
        const noise = (seed / 2147483647) * 2 - 1;

        const progress = i / length;
        const frequency = fromFrequency * (toFrequency / fromFrequency) ** progress;
        const f = 2 * Math.sin((Math.PI * frequency) / SAMPLE_RATE);

        low += f * band;
        band += f * (noise - low - 0.6 * band);
        sound[i] += level * band * Math.sin(Math.PI * progress) ** 2;
    }
}

function save(name, sound) {
    const peak = sound.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
    const fadeLength = Math.round(0.02 * SAMPLE_RATE);

    const samples = sound.map((sample, i) => (sample / peak) * PEAK * Math.min((sound.length - i) / fadeLength, 1));
    const input = Buffer.from(samples.buffer);

    const args = ["-y", "-loglevel", "error", "-f", "f32le", "-ar", `${SAMPLE_RATE}`, "-ac", "1", "-i", "-", "-b:a", "128k", join(ASSETS_PATH, `${name}.mp3`)];
    execFileSync("ffmpeg", args, { input });
}

// a clue flies out of the board
const clueSelected = createSound(0.6);
addWhoosh(clueSelected, 0.4, 400, 2600, 0.5);
addNote(clueSelected, MARIMBA, 0, 587.33, 0.7, 0.12);
addNote(clueSelected, MARIMBA, 0.09, 880, 0.8, 0.16);
save("clue-selected", clueSelected);

// an answer is locked in. it doesn't resolve, because nobody knows whether it's right yet
const clueResponseSubmitted = createSound(0.6);
addNote(clueResponseSubmitted, MARIMBA, 0, 392, 0.9, 0.1);
addNote(clueResponseSubmitted, BELL, 0.07, 587.33, 0.7, 0.18);
save("clue-response-submitted", clueResponseSubmitted);

// money on the table
const wagerResponseSubmitted = createSound(0.8);
addNote(wagerResponseSubmitted, COIN, 0, 987.77, 0.7, 0.07);
addNote(wagerResponseSubmitted, COIN, 0.08, 1318.51, 0.8, 0.24);
save("wager-response-submitted", wagerResponseSubmitted);

// go! this has to be as short as possible, because someone's about to buzz in
const buzzersOpen = createSound(0.25);
addNote(buzzersOpen, MARIMBA, 0, 1046.5, 1, 0.06);
save("buzzers-open", buzzersOpen);

const countdownTick = createSound(0.15);
addNote(countdownTick, WOODBLOCK, 0, 820, 1, 0.025);
save("countdown-tick", countdownTick);

// dollar values show up in seven bursts. keep this in sync with HostBoard
const boardFill = createSound(2);
[523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98].forEach((frequency, i) => {
    addNote(boardFill, BELL, i * 0.22, frequency, 0.6, 0.2);
    addNote(boardFill, BELL, i * 0.22 + 0.055, frequency * 1.5, 0.25, 0.12);
});
save("board-fill", boardFill);
