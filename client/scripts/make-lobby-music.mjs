// makes the lobby music, a funk version of the tune that the thinking music starts with:
// node client/scripts/make-lobby-music.mjs
import { humanizeLevel, humanizeSec, PianoHardness, playBass, playBell, playDrum, playGuitar, playPiano, saveSong } from "./instruments.mjs";

const BEAT_SEC = 60 / 114;
const BEATS_PER_BAR = 4;
const NUM_BARS = 36;

// how it's put together, in bars: an intro, the tune, a middle part that ends with a drum roll, the tune, and the tune again but higher
const FIRST_TUNE_BAR = 4;
const MIDDLE_BAR = 12;
const DRUM_ROLL_BAR = 18;
const SECOND_TUNE_BAR = 20;
const HIGHER_TUNE_BAR = 28;
const HIGHER_SEMITONES = 2;

// [notes, bass note]
const G = [[59, 62, 66, 69], 43];
const E_MINOR = [[59, 62, 67, 71], 40];
const A_MINOR = [[60, 64, 67, 71], 45];
const D7 = [[60, 64, 66, 72], 38];
const C = [[59, 64, 67, 71], 36];
const D = [[57, 62, 66, 69], 38];
const B_MINOR = [[59, 62, 66, 69], 47];
const E7 = [[56, 62, 64, 71], 40];

// two per bar
const INTRO_CHORDS = [G, G, E_MINOR, E_MINOR, A_MINOR, A_MINOR, D7, D7];
const TUNE_CHORDS = [G, G, E_MINOR, E_MINOR, A_MINOR, A_MINOR, D7, D7, G, G, C, C, A_MINOR, D7, G, D7];
const MIDDLE_CHORDS = [C, C, D, D, B_MINOR, B_MINOR, E7, E7];

// [beat, note]
const TUNE = [
    [0, 71],
    [1, 74],
    [1.5, 72],
    [2, 71],
    [3, 67],
    [4, 69],
    [4.5, 71],
    [5, 67],
    [6, 64],
    [8, 72],
    [9, 76],
    [9.5, 74],
    [10, 72],
    [11, 69],
    [12, 71],
    [12.5, 72],
    [13, 69],
    [14, 66],
    [16, 71],
    [17, 74],
    [17.5, 76],
    [18, 74],
    [19, 79],
    [20, 76],
    [20.5, 79],
    [21, 76],
    [22, 72],
    [23, 74],
    [24, 76],
    [24.5, 74],
    [25, 72],
    [26, 69],
    [27, 66],
    [28, 67]
];
const MIDDLE = [
    [0, 79],
    [0.75, 78],
    [1.5, 76],
    [2.5, 74],
    [3, 76],
    [4, 78],
    [4.75, 76],
    [5.5, 74],
    [6.5, 69],
    [7, 74],
    [8, 74],
    [8.75, 73],
    [9.5, 74],
    [10.5, 78],
    [11, 81],
    [12, 80],
    [12.75, 78],
    [13.5, 76],
    [14.5, 74],
    [15, 71]
];
const REPLY = [74, 78, 81];

// sixteenth notes swing: the ones between the eighth notes are all a little late
function toSec(beat) {
    const eighth = Math.floor(beat * 2) / 2;
    return (eighth + (beat > eighth ? 0.28 : 0)) * BEAT_SEC;
}

const getBeats = step => [...Array(BEATS_PER_BAR / step)].map((_, i) => i * step);

function hit(drum, beat, level, options) {
    playDrum(drum, toSec(beat) + humanizeSec(0.002), level * humanizeLevel(), options);
}

function getChord(bar, beat) {
    const half = beat >= 2 ? 1 : 0;
    const isTune = (bar >= FIRST_TUNE_BAR && bar < MIDDLE_BAR) || bar >= SECOND_TUNE_BAR;
    const chords = isTune ? TUNE_CHORDS : bar >= MIDDLE_BAR ? MIDDLE_CHORDS : INTRO_CHORDS;
    const [notes, bassNote] = chords[((bar - FIRST_TUNE_BAR) * 2 + half + chords.length) % chords.length];

    // the very last chord isn't any higher, because it leads back to the beginning
    const semitones = bar >= HIGHER_TUNE_BAR && !(bar === NUM_BARS - 1 && half === 1) ? HIGHER_SEMITONES : 0;
    return { notes: notes.map(note => note + semitones), bassNote: bassNote + semitones };
}

// stays on the notes that sound good on a double bass
const toOctaveUp = note => (note + 12 > 55 ? note : note + 12);
const toFifth = note => (note + 7 > 53 ? note - 5 : note + 7);
const toSeventh = note => (note + 10 < 54 ? note + 10 : note - 2);

// [beat, which note, level]
const BASS_LINE = [
    [0, note => note, 0.62],
    [0.75, note => note, 0.4],
    [1.5, toOctaveUp, 0.5],
    [2, note => note, 0.52],
    [2.5, toFifth, 0.5],
    [3, toOctaveUp, 0.42],
    [3.5, toSeventh, 0.46]
];

