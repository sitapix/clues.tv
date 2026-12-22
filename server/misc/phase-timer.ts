import { debugLog, LogCategory, LogVerbosity } from "./log.js";

// keeps track of where a game's time actually goes, so that any pacing changes can be based on more than a feeling
export class PhaseTimer {
    currentPhase: string = "";
    currentPhaseStartTimeMs: number = 0;
    totals: Record<string, { count: number; totalMs: number; maxMs: number }> = {};

    reset() {
        this.currentPhase = "";
        this.totals = {};
    }

    update(sessionName: string, phase: string) {
        if (phase === this.currentPhase) {
            return;
        }

        const nowMs = Date.now();

        if (this.currentPhase) {
            const durationMs = nowMs - this.currentPhaseStartTimeMs;
            const total = this.totals[this.currentPhase] ?? { count: 0, totalMs: 0, maxMs: 0 };
            this.totals[this.currentPhase] = total;

            total.count++;
            total.totalMs += durationMs;
            total.maxMs = Math.max(total.maxMs, durationMs);

            debugLog(LogCategory.Timing, `(${sessionName}) ${this.currentPhase} took ${durationMs}ms`, LogVerbosity.VeryVerbose);
        }

        this.currentPhase = phase;
        this.currentPhaseStartTimeMs = nowMs;
    }

    logSummary(sessionName: string) {
        const lines = Object.entries(this.totals)
            .sort(([_, a], [__, b]) => b.totalMs - a.totalMs)
            .map(
                ([phase, { count, totalMs, maxMs }]) =>
                    `  ${phase}: ${(totalMs / 1000).toFixed(1)}s total, ${count} times, ${(totalMs / count / 1000).toFixed(1)}s average, ${(maxMs / 1000).toFixed(1)}s longest`
            );

        debugLog(LogCategory.Timing, `(${sessionName}) where the time went:\n${lines.join("\n")}`, LogVerbosity.Verbose);
    }
}
