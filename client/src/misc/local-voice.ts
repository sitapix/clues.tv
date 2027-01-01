import { formatLocalVoiceText } from "./local-voice-text";

// the local voice is a small neural TTS model (mesm-tts Heart v3) that runs entirely on this device, inside of a web worker.
// its files are served as-is from client/public/voices/heart, and are only downloaded once this voice is actually in use
const WORKER_URL = `${import.meta.env.BASE_URL}voices/heart/paradee-worker.mjs`;
const SAMPLE_RATE = 24000;

// this has to fit inside of the server's base voice duration estimate, with enough time left over to fall back to another voice
const SYNTHESIS_TIMEOUT_MS = 2000;

let loadPromise: Promise<Worker> | undefined;
let nextRequestID = 1;

export function loadLocalVoice(): Promise<Worker> {
    if (loadPromise) {
        return loadPromise;
    }

    const worker = new Worker(WORKER_URL, { type: "module" });

    const newLoadPromise = new Promise<Worker>((resolve, reject) => {
        // forget about a worker that didn't work out, so that the next voice line can try again with a new one.
        // it could still crash after it's done loading, and it won't ever respond to anything after that
        const discard = (message: string) => {
            worker.terminate();

            if (loadPromise === newLoadPromise) {
                loadPromise = undefined;
            }

            reject(new Error(message));
        };

        let isLoaded = false;

        worker.onerror = () => discard("local voice worker crashed");
        worker.onmessage = ({ data }) => {
            if (data.op === "loaded") {
                isLoaded = true;
                resolve(worker);
            } else if (data.op === "error" && !isLoaded) {
                discard(data.message);
            }
        };

        worker.postMessage({ op: "load", model: "v3" });
    });

    loadPromise = newLoadPromise;
    return newLoadPromise;
}

// quieter than anyone could hear over a TV
const SILENCE_LEVEL = 0.005;

// the last sound still needs to fade out
const SILENCE_PADDING_SAMPLES = SAMPLE_RATE * 0.06;

// this voice ends every line with almost half a second of nothing, and the buzzers can't open until it's over
export function countSpokenSamples(chunks: Float32Array[]) {
    const numSamples = chunks.reduce((total, chunk) => total + chunk.length, 0);
    let chunkStart = 0;
    let spokenEnd = 0;

    for (const chunk of chunks) {
        for (const [i, sample] of chunk.entries()) {
            if (Math.abs(sample) > SILENCE_LEVEL) {
                spokenEnd = chunkStart + i + 1;
            }
        }

        chunkStart += chunk.length;
    }

    return spokenEnd ? Math.min(spokenEnd + SILENCE_PADDING_SAMPLES, numSamples) : numSamples;
}

function encodeWav(chunks: Float32Array[]) {
    const numSamples = countSpokenSamples(chunks);
    const view = new DataView(new ArrayBuffer(44 + numSamples * 2));

    const writeText = (offset: number, text: string) => {
        for (let i = 0; i < text.length; i++) {
            view.setUint8(offset + i, text.charCodeAt(i));
        }
    };

    writeText(0, "RIFF");
    view.setUint32(4, 36 + numSamples * 2, true);
    writeText(8, "WAVEfmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, SAMPLE_RATE, true);
    view.setUint32(28, SAMPLE_RATE * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeText(36, "data");
    view.setUint32(40, numSamples * 2, true);

    let offset = 44;
    for (const chunk of chunks) {
        for (const sample of chunk) {
            if (offset >= view.byteLength) {
                break;
            }

            view.setInt16(offset, Math.max(-1, Math.min(1, sample)) * 0x7fff, true);
            offset += 2;
        }
    }

    return new Blob([view.buffer], { type: "audio/wav" });
}

// a newer request drops whichever one is in progress, so an abandoned request just times out
export function synthesizeLocalVoice(voiceLine: string): Promise<Blob> {
    return new Promise((resolve, reject) => {
        const id = nextRequestID++;
        const chunks: Float32Array[] = [];
        let activeWorker: Worker | undefined;

        const finish = () => {
            clearTimeout(timeout);
            activeWorker?.removeEventListener("message", handleMessage);
        };

        const fail = (e: Error) => {
            finish();
            reject(e);
        };

        const handleMessage = ({ data }: MessageEvent) => {
            if (data.id !== id) {
                return;
            }

            if (data.op === "chunk") {
                chunks.push(data.samples);
            } else if (data.op === "error") {
                fail(new Error(data.message));
            } else if (data.op === "done") {
                if (!chunks.length) {
                    fail(new Error("local voice didn't produce any audio"));
                    return;
                }

                finish();
                resolve(encodeWav(chunks));
            }
        };

        let timedOut = false;
        const timeout = setTimeout(() => {
            timedOut = true;
            fail(new Error("local voice timed out"));
        }, SYNTHESIS_TIMEOUT_MS);

        loadLocalVoice()
            .then(loadedWorker => {
                if (timedOut) {
                    return;
                }

                activeWorker = loadedWorker;
                activeWorker.addEventListener("message", handleMessage);
                activeWorker.postMessage({ op: "speak", id, text: formatLocalVoiceText(voiceLine) });
            })
            .catch(fail);
    });
}
