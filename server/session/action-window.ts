import { randomUUID } from "node:crypto";
import type { SessionTimeoutType, SocketID } from "clues-shared";

// a short period of time where players may buzz in or respond. it's scheduled a little ahead of time, so that it opens on every screen at once.
// see "scheduled action windows" in documentation/overview.md
export class ActionWindow {
    // a phone that's asleep can still look like it's connected, and everyone else is staring at a clue that's already been read. so this is only long
    // enough for a slow connection
    static MAX_OPEN_DELAY_MS = 1500;

    static MIN_OPEN_DELAY_MS = 300;

    // when we already know when the host is done reading, this is how long everyone hears about it ahead of time. bad wifi can hold on to a message for
    // about a second, and this still gets there before it matters
    static KNOWN_OPEN_LEAD_MS = 1200;

    // it's still better than asking everyone first, as long as there's at least this much time left
    static MIN_KNOWN_OPEN_LEAD_MS = 700;

    static OPEN_SLACK_MS = 250;
    static CLOSE_SLACK_MS = 500;

    // clocks are only synced to within a few milliseconds of each other, so a perfectly timed buzz can look like it's early
    static EARLY_TOLERANCE_MS = 50;

    // how much of a buzz's delay we're willing to blame on the connection instead of the player
    static MAX_LATENCY_CREDIT_MS = 500;
    static LATENCY_CREDIT_SLACK_MS = 100;

    id = "";
    type: SessionTimeoutType | undefined;

    private openTimeMs = 0;
    private durationMs = 0;

    private scheduledTimeMs = 0;

    // everyone was told the real time right away. a second message about it could only get there too late
    private isOpenTimeKnown = false;

    // how long it took to hear back from each player once we told them about this window
    private confirmationTimesMs = new Map<SocketID, number>();

    // the players who haven't confirmed that they know about this window yet. undefined once we've stopped waiting for them
    private unconfirmedPlayerIDs: SocketID[] | undefined;

    schedule(type: SessionTimeoutType, durationMs: number, playerIDs: SocketID[], knownOpenTimeMs: number = 0) {
        // a replayed clue after a restart mustn't accept a submission from the first time around
        this.id = randomUUID();
        this.type = type;
        this.durationMs = durationMs;
        this.scheduledTimeMs = Date.now();
        this.isOpenTimeKnown = knownOpenTimeMs >= this.scheduledTimeMs + ActionWindow.MIN_OPEN_DELAY_MS;
        this.openTimeMs = this.isOpenTimeKnown ? knownOpenTimeMs : this.scheduledTimeMs + ActionWindow.MAX_OPEN_DELAY_MS;
        this.confirmationTimesMs.clear();
        this.unconfirmedPlayerIDs = playerIDs;
    }

    // before this, any action must have come from a hacked or misbehaving client. the window isn't live on anyone's screen yet
    get isOpen() {
        return Date.now() >= this.openTimeMs;
    }

    // buzzing in is a race, so it's normal for someone to be right on time
    get isOpenForBuzzing() {
        return Date.now() >= this.openTimeMs - ActionWindow.EARLY_TOLERANCE_MS;
    }

    get times() {
        return { openTimeMs: this.openTimeMs, closeTimeMs: this.openTimeMs + this.durationMs };
    }

    // how long to wait before we stop accepting actions. includes some extra time for the last ones to reach us
    get remainingMs() {
        return this.times.closeTimeMs - Date.now() + ActionWindow.CLOSE_SLACK_MS;
    }

    confirm(playerID: SocketID, windowID: string) {
        if (windowID !== this.id || !this.unconfirmedPlayerIDs?.includes(playerID)) {
            return;
        }

        this.unconfirmedPlayerIDs = this.unconfirmedPlayerIDs.filter(unconfirmedPlayerID => unconfirmedPlayerID !== playerID);
        this.confirmationTimesMs.set(playerID, Math.max(Date.now() - this.scheduledTimeMs, 0));
    }

    // once everyone who's still connected knows about this window, there's no reason to wait any longer. returns true if it'll open sooner now
    accelerate(isConnected: (playerID: SocketID) => boolean) {
        if (this.isOpenTimeKnown || !this.unconfirmedPlayerIDs || this.unconfirmedPlayerIDs.some(isConnected)) {
            return false;
        }

        this.unconfirmedPlayerIDs = undefined;

        const slowestConfirmationMs = Math.max(0, ...this.confirmationTimesMs.values());
        const openDelayMs = Math.max(ActionWindow.MIN_OPEN_DELAY_MS, slowestConfirmationMs / 2 + ActionWindow.OPEN_SLACK_MS);
        const newOpenTimeMs = Date.now() + openDelayMs;

        if (newOpenTimeMs >= this.openTimeMs) {
            return false;
        }

        this.openTimeMs = newOpenTimeMs;
        return true;
    }

    // how long this player took to act once the window was open. phones know exactly when it happened, but we can't just take their word for it.
    // their connection only explains so much of the delay
    getReactionTimeMs(playerID: SocketID, claimedReactionTimeMs: unknown) {
        const latestReactionTimeMs = Math.max(Date.now() - this.openTimeMs, 0);

        if (typeof claimedReactionTimeMs !== "number" || !Number.isFinite(claimedReactionTimeMs)) {
            return latestReactionTimeMs;
        }

        const confirmationTimeMs = this.confirmationTimesMs.get(playerID) ?? 0;
        const latencyCreditMs = Math.min(confirmationTimeMs + ActionWindow.LATENCY_CREDIT_SLACK_MS, ActionWindow.MAX_LATENCY_CREDIT_MS);
        const earliestReactionTimeMs = Math.max(latestReactionTimeMs - latencyCreditMs, 0);

        return Math.min(Math.max(claimedReactionTimeMs, earliestReactionTimeMs), latestReactionTimeMs);
    }

    // these are points in real time, so they have to move forward by however much time we missed
    postpone(durationMs: number) {
        this.openTimeMs += durationMs;
        this.scheduledTimeMs += durationMs;
    }

    updatePlayerSocketID(oldPlayerID: SocketID, newPlayerID: SocketID) {
        this.unconfirmedPlayerIDs = this.unconfirmedPlayerIDs?.map(playerID => (playerID === oldPlayerID ? newPlayerID : playerID));

        const confirmationTimeMs = this.confirmationTimesMs.get(oldPlayerID);
        if (confirmationTimeMs !== undefined) {
            this.confirmationTimesMs.delete(oldPlayerID);
            this.confirmationTimesMs.set(newPlayerID, confirmationTimeMs);
        }
    }
}
