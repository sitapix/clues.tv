import { createContext, useContext } from "react";

import { getClueView } from "./clue-view";
import type { ClientSession } from "./session-store";

export const SessionContext = createContext<ClientSession | undefined>(undefined);

export function useSession() {
    const session = useContext(SessionContext);
    if (!session) {
        throw new Error("useSession: there's no session outside of the layout");
    }

    return session;
}

export function useClueView() {
    return getClueView(useSession());
}
