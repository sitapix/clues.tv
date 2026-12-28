import { PlayerSocket } from "clues-shared";

// keep the draft in this tab. the box they typed it in goes away for a moment when they reconnect
interface ResponseDraft {
    windowID: string;
    response: string;
    isLockedIn: boolean;
}

let draft: ResponseDraft | undefined;

// asking for more detail opens another window on the very same clue
export function getResponseDraft(windowID: string) {
    return draft?.windowID === windowID ? draft : undefined;
}

export function clearResponseDraft() {
    draft = undefined;
}

const EDIT_INTERVAL_MS = 150;

type SendResponse = (event: typeof PlayerSocket.UpdateResponse | typeof PlayerSocket.SubmitResponse, response: string, windowID: string) => void;

// one sender per prompt. only edits can wait, and only while there's still time left to type
export class ResponseSender {
    private lastSentMs = -Infinity;
    private pending: ReturnType<typeof setTimeout> | undefined;

    constructor(
        private windowID: string,
        private send: SendResponse
    ) {}

    edit(response: string, closeTimeMs: number) {
        if (getResponseDraft(this.windowID)?.isLockedIn) {
            return;
        }

        draft = { windowID: this.windowID, response, isLockedIn: false };
        const now = Date.now();
        const delayMs = this.lastSentMs + EDIT_INTERVAL_MS - now;

        // if they run out of time, the server uses the last edit it got
        if (delayMs <= 0 || closeTimeMs - now <= EDIT_INTERVAL_MS) {
            this.flush();
        } else {
            this.pending ??= setTimeout(() => this.flush(), delayMs);
        }
    }

    lockIn(response: string) {
        if (getResponseDraft(this.windowID)?.isLockedIn) {
            return;
        }

        draft = { windowID: this.windowID, response, isLockedIn: true };
        this.flush();
    }

    flush() {
        this.cancel();
        const current = getResponseDraft(this.windowID);
        if (current) {
            this.lastSentMs = Date.now();
            // a retry has to stand on its own even if none of the edits got through
            this.send(current.isLockedIn ? PlayerSocket.SubmitResponse : PlayerSocket.UpdateResponse, current.response, this.windowID);
        }
    }

    cancel() {
        clearTimeout(this.pending);
        this.pending = undefined;
    }
}
