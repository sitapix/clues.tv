import { useSyncExternalStore } from "react";

let currentMessage = "";
const listeners = new Set<() => void>();

export function announce(message: string) {
    currentMessage = message;
    listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

// screen readers only notice when something changes inside of an element that was already there. every screen brings its own status along with it, so this
// one outlives all of them
export default function PlayerAnnouncer() {
    const message = useSyncExternalStore(subscribe, () => currentMessage);

    return (
        <div role={"status"} className={"visually-hidden"}>
            {message}
        </div>
    );
}
