// everything opens at a specific time on the server's clock, so a wrong guess about that clock makes this screen late for every clue

// one answer could be slow for all kinds of reasons, especially while the page is still loading
const MIN_SAMPLES = 3;
const MAX_SAMPLES = 10;

// it can only be wrong by half of this, which nobody would notice
const GOOD_RTT_MS = 200;

const SAMPLE_INTERVAL_MS = 250;
const SAMPLE_TIMEOUT_MS = 2000;

// asks the server what time it is
export type AskServerTime = (callback: (serverTimeMs: number) => void) => void;

// estimates the offset between the server's clock and this client's clock
export class ClockSync {
    offsetMs = 0;

    private isSynced = false;
    private runID = 0;
    private timeout: ReturnType<typeof setTimeout> | undefined;

    constructor(private ask: AskServerTime) {}

    // it might be a different server, so even a rough guess is better than what we know about the last one
    start() {
        this.isSynced = false;
        this.check();
    }

    // one question at a time. if they all went out together, whatever held up one of them would hold up the rest
    check() {
        clearTimeout(this.timeout);

        const runID = ++this.runID;
        let bestRttMs = Infinity;
        let bestOffsetMs = this.offsetMs;
        let numSamples = 0;

        const askAgain = () => {
            const sentTimeMs = Date.now();
            const sampleID = ++numSamples;

            const finish = () => {
                clearTimeout(this.timeout);
                const isDone = numSamples >= MAX_SAMPLES || (numSamples >= MIN_SAMPLES && bestRttMs <= GOOD_RTT_MS);

                // we already had a good guess before this, so only replace it once we have another one
                if (bestRttMs < Infinity && (isDone || !this.isSynced)) {
                    this.offsetMs = bestOffsetMs;
                }

                if (isDone) {
                    this.isSynced = true;
                } else {
                    this.timeout = setTimeout(askAgain, SAMPLE_INTERVAL_MS);
                }
            };

            this.timeout = setTimeout(finish, SAMPLE_TIMEOUT_MS);

            this.ask(serverTimeMs => {
                const rttMs = Date.now() - sentTimeMs;

                // we've moved on without this one. and if it took less than no time, then somebody just changed this clock
                if (runID !== this.runID || sampleID !== numSamples || rttMs < 0) {
                    return;
                }

                // the sample with the lowest round trip time gives the most accurate offset estimate
                if (rttMs < bestRttMs) {
                    bestRttMs = rttMs;
                    bestOffsetMs = serverTimeMs - (sentTimeMs + rttMs / 2);
                }

                finish();
            });
        };

        askAgain();
    }
}
