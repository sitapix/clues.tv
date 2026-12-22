import { CheatSocket, isEnumValue } from "jparty-shared";

import { LocalStorageKey } from "./ui-constants";
import { applyUIScale } from "./ui-scale";

const qaParams = new URLSearchParams(window.location.search);
const qaRole = qaParams.get("qa");

export const isQAHost = qaRole === "host";
export const isQAPlayer = qaRole === "player";
export const isQAMode = isQAHost || isQAPlayer;
export const qaSessionName = qaParams.get("session") || "";
export const qaPlayerName = qaParams.get("name") || "";

export function leaveQASession() {
    if (!isQAMode) {
        return;
    }

    const params = new URLSearchParams(window.location.search);
    params.delete("session");
    params.delete("name");
    params.delete("rejoin");
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
}

export function updateQASessionName(sessionName: string) {
    if (isQAHost && window.parent !== window) {
        window.parent.postMessage({ type: "jparty-qa-session-name", sessionName: sessionName }, window.location.origin);
    }
}

// QA clients all share the same localStorage
// setup a fake local storage interface instead so each of them can have their own local storage
if (isQAMode) {
    const fakeLocalStorageRecord: Record<string, string> = {};

    const fakeLocalStorageMethods = {
        getItem: (key: string) => (key in fakeLocalStorageRecord ? fakeLocalStorageRecord[key] : null),
        setItem: (key: string, value: string) => {
            fakeLocalStorageRecord[key] = String(value);
        },
        removeItem: (key: string) => {
            delete fakeLocalStorageRecord[key];
        },
        clear: () => {
            Object.keys(fakeLocalStorageRecord).forEach(key => delete fakeLocalStorageRecord[key]);
        },
        key: (index: number) => Object.keys(fakeLocalStorageRecord)[index] ?? null,
        get length() {
            return Object.keys(fakeLocalStorageRecord).length;
        }
    };

    const fakeLocalStorage = new Proxy(fakeLocalStorageMethods, {
        get(target, prop) {
            if (typeof prop !== "string" || prop in target) {
                return Reflect.get(target, prop);
            }

            return fakeLocalStorageRecord[prop];
        },
        set(_target, prop, value) {
            if (typeof prop === "string") {
                fakeLocalStorageRecord[prop] = String(value);
            }

            return true;
        },
        deleteProperty(_target, prop) {
            if (typeof prop === "string") {
                delete fakeLocalStorageRecord[prop];
            }

            return true;
        },
        has(target, prop) {
            return prop in target || (typeof prop === "string" && prop in fakeLocalStorageRecord);
        }
    });

    Object.defineProperty(window, "localStorage", { value: fakeLocalStorage, configurable: true });

    const qaClientID = qaParams.get("clientid");
    if (qaClientID) {
        fakeLocalStorageRecord[LocalStorageKey.ClientID] = qaClientID;
    }

    // the parts of a socket that we need to get in between of. socket.io keeps most of these to itself
    interface LaggySocket {
        emit: (...args: unknown[]) => unknown;
        onevent: (...args: unknown[]) => void;
        onack: (...args: unknown[]) => void;
        flags: object;
        qaLagWrapped?: boolean;
    }

    let qaLagMs = 0;

    // things like socket.timeout() only apply to the very next message, which might be a different one by the time that this one is sent
    function wrapEmitWithQALag(socket: LaggySocket) {
        const emit = socket.emit.bind(socket);

        return (...args: unknown[]) => {
            if (qaLagMs <= 0) {
                return emit(...args);
            }

            const flags = socket.flags;
            socket.flags = {};

            setTimeout(() => {
                socket.flags = flags;
                emit(...args);
            }, qaLagMs);

            return socket;
        };
    }

    function wrapWithQALag(fn: (...args: unknown[]) => void) {
        return (...args: unknown[]) => {
            if (qaLagMs > 0) {
                setTimeout(() => fn(...args), qaLagMs);
            } else {
                fn(...args);
            }
        };
    }

    function applyQALag(socket: LaggySocket, lagMs: number) {
        qaLagMs = Math.max(lagMs || 0, 0);

        if (!socket.qaLagWrapped) {
            socket.qaLagWrapped = true;
            socket.emit = wrapEmitWithQALag(socket);
            socket.onevent = wrapWithQALag(socket.onevent.bind(socket));
            socket.onack = wrapWithQALag(socket.onack.bind(socket));
        }
    }

    // everything that the dashboard around us can ask for
    type QAMessage =
        { type: "jparty-qa-font-size"; fontSizePx: number } | { type: "jparty-qa-cheat"; cheat: unknown } | { type: "jparty-qa-lag"; lagMs: number };

    window.addEventListener("message", event => {
        if (event.origin !== window.location.origin) {
            return;
        }

        const data: QAMessage | null | undefined = event.data;
        if (!data) {
            return;
        }

        if (data.type === "jparty-qa-font-size") {
            applyUIScale();

            if (data.fontSizePx > 0) {
                document.documentElement.style.fontSize = `${data.fontSizePx}px`;
            }
        }

        if (data.type === "jparty-qa-cheat" && isEnumValue(CheatSocket, data.cheat)) {
            const { cheat } = data;
            import("./socket").then(({ socket }) => socket.emit(cheat));
        }

        if (data.type === "jparty-qa-lag") {
            import("./socket").then(({ socket }) => applyQALag(socket as unknown as LaggySocket, data.lagMs));
        }
    });

    if (isQAPlayer && qaSessionName && qaParams.get("rejoin") === "1") {
        fakeLocalStorageRecord[LocalStorageKey.SessionName] = qaSessionName;

        qaParams.delete("rejoin");
        window.history.replaceState(null, "", `${window.location.pathname}?${qaParams.toString()}`);
    }
}
