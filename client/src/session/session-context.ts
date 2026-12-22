import { createContext, useContext } from "react";

import { getClueView } from "./clue-view";
import { ClientSession } from "./session-store";

export const SessionContext = createContext<ClientSession>({} as any);

export function useSession() {
    return useContext(SessionContext);
}

export function useClueView() {
    return getClueView(useSession());
}
