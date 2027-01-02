import dotenv from "dotenv";
import { getTimeStamp } from "clues-shared";

dotenv.config({ quiet: true });

// label for easier log searching
export const LogCategory = {
    Server: "server",
    ClientConnection: "client_connection",
    TriviaDatabase: "trivia_db",
    Buzz: "buzz",
    ClueDecision: "clue_decision",
    Voice: "voice",
    Timeout: "timeout",
    Timing: "timing"
} as const;

export type LogCategory = (typeof LogCategory)[keyof typeof LogCategory];

export const LogVerbosity = {
    Normal: 0,
    Verbose: 1,
    VeryVerbose: 2
} as const;

export type LogVerbosity = (typeof LogVerbosity)[keyof typeof LogVerbosity];

export function debugLog(category: LogCategory, message: unknown, verbosity: LogVerbosity) {
    let logLevel: number = process.env.LOG_LEVEL ? parseInt(process.env.LOG_LEVEL, 10) : LogVerbosity.Normal;
    if (process.env.DEBUG_MODE && logLevel < LogVerbosity.Verbose) {
        logLevel = LogVerbosity.Verbose;
    }

    if (verbosity > logLevel) {
        return;
    }

    if (typeof message === "object") {
        console.dir(message, { depth: null });
    } else {
        console.log(formatDebugLog(`[${category}] ${message}`));
    }
}

export function formatDebugLog(message: string) {
    // don't log a timestamp in production, that environment logs a timestamp already
    const timestamp = process.env.NODE_ENV === "production" ? "" : `(${getTimeStamp()}) `;

    return `${timestamp}: ${message}`;
}

// an exception can contain a request, a clue or someone's answer. only log the details locally
export function logError(context: string, error: unknown) {
    console.error(process.env.DEBUG_MODE ? error : context);
}
