// plays recordings of real instruments, for the music that we make ourselves. it needs ffmpeg, and downloads the recordings the first time
//
// the double bass is Sneakybass, the electric guitar is Shinyguitar, and the drums are Virtuosity Drums, by Karoryfer Samples and Versilian Studios
// (all CC0). the electric piano is jRhodes3d by Jeff Learman, whose license lets anyone make music with it
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SAMPLE_RATE = 44100;
const ASSETS_PATH = join(import.meta.dirname, "../src/assets");
const CACHE_PATH = join(tmpdir(), "clues-music-samples");
const LOUDNESS_LUFS = -21.5;

const SAMPLES_URL = "https://raw.githubusercontent.com/sfzinstruments";
const BASS_URL = `${SAMPLES_URL}/karoryfer.sneakybass/cc1a67e5c913678b85eaad1a3b5cb180d3be3e2d/Samples/pluck`;
const GUITAR_URL = `${SAMPLES_URL}/karoryfer.shinyguitar/57243cca85277dbcc120ce17c6178032f93c80f3/Samples/electric`;
const DRUMS_URL = `${SAMPLES_URL}/virtuosity_drums/9f04cf9a734527edfbb0a4eee1f674e45bbf71bc/Samples`;
const PIANO_URL = `${SAMPLES_URL}/jlearman.jRhodes3d/4508215a0ec6613a2af19d6f4dc7b329e0e7bba0/jRhodes3d-mono`;

// always the same randomness, so that this makes the same music every time
let seed = 1;
function random() {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
}

// nobody plays exactly on time, or exactly as loud every time
export const humanizeSec = maxSec => (random() - 0.5) * 2 * maxSec;
export const humanizeLevel = () => 0.88 + random() * 0.24;

const events = [];
let numRecordingsPlayed = 0;

// there are a few takes of everything, so that the same note doesn't sound identical twice in a row
const getTake = numTakes => (numRecordingsPlayed % numTakes) + 1;

// pan goes from -1 (left) to 1 (right)
function play(url, sec, level, { lengthSec = 9, releaseSec = 0.06, semitones = 0, pan = 0 } = {}) {
    numRecordingsPlayed++;
    events.push({ url, sec: Math.max(sec, 0), level, lengthSec, releaseSec, semitones, pan });
}

const NOTE_NAMES = ["c", "db", "d", "eb", "e", "f", "gb", "g", "ab", "a", "bb", "b"];

export function playBass(note, sec, level, options) {
    play(`${BASS_URL}/sneakybass_${NOTE_NAMES[note % 12]}${Math.floor(note / 12)}_pluck_rr${getTake(4)}.wav`, sec, level, options);
}

// not every note was recorded, so the ones in between are made from the closest one
function getClosestNote(notes, note) {
    return notes.reduce((closest, other) => (Math.abs(other - note) < Math.abs(closest - note) ? other : closest));
}

const GUITAR_NOTES = [40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84];

export function playGuitar(note, sec, level, options) {
    const closestNote = getClosestNote(GUITAR_NOTES, note);
    const name = `${NOTE_NAMES[closestNote % 12]}${Math.floor(closestNote / 12) - 1}`;
    play(`${GUITAR_URL}/${name}_vl3_rr${getTake(3)}_2.wav`, sec, level, { ...options, semitones: note - closestNote });
}

const PIANO_NOTES = { 55: "G3", 59: "B3", 62: "D4", 65: "F4", 71: "B4", 76: "E5", 81: "A5", 86: "D6" };

// a harder hit also sounds brighter
export const PianoHardness = { Soft: 2, Hard: 4, Hardest: 5 };

export function playPiano(note, sec, level, hardness, options) {
    const closestNote = getClosestNote(Object.keys(PIANO_NOTES).map(Number), note);
    const url = `${PIANO_URL}/A_${String(closestNote).padStart(3, "0")}__${PIANO_NOTES[closestNote]}_${hardness}.flac`;
    play(url, sec, level, { ...options, semitones: note - closestNote });
}

const getHardSnareTake = () => [26, 28, 30][getTake(3) - 1];

const DRUMS = {
    softKick: () => `kickmic/kick/kickmic_kick_snoff_vl2_rr${getTake(4)}.flac`,
    kick: () => `kickmic/kick/kickmic_kick_snoff_vl4_rr${getTake(4)}.flac`,
    rimClick: () => `snaremic/snare/snaremic_snare_crossstick_vl${getTake(4) + 7}.flac`,
    softSnare: () => `snaremic/snare/snaremic_snare_center_vl${[15, 20][getTake(2) - 1]}.flac`,
    snare: () => `snaremic/snare/snaremic_snare_center_vl${getHardSnareTake()}.flac`,
    // the same drum from farther away, which makes it sound bigger
    snareBody: () => `mid/snare/mid_snare_center_vl${getHardSnareTake()}.flac`,
    hiHat: () => `mid/hh/mid_hh_closed_vl2_rr${getTake(4)}.flac`,
    crash: () => "mid/crash/mid_crash_crash_vl2_rr1.flac",
    claves: () => `perc/close/claves/Claves1_Hit_v1_rr${getTake(8)}_Close.wav`,
    shakerDown: () => `perc/close/shaker/LShaker_Shake1D_rr${getTake(7)}_Close.wav`,
    shakerUp: () => `perc/close/shaker/LShaker_Shake1U_rr${getTake(7)}_Close.wav`,
    highBongo: () => "perc/close/bongoh/BongoH_Hit1_v2_rr1_Close.wav",
    lowBongo: () => "perc/close/bongol/BongoL_Hit1_v2_rr1_Close.wav"
};