function playBar(bar) {
    const start = bar * BEATS_PER_BAR;
    const isDrumRoll = bar >= DRUM_ROLL_BAR && bar < SECOND_TUNE_BAR;

    for (const [beat, getNote, level] of BASS_LINE) {
        const note = getNote(getChord(bar, beat).bassNote);
        playBass(note, toSec(start + beat) + humanizeSec(0.0025), level * humanizeLevel(), { lengthSec: 0.17 });
    }

    if (isDrumRoll) {
        for (const beat of getBeats(bar === DRUM_ROLL_BAR ? 0.5 : 0.25)) {
            hit("snare", start + beat, 0.07 + (0.23 * ((bar - DRUM_ROLL_BAR) * BEATS_PER_BAR + beat)) / 8, { lengthSec: 0.15 });
        }
    } else {
        for (const beat of [0, 0.75, 2.5]) {
            hit("kick", start + beat, beat === 0.75 ? 0.3 : 0.52);
        }

        for (const beat of [1, 3]) {
            hit("snare", start + beat, 0.34, { lengthSec: 0.3 });
            hit("snareBody", start + beat, 0.2, { lengthSec: 0.3 });
        }

        for (const beat of [1.75, 2.25]) {
            hit("softSnare", start + beat, 0.07);
        }

        for (const beat of getBeats(0.25)) {
            hit("hiHat", start + beat, beat % 1 === 0 ? 0.2 : beat % 1 === 0.5 ? 0.24 : 0.1, { lengthSec: 0.06, pan: 0.25 });
        }

        for (const beat of getBeats(0.25)) {
            hit(beat % 0.5 ? "shakerUp" : "shakerDown", start + beat, beat % 1 === 0.5 ? 0.11 : 0.06, { pan: -0.45 });
        }
    }

    if ([0, FIRST_TUNE_BAR, MIDDLE_BAR, SECOND_TUNE_BAR, HIGHER_TUNE_BAR].includes(bar)) {
        hit("crash", start, 0.2, { lengthSec: 2.2, releaseSec: 0.6, pan: -0.2 });
    }

    if (bar % 4 === 3 && !isDrumRoll) {
        [3, 3.25, 3.5, 3.75].forEach((beat, i) => hit(i < 2 ? "highBongo" : "lowBongo", start + beat, 0.26, { pan: -0.3 }));
    }

    for (const beat of [0.5, 1.5, 2.5, 3.5]) {
        const lengthSec = beat === 1.5 ? 0.2 : beat === 3.5 ? 0.14 : 0.1;

        for (const note of getChord(bar, beat).notes) {
            playPiano(note, toSec(start + beat), 0.17 * humanizeLevel(), PianoHardness.Hardest, { lengthSec, releaseSec: 0.04, pan: -0.25 });
        }
    }

    // so short that it's more like another drum
    for (const beat of [0.75, 1.75, 2.75, 3.75]) {
        for (const note of getChord(bar, beat).notes.slice(1)) {
            playGuitar(note, toSec(start + beat), 0.075 * humanizeLevel(), { lengthSec: 0.035, releaseSec: 0.03, pan: 0.55 });
        }
    }
}

// everyone plays the tune together
function playTune(bar, tune, semitones = 0, level = 1) {
    const start = bar * BEATS_PER_BAR;

    tune.forEach(([beat, note], i) => {
        const lengthSec = ((tune[i + 1]?.[0] ?? beat + 1) - beat) * BEAT_SEC;
        const sec = toSec(start + beat) + humanizeSec(0.0025);

        playPiano(note + semitones, sec, 0.42 * level * humanizeLevel(), PianoHardness.Hardest, { lengthSec: Math.min(lengthSec * 0.85, 0.32) });
        playGuitar(note - 12 + semitones, sec, 0.34 * level, { lengthSec: Math.min(lengthSec * 0.8, 0.25), pan: 0.2 });
        playBell(note + 12 + semitones, sec, 0.05 * level, { decaySec: 0.22, lengthSec: 0.7 });
    });
}

function playReply(bar) {
    REPLY.forEach((note, i) => playBell(note + 12, toSec(bar * BEATS_PER_BAR + 1 + i * 0.5), 0.06, { decaySec: 0.2, lengthSec: 0.6, pan: -0.3 }));
}

for (let bar = 0; bar < NUM_BARS; bar++) {
    playBar(bar);
}

playTune(FIRST_TUNE_BAR, TUNE);
playTune(MIDDLE_BAR, MIDDLE);
playTune(MIDDLE_BAR + 4, MIDDLE.slice(0, 10));
playTune(SECOND_TUNE_BAR, TUNE);
playTune(HIGHER_TUNE_BAR, TUNE, HIGHER_SEMITONES, 1.05);

// in the gap at the end of the tune
playReply(MIDDLE_BAR - 1);
playReply(HIGHER_TUNE_BAR - 1);

await saveSong("lobby-music", { durationSec: NUM_BARS * BEATS_PER_BAR * BEAT_SEC, isLoop: true });
