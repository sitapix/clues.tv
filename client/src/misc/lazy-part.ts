import { type ComponentType, lazy } from "react";

// long enough for whatever they came here for to be done first
const PRELOAD_DELAY_MS = 2000;

// for the parts of the app that nobody needs right away, like what's in a menu. they'd only make everyone wait longer for the first screen.
// they still show up on their own soon after, because a menu should open right away, and an update could replace these files in the middle of a game
export function lazyPart<Props extends object>(load: () => Promise<{ default: ComponentType<Props> }>, { preload = true } = {}) {
    let loading: ReturnType<typeof load> | undefined;

    const loadOnce = () => {
        loading ??= load().catch(error => {
            // the connection might be back by the time they open it
            loading = undefined;
            throw error;
        });

        return loading;
    };

    if (preload) {
        const startPreload = () => setTimeout(() => loadOnce().catch(() => {}), PRELOAD_DELAY_MS);

        if (document.readyState === "complete") {
            startPreload();
        } else {
            window.addEventListener("load", startPreload, { once: true });
        }
    }

    return lazy(loadOnce);
}