export function playDrum(drum, sec, level, options) {
    play(`${DRUMS_URL}/${DRUMS[drum]()}`, sec, level, { lengthSec: 0.5, ...options });
}

// the only thing that isn't a recording
export function playBell(note, sec, level, { decaySec = 0.28, lengthSec = 9, pan = 0.3 } = {}) {
    events.push({ frequency: 440 * 2 ** ((note - 69) / 12), decaySec, sec: Math.max(sec, 0), level, lengthSec, releaseSec: 0.05, pan });
}

function runFFmpeg(args) {
    return execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { maxBuffer: 2 ** 30 });
}

// every recording starts right away and is just as loud as the others
async function loadSample(url) {
    const path = join(CACHE_PATH, url.split("/").at(-1));

    if (!existsSync(path)) {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`couldn't download ${url}: ${response.status}`);
        }

        writeFileSync(path, Buffer.from(await response.arrayBuffer()));
    }

    const output = runFFmpeg(["-i", path, "-f", "f32le", "-ac", "2", "-ar", `${SAMPLE_RATE}`, "-"]);
    const audio = new Float32Array(output.buffer.slice(output.byteOffset, output.byteOffset + output.byteLength));

    const peak = audio.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
    const onset = audio.findIndex(value => Math.abs(value) > peak * 0.05);
    const start = Math.max(Math.floor(onset / 2) - Math.round(0.002 * SAMPLE_RATE), 0) * 2;

    return audio.subarray(start).map(value => value / peak);
}

function getBellValue({ frequency, decaySec }, t) {
    const phase = 2 * Math.PI * frequency * t;
    const fade = Math.exp(-t / decaySec);
    return Math.min(t / 0.002, 1) * (fade * Math.sin(phase) + 0.18 * fade ** 3 * Math.sin(4 * phase) + 0.05 * fade ** 8 * Math.sin(10 * phase));
}

async function loadSamples() {
    mkdirSync(CACHE_PATH, { recursive: true });
    const samples = new Map();
    const urls = [...new Set(events.map(({ url }) => url).filter(Boolean))];

    // a few at a time, to go easy on the server
    for (let i = 0; i < urls.length; i += 12) {
        await Promise.all(urls.slice(i, i + 12).map(async url => samples.set(url, await loadSample(url))));
    }

    return samples;
}

// if it loops, whatever's still ringing at the end carries over to the beginning. otherwise, it fades out
export async function saveSong(name, { durationSec, isLoop = false }) {
    const samples = await loadSamples();
    const mix = new Float32Array(Math.round(durationSec * SAMPLE_RATE) * 2);

    for (const event of events) {
        const sample = samples.get(event.url);
        const speed = 2 ** ((event.semitones ?? 0) / 12);
        const start = Math.round(event.sec * SAMPLE_RATE);
        const sampleLength = sample ? Math.floor(sample.length / 2 / speed) - 2 : Infinity;
        const maxLength = isLoop ? mix.length / 2 : mix.length / 2 - start;
        const length = Math.min(sampleLength, Math.round((event.lengthSec + event.releaseSec) * SAMPLE_RATE), maxLength);
        const angle = ((event.pan + 1) * Math.PI) / 4;
        const gains = [Math.cos(angle) * Math.SQRT2, Math.sin(angle) * Math.SQRT2];

        for (let i = 0; i < length; i++) {
            const t = i / SAMPLE_RATE;
            const position = i * speed;
            const index = Math.floor(position);
            const release = t > event.lengthSec ? Math.max(1 - (t - event.lengthSec) / event.releaseSec, 0) ** 2 : 1;

            for (const channel of [0, 1]) {
                const from = sample?.[index * 2 + channel];
                const value = sample ? from + (sample[(index + 1) * 2 + channel] - from) * (position - index) : getBellValue(event, t);
                mix[((start + i) * 2 + channel) % mix.length] += value * event.level * release * gains[channel];
            }
        }
    }

    const mixPath = join(mkdtempSync(join(tmpdir(), "clues-music-")), "mix.f32");
    writeFileSync(mixPath, Buffer.from(mix.buffer));
    const input = ["-f", "f32le", "-ar", `${SAMPLE_RATE}`, "-ac", "2", "-i", mixPath];

    const meter = runFFmpeg([...input, "-af", "ebur128=metadata=1,ametadata=mode=print:key=lavfi.r128.I:file=-", "-f", "null", "-"]).toString();
    const loudness = Number(meter.trim().split("=").at(-1));
    const filters = ["highpass=f=32", `volume=${LOUDNESS_LUFS - loudness}dB`, "alimiter=limit=0.9:level=0"];
    if (!isLoop) {
        filters.push(`afade=t=out:st=${durationSec - 0.7}:d=0.7`);
    }

    // browsers leave a noticeable gap when an .mp3 loops
    const outputPath = join(ASSETS_PATH, `${name}.${isLoop ? "m4a" : "mp3"}`);
    runFFmpeg([...input, "-af", filters.join(","), "-map_metadata", "-1", "-b:a", "192k", outputPath]);
}
