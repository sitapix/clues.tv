import { ReservedEvent, RETRY_MESSAGE, SessionState, UPDATE_MESSAGE } from "clues-shared";
import { useEffect, useLayoutEffect, useState } from "react";

import CoverScreen from "./CoverScreen";
import ConnectionNotice from "./ConnectionNotice";
import OpenElsewhereScreen from "./OpenElsewhereScreen";
import PauseScreen from "./PauseScreen";
import ReturnScreen from "./ReturnScreen";
import HostLayout from "../host/HostLayout";
import PlayerLayout from "../player/PlayerLayout";
import { restoreConnection, socket } from "../../misc/socket";
import { setIsBigScreen, watchScreenSize } from "../../misc/ui-scale";
import { useWakeLock } from "../../misc/wake-lock";
import { startActionWindows } from "../../session/action-window";
import { SessionContext } from "../../session/session-context";
import { startSession, useSessionStore } from "../../session/session-store";

export default function Layout() {
    const session = useSessionStore();
    const [problem, setProblem] = useState("");
    const needsRefresh = problem === UPDATE_MESSAGE;
    const { sessionName, sessionState } = session;
    const isPlayer = session.isPlayer || session.isSettingUpSolo;

    useEffect(() => {
        const showProblem = ({ message }: Error) => {
            if (message === UPDATE_MESSAGE || message === RETRY_MESSAGE) {
                setProblem(message);
            }
        };
        const clearProblem = () => setProblem("");
        socket.on(ReservedEvent.ConnectError, showProblem);
        socket.on(ReservedEvent.Connect, clearProblem);
        const stopActionWindows = startActionWindows();
        const stopSession = startSession();

        return () => {
            socket.off(ReservedEvent.ConnectError, showProblem);
            socket.off(ReservedEvent.Connect, clearProblem);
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
            {!problem && !isPlayer && !session.isAtHome && !session.isOpenElsewhere && <ConnectionNotice />}
            <main>
                {problem ? (
                    <CoverScreen
                        isPlayer={isPlayer}
                        title={needsRefresh ? "Clues! has been updated" : "We couldn’t reach the game"}
                        detail={needsRefresh ? "Refresh this page to keep playing" : "Wait a moment and try again"}
                        actions={[
                            {
                                label: needsRefresh ? "Refresh" : "Try again",
                                onClick: () => {
                                    if (needsRefresh) {
                                        location.reload();
                                    } else {
                                        setProblem("");
                                        restoreConnection();
                                    }
                                }
                            }
                        ]}
                    />
                ) : session.isOpenElsewhere ? (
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
