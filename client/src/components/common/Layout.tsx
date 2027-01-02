import { SessionState } from "clues-shared";
import { useEffect, useLayoutEffect } from "react";

import ConnectionNotice from "./ConnectionNotice";
import OpenElsewhereScreen from "./OpenElsewhereScreen";
import PauseScreen from "./PauseScreen";
import ReturnScreen from "./ReturnScreen";
import HostLayout from "../host/HostLayout";
import PlayerLayout from "../player/PlayerLayout";
import { setIsBigScreen, watchScreenSize } from "../../misc/ui-scale";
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
    useEffect(watchScreenSize, []);

    useWakeLock(!!sessionName && sessionState !== SessionState.GameOver);

    return (
        <SessionContext.Provider value={session}>
            {/* until they pick something, it doesn't matter whether we're connected */}
            {!isPlayer && !session.isAtHome && !session.isOpenElsewhere && <ConnectionNotice />}
            <main>
                {session.isOpenElsewhere ? (
                    <OpenElsewhereScreen />
                ) : session.isAskingToReturn ? (
                    <ReturnScreen />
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
