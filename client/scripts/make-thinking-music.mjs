// makes the thinking music:
// node client/scripts/make-thinking-music.mjs
import { humanizeLevel, humanizeSec, PianoHardness, playBass, playBell, playDrum, playPiano, saveSong } from "./instruments.mjs";

// time's up at 30 seconds, right when the last chord starts. keep this in sync with THINKING_MUSIC_SEC in music.ts
const BEAT_SEC = 0.5;
const END_BEAT = 60;
const DURATION_SEC = 33;

// the clock speeds up, then everything climbs over a bass that won't move, and then there's half a beat of silence before the last chord
const FAST_CLOCK_BEAT = 40;
const HURRY_BEAT = 52;
const FASTEST_CLOCK_BEAT = 56;
const SILENCE_BEAT = 59.5;

// one per bar until it's time to hurry: [two bass notes, the chord on top]. it changes key halfway through
const BARS = [
    [
        [43, 38],
        [59, 62, 67]
    ],
    [
        [40, 47],
        [59, 62, 67]
    ],
    [
        [45, 40],
        [60, 64, 67]
    ],
    [
        [38, 45],
        [60, 62, 66]
    ],
    [
        [43, 38],
        [59, 62, 67]
    ],
    [
        [36, 43],
        [60, 64, 67]
    ],
    [
        [45, 38],
        [60, 62, 66]
    ],
    [
        [43, 40],
        [59, 62, 64]
    ],
    [
        [45, 40],
        [61, 64, 69]
    ],
    [
        [42, 49],
        [61, 64, 69]
    ],
    [
        [47, 42],
        [59, 62, 66]
    ],
    [
        [40, 47],
        [59, 62, 68]
    ],
    [
        [38, 45],
        [62, 66, 69]
    ]
];
const HURRY_BASS_NOTE = 40;
const HURRY_CHORD = [59, 62, 68];
const LAST_BASS_NOTE = 45;
const LAST_CHORD = [57, 61, 64, 69];

// [beat, note]
const MELODY = [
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
    [28, 67],
    [30, 68],
    [31, 71],
    [32, 73],
    [33, 76],
    [33.5, 74],
    [34, 73],
    [35, 69],
    [36, 71],
    [36.5, 73],
    [37, 69],
    [38, 66],
    [40, 74],
    [41, 78],
    [41.5, 76],
    [42, 74],
    [43, 71],
    [44, 73],
    [44.5, 74],
    [45, 71],
    [46, 68],
    [47, 71],
    [48, 78],
    [49, 81],
    [49.5, 80],
    [50, 78],
    [51, 74],
    [52, 71],
    [53, 73],
    [54, 74],
    [55, 76],
    [56, 76],
    [56.5, 78],
    [57, 78],
    [57.5, 80],
    [58, 80],
    [58.5, 81],
    [59, 83]
];
const BELLS_BEAT = 32;

const toSec = beat => beat * BEAT_SEC;
const getHurryProgress = beat => Math.max(beat - HURRY_BEAT, 0) / (SILENCE_BEAT - HURRY_BEAT);

function getBeats(from, to, step) {
    return [...Array(Math.ceil((to - from) / step))].map((_, i) => from + i * step);
}

const playClock = (beat, level) => playDrum("claves", toSec(beat), level, { lengthSec: 0.3, semitones: beat % 2 === 1 ? -3 : 0, pan: 0.35 });

// the bass on the first and third beats, and the chord on the second and fourth
BARS.forEach(([bassNotes, chord], bar) => {
    bassNotes.forEach((note, i) => {
        playBass(note, toSec(bar * 4 + i * 2) + humanizeSec(0.004), (i === 0 ? 0.5 : 0.44) * humanizeLevel(), { lengthSec: 0.5 });
    });

    for (const beat of [1, 3]) {
        chord.forEach((note, i) => {
            playPiano(note, toSec(bar * 4 + beat) + i * 0.003, 0.1, PianoHardness.Soft, { lengthSec: 0.16, pan: -0.3 });
        });
    }
});

MELODY.forEach(([beat, note], i) => {
    const sec = toSec(beat) + humanizeSec(0.004);
    const lengthSec = (toSec(MELODY[i + 1]?.[0] ?? END_BEAT) - toSec(beat)) * 0.92;
    const progress = getHurryProgress(beat);
    const isHurrying = beat >= HURRY_BEAT;

    playPiano(note, sec, 0.42 * (1 + 0.25 * progress) * humanizeLevel(), PianoHardness.Hard, { lengthSec: Math.min(lengthSec, isHurrying ? 0.22 : 0.6) });

    if (beat >= BELLS_BEAT) {
        playBell(note + 12, sec, 0.05 + 0.03 * progress);
    }
});

const clockBeats = [
    ...getBeats(0, FAST_CLOCK_BEAT, 1),
    ...getBeats(FAST_CLOCK_BEAT, FASTEST_CLOCK_BEAT, 0.5),
    ...getBeats(FASTEST_CLOCK_BEAT, SILENCE_BEAT, 0.25)
];
clockBeats.forEach(beat => playClock(beat, 0.12 * (beat < FAST_CLOCK_BEAT ? 1 : 1.15 + (beat - FAST_CLOCK_BEAT) / 14)));

// hurry up!
getBeats(44, HURRY_BEAT, 1).forEach(beat => playDrum("rimClick", toSec(beat), 0.08 + 0.01 * (beat - 44), { pan: -0.1 }));

for (const beat of getBeats(HURRY_BEAT, SILENCE_BEAT, 0.5)) {
    const progress = getHurryProgress(beat);
    playBass(HURRY_BASS_NOTE, toSec(beat), (beat % 1 === 0 ? 0.42 : 0.32) + 0.2 * progress, { lengthSec: 0.2 });
    playDrum("softKick", toSec(beat), 0.16 + 0.2 * progress);

    if (beat % 1 === 0 || beat >= FASTEST_CLOCK_BEAT) {
        HURRY_CHORD.forEach(note => playPiano(note, toSec(beat), 0.08 + 0.07 * progress, PianoHardness.Soft, { lengthSec: 0.14, pan: -0.3 }));
    }
}

getBeats(FASTEST_CLOCK_BEAT, SILENCE_BEAT, 0.25).forEach(beat => playDrum("highBongo", toSec(beat), 0.08 + 0.057 * (beat - FASTEST_CLOCK_BEAT), { pan: -0.3 }));

// time's up
playDrum("softKick", toSec(END_BEAT), 0.4);
playBell(81, toSec(END_BEAT), 0.08, { decaySec: 0.6 });
playBass(LAST_BASS_NOTE, toSec(END_BEAT), 0.6, { lengthSec: 1.6, releaseSec: 0.5 });
LAST_CHORD.forEach((note, i) => playPiano(note, toSec(END_BEAT) + i * 0.012, 0.28, PianoHardness.Hard, { lengthSec: 1.8, releaseSec: 0.6 }));

await saveSong("thinking-music", { durationSec: DURATION_SEC });
