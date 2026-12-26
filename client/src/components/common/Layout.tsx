import { SessionState } from "clues-shared";
import { useEffect, useLayoutEffect } from "react";

import ConnectionStatus from "./ConnectionStatus";
import OpenElsewhereScreen from "./OpenElsewhereScreen";
import PauseScreen from "./PauseScreen";
import HostLayout from "../host/HostLayout";
import PlayerLayout from "../player/PlayerLayout";
import { isOffline } from "../../misc/env";
import { setIsBigScreen } from "../../misc/ui-scale";
import { useWakeLock } from "../../misc/wake-lock";
import { startActionWindows } from "../../session/action-window";
import { SessionContext } from "../../session/session-context";
import { startSession, useSessionStore } from "../../session/session-store";

export default function Layout() {
    const session = useSessionStore();
    const { sessionName, sessionState } = session;
    const isPlayer = session.isPlayer || session.isSettingUpSolo;

    useEffect(() => {
        const stopActionWindows = startActionWindows();
        const stopSession = startSession();

        return () => {
            stopActionWindows();
            stopSession();
        };
    }, []);

    // the TV is part of the room, so its text needs to be a lot larger
    useLayoutEffect(() => setIsBigScreen(!isPlayer), [isPlayer]);

    useWakeLock(!!sessionName && sessionState !== SessionState.GameOver);

    return (
        <SessionContext.Provider value={session}>
            {/* until they pick something, it doesn't matter whether we're connected */}
            {!isOffline && !session.isAtHome && !session.isOpenElsewhere && <ConnectionStatus />}
            <main>
                {session.isOpenElsewhere ? (
                    <OpenElsewhereScreen />
                ) : (
                    <>
                        {isPlayer ? <PlayerLayout /> : <HostLayout />}
                        <PauseScreen />
                    </>
                )}
            </main>
        </SessionContext.Provider>
    );
}
