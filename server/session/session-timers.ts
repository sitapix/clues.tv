
import { getEnumName, SessionTimeoutType } from "jparty-shared";

import { debugLog, LogCategory, LogVerbosity } from "../misc/log.js";

interface Timer {
    timeout?: NodeJS.Timeout; // there isn't one while we're paused
    callback: () => void;
    startTimeMs: number;
    endTimeMs: number;
}

// there's never more than one timer of each type. they can be restarted with a different duration while they're in progress
export class SessionTimers {
    private timers = new Map<SessionTimeoutType, Timer>();
    private pauseTimeMs: number | undefined;

    // time stands still while we're paused
    private get nowMs() {
        return this.pauseTimeMs ?? Date.now();
    }

    start(type: SessionTimeoutType, durationMs: number, callback: () => void) {
        this.schedule(type, durationMs, callback, this.nowMs);
    }

    // does nothing if this timer isn't in progress
    restart(type: SessionTimeoutType, durationMs: number) {
        const timer = this.timers.get(type);
        if (timer) {
            this.schedule(type, durationMs, timer.callback, timer.startTimeMs);
        }
    }

    // don't wait any longer. does nothing if this timer isn't in progress
    finish(type: SessionTimeoutType) {
        const timer = this.timers.get(type);
        this.stop(type);
        timer?.callback();
    }

    stop(type: SessionTimeoutType) {
        clearTimeout(this.timers.get(type)?.timeout);
        this.timers.delete(type);
    }

    stopAll() {
        this.types.forEach(type => this.stop(type));
    }

    // every timer stops exactly where it is. this includes any that are started before we resume
    pause() {
        this.pauseTimeMs ??= Date.now();
        this.timers.forEach(timer => clearTimeout(timer.timeout));
    }

    // returns how long we were paused for
    resume() {
        const pauseDurationMs = Date.now() - this.nowMs;
        this.pauseTimeMs = undefined;

        for (const [type, timer] of this.timers) {
            timer.startTimeMs += pauseDurationMs;
            timer.endTimeMs += pauseDurationMs;
            this.run(type, timer);
        }

        return pauseDurationMs;
    }

    isRunning(type: SessionTimeoutType) {
        return this.timers.has(type);
    }

    get types() {
        return [...this.timers.keys()];
    }

    // measured from when it first started, no matter how many times it was restarted since then
    getElapsedMs(type: SessionTimeoutType) {
        const timer = this.timers.get(type);
        return timer ? Math.max(this.nowMs - timer.startTimeMs, 0) : 0;
    }

    private schedule(type: SessionTimeoutType, durationMs: number, callback: () => void, startTimeMs: number) {
        this.stop(type);

        debugLog(LogCategory.Timeout, `${getEnumName(SessionTimeoutType, type)} will finish in ${durationMs}ms`, LogVerbosity.VeryVerbose);

        const timer: Timer = { callback, startTimeMs, endTimeMs: this.nowMs + durationMs };
        this.timers.set(type, timer);

        if (this.pauseTimeMs === undefined) {
            this.run(type, timer);
        }
    }

    private run(type: SessionTimeoutType, timer: Timer) {
        timer.timeout = setTimeout(() => {
            // forget about a timer as soon as it fires, so a finished timer can never be mistaken for one that's still in progress
            this.timers.delete(type);
            timer.callback();
        }, timer.endTimeMs - Date.now());
    }
}
