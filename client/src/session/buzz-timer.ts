import { BUZZ_TIMING_SLACK_MS } from "clues-shared";

// the same window can come back after a pause or a reconnect. only its first red frame counts
export class BuzzTimer {
    private windowID: string | undefined;
    private openTimeMs: number | undefined;
    private displayDelayMs: number | undefined;

    schedule(windowID: string, openTimeMs: number) {
        if (windowID !== this.windowID) {
            this.displayDelayMs = undefined;
        }

        this.windowID = windowID;
        this.openTimeMs = openTimeMs;
    }

    recordFrame(openTimeMs: number, lockedOutUntilMs: number) {
        if (openTimeMs !== this.openTimeMs || this.displayDelayMs !== undefined) {
            return;
        }

        // a player who buzzed too soon had to wait on purpose
        this.displayDelayMs = lockedOutUntilMs > openTimeMs ? 0 : Math.min(Math.max(Date.now() - openTimeMs, 0), BUZZ_TIMING_SLACK_MS);
    }

    getReactionTimeMs() {
        if (this.openTimeMs === undefined) {
            return undefined;
        }

        // someone watching the TV can beat their phone to it
        return Math.max(0, Math.round(Date.now() - this.openTimeMs - (this.displayDelayMs ?? 0)));
    }
}
