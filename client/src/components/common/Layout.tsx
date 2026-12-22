
import {
    AttemptReconnectResult, ClientSocket, cloneSessionPlayers, HostSocket, PauseReason, PlayerSignatures,
    ReservedEvent, ServerSocket, SessionPlayers, SessionState, SocketID, TriviaRound
} from "jparty-shared";
import { createContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { isMobile } from "react-device-detect";

import ConnectionStatus from "./ConnectionStatus";
import PauseScreen from "./PauseScreen";
import HostLayout from "../host/HostLayout";
import PlayerLayout from "../player/PlayerLayout";
import { getClientID, joinSessionName } from "../../misc/client-utils";
import { addMockSocketEventHandler, removeMockSocketEventHandler } from "../../misc/mock-socket";
import { isQAPlayer, updateQASessionName } from "../../misc/qa-dashboard";
import { isOffline } from "../../misc/env";
import { reloadWithMessage } from "../../misc/reload-message";
import { checkConnection, socket, syncClock } from "../../misc/socket";
import { LocalStorageKey } from "../../misc/ui-constants";
import { setIsBigScreen } from "../../misc/ui-scale";
import { useWakeLock } from "../../misc/wake-lock";

// shared state accessible by any client
interface LayoutContextData {
    debugMode: boolean,
    isSpectator: boolean,
    isPlayer: boolean,
    setIsPlayer: Function,
    sessionName: string,
    sessionState: SessionState,
    sessionPlayers: SessionPlayers,
    triviaRound: TriviaRound | undefined,
    categoryIndex: number,
    clueIndex: number,
    spotlightResponderID: SocketID,
    pauseReason: PauseReason | undefined
};

export const LayoutContext = createContext<LayoutContextData>({} as any);

export default function Layout() {
    const [debugMode, setDebugMode] = useState(import.meta.env.DEV);
    const [isSpectator, setIsSpectator] = useState(false);
    const [isPlayer, setIsPlayer] = useState<boolean>(isQAPlayer || isMobile || !!joinSessionName || !!localStorage[LocalStorageKey.IsPlayer]);
    const [sessionName, setSessionName] = useState("");
    const [sessionState, setSessionState] = useState(SessionState.Lobby);
    const [sessionPlayers, setSessionPlayers] = useState<SessionPlayers>({});
    const [playerSignatures, setPlayerSignatures] = useState<PlayerSignatures>({});
    const [triviaRound, setTriviaRound] = useState<TriviaRound>();
    const [categoryIndex, setCategoryIndex] = useState(-1);
    const [clueIndex, setClueIndex] = useState(-1);
    const [spotlightResponderID, setSpotlightResponderID] = useState<SocketID>("");
    const [pauseReason, setPauseReason] = useState<PauseReason | undefined>();

    const requestedHostSessionRef = useRef(false);

    // the server always sends the spotlight, then the state, then the players. they're all part of the same update, but they arrive separately.
    // hold on to them until the last one is here. otherwise, we'd show a combination that never really happened for a moment
    const heldSpotlightResponderIDRef = useRef<SocketID | undefined>(undefined);
    const heldSessionStateRef = useRef<SessionState | undefined>(undefined);

    // our socket event handlers are only created once, so refs are the only way for them to see the current value of anything
    const isPlayerRef = useRef(isPlayer);
    isPlayerRef.current = isPlayer;

    const sessionStateRef = useRef(sessionState);
    sessionStateRef.current = sessionState;

    useEffect(() => {
        document.addEventListener(ReservedEvent.VisibilityChange, handleVisibilityChange);

        socket.on(ReservedEvent.Connect, handleConnect);
        socket.on(ReservedEvent.Disconnect, handleDisconnect);
        socket.on(ServerSocket.EnableDebugMode, handleEnableDebugMode);
        socket.on(ServerSocket.UpdateSpectatorStatus, handleUpdateSpectatorStatus);
        socket.on(ServerSocket.CancelGame, handleCancelGame);
        socket.on(ServerSocket.UpdateSessionName, handleUpdateSessionName);
        socket.on(ServerSocket.UpdateSessionState, holdSessionState);
        socket.on(ServerSocket.UpdateSessionPlayers, handleUpdateSessionPlayers);
        socket.on(ServerSocket.UpdatePlayerSignatures, handleUpdatePlayerSignatures);
        socket.on(ServerSocket.UpdateTriviaRound, handleUpdateTriviaRound);
        socket.on(ServerSocket.SelectClue, handleSelectClue);
        socket.on(ServerSocket.UpdateSpotlightResponderID, holdSpotlightResponderID);
        socket.on(ServerSocket.UpdatePaused, handleUpdatePaused);
        socket.on(ServerSocket.RemovedFromGame, handleRemovedFromGame);

        addMockSocketEventHandler(ServerSocket.UpdateSessionName, handleUpdateSessionName);
        addMockSocketEventHandler(ServerSocket.UpdateSessionState, handleUpdateSessionState);
        addMockSocketEventHandler(ServerSocket.UpdateSessionPlayers, handleUpdateSessionPlayers);
        addMockSocketEventHandler(ServerSocket.UpdateTriviaRound, handleUpdateTriviaRound);
        addMockSocketEventHandler(ServerSocket.SelectClue, handleSelectClue);
        addMockSocketEventHandler(ServerSocket.UpdateSpotlightResponderID, handleUpdateSpotlightResponderID);
        addMockSocketEventHandler(ServerSocket.UpdatePaused, handleUpdatePaused);

        return () => {
            document.removeEventListener(ReservedEvent.VisibilityChange, handleVisibilityChange);

            socket.off(ReservedEvent.Connect, handleConnect);
            socket.off(ReservedEvent.Disconnect, handleDisconnect);
            socket.off(ServerSocket.EnableDebugMode, handleEnableDebugMode);
            socket.off(ServerSocket.UpdateSpectatorStatus, handleUpdateSpectatorStatus);
            socket.off(ServerSocket.CancelGame, handleCancelGame);
            socket.off(ServerSocket.UpdateSessionName, handleUpdateSessionName);
            socket.off(ServerSocket.UpdateSessionState, holdSessionState);
            socket.off(ServerSocket.UpdateSessionPlayers, handleUpdateSessionPlayers);
            socket.off(ServerSocket.UpdatePlayerSignatures, handleUpdatePlayerSignatures);
            socket.off(ServerSocket.UpdateTriviaRound, handleUpdateTriviaRound);
            socket.off(ServerSocket.SelectClue, handleSelectClue);
            socket.off(ServerSocket.UpdateSpotlightResponderID, holdSpotlightResponderID);
            socket.off(ServerSocket.UpdatePaused, handleUpdatePaused);
            socket.off(ServerSocket.RemovedFromGame, handleRemovedFromGame);

            removeMockSocketEventHandler(ServerSocket.UpdateSessionName, handleUpdateSessionName);
            removeMockSocketEventHandler(ServerSocket.UpdateSessionState, handleUpdateSessionState);
            removeMockSocketEventHandler(ServerSocket.UpdateSessionPlayers, handleUpdateSessionPlayers);
            removeMockSocketEventHandler(ServerSocket.UpdateTriviaRound, handleUpdateTriviaRound);
            removeMockSocketEventHandler(ServerSocket.SelectClue, handleSelectClue);
            removeMockSocketEventHandler(ServerSocket.UpdateSpotlightResponderID, handleUpdateSpotlightResponderID);
            removeMockSocketEventHandler(ServerSocket.UpdatePaused, handleUpdatePaused);
        }
    }, []);

    // clients disconnect all the time. it happens *UNRELIABLY* when changing tabs, apps, turning your phone on and off, etc.
    // our approach to client reconnection is simply this: it doesn't hurt to get updated state from the server, so request such updates often; just in case we need them
    // "often" meaning: anytime we connect to the server, or anytime the user returns to this tab

    useEffect(() => {
        // if we aren't connected yet, this will happen as soon as we are
        if (socket.connected) {
            handleConnect();
        }
    }, []);

    const handleVisibilityChange = async () => {
        if (document.visibilityState !== "visible") {
            return;
        }

        // if we needed a new connection, all of this will happen as soon as we have one
        if (await checkConnection()) {
            syncClock();
            handleConnect();
        }
    }

    const handleConnect = () => {
        if (isPlayerRef.current) {
            localStorage.setItem(LocalStorageKey.IsPlayer, "true");
        }

        if (localStorage[LocalStorageKey.SessionName]) {
            socket.emit(ClientSocket.AttemptReconnect, localStorage[LocalStorageKey.SessionName], getClientID(), (result: AttemptReconnectResult) => {
                switch (result) {
                    case AttemptReconnectResult.StaleSession:
                    case AttemptReconnectResult.InvalidClientID:
                        {
                            localStorage.removeItem(LocalStorageKey.SessionName);
                            reloadWithMessage("Your last game has ended");
                        }
                }
            });
        }
        else if (!isPlayerRef.current && !requestedHostSessionRef.current) {
            requestedHostSessionRef.current = true;
            socket.emit(HostSocket.Connect, getClientID());
        }
    }

    const handleDisconnect = () => {
        if (!localStorage[LocalStorageKey.SessionName]) {
            requestedHostSessionRef.current = false;
        }
    }

    const handleEnableDebugMode = () => {
        setDebugMode(true);
    }

    const handleUpdateSpectatorStatus = (isSpectator: boolean) => {
        setIsSpectator(isSpectator);
    }

    const handleCancelGame = (serverCrashed?: boolean) => {
        localStorage.removeItem(LocalStorageKey.SessionName);

        const lostProgress = sessionStateRef.current > SessionState.Lobby;

        if (serverCrashed && lostProgress) {
            reloadWithMessage("The server restarted and your game was lost. Sorry about that!", true);
        }
        else {
            reloadWithMessage("That game has ended");
        }
    }

    const handleUpdatePaused = (pauseReason: PauseReason | null | undefined) => {
        setPauseReason(pauseReason ?? undefined);
    }

    const handleRemovedFromGame = () => {
        localStorage.removeItem(LocalStorageKey.SessionName);
        reloadWithMessage("The host removed you from this game");
    }

    const handleUpdateSessionName = (sessionName: string) => {
        setSessionName(sessionName);
        localStorage.setItem(LocalStorageKey.SessionName, sessionName);
        updateQASessionName(sessionName);
    }

    const handleUpdateSessionState = (sessionState: SessionState) => {
        setSessionState(sessionState);
    }

    const holdSessionState = (sessionState: SessionState) => {
        heldSessionStateRef.current = sessionState;
    }

    const holdSpotlightResponderID = (responderID: SocketID) => {
        heldSpotlightResponderIDRef.current = responderID;
    }

    const handleUpdateSessionPlayers = (sessionPlayers: SessionPlayers) => {
        if (heldSpotlightResponderIDRef.current !== undefined) {
            setSpotlightResponderID(heldSpotlightResponderIDRef.current);
            heldSpotlightResponderIDRef.current = undefined;
        }

        if (heldSessionStateRef.current !== undefined) {
            setSessionState(heldSessionStateRef.current);
            heldSessionStateRef.current = undefined;
        }

        if (socket.id && sessionPlayers[socket.id]) {
            setIsPlayer(true);
        }

        setSessionPlayers(sessionPlayers);
    }

    const handleUpdatePlayerSignatures = (playerSignatures: PlayerSignatures) => {
        setPlayerSignatures(prevPlayerSignatures => {
            const newPlayerSignatures = { ...prevPlayerSignatures };

            for (const playerID in playerSignatures) {
                newPlayerSignatures[playerID] = { ...prevPlayerSignatures[playerID], ...playerSignatures[playerID] };
            }

            return newPlayerSignatures;
        });
    }

    const handleUpdateTriviaRound = (triviaRound: TriviaRound) => {
        if (triviaRound) {
            setTriviaRound(TriviaRound.clone(triviaRound));
        }
        else {
            setTriviaRound(undefined);
        }
    }

    const handleSelectClue = (categoryIndex: number, clueIndex: number) => {
        setCategoryIndex(categoryIndex);
        setClueIndex(clueIndex);
    }

    const handleUpdateSpotlightResponderID = (responderID: SocketID) => {
        setSpotlightResponderID(responderID);
    }

    // signatures are sent seperately from everything else, but there's no reason for our components to worry about that
    const sessionPlayersWithSignatures = useMemo(() => {
        const newSessionPlayers = cloneSessionPlayers(sessionPlayers);

        for (const playerID in newSessionPlayers) {
            const signature = playerSignatures[playerID];
            if (signature) {
                newSessionPlayers[playerID].signatureImageBase64 = signature.imageBase64;
                newSessionPlayers[playerID].signatureCanvasPath = signature.canvasPath || [];
            }
        }

        return newSessionPlayers;
    }, [sessionPlayers, playerSignatures]);

    // the TV is part of the room, so its text needs to be a lot larger
    useLayoutEffect(() => setIsBigScreen(!isPlayer), [isPlayer]);

    useWakeLock(!!sessionName && (sessionState !== SessionState.GameOver));

    let context: LayoutContextData = {
        debugMode: debugMode,
        isSpectator: isSpectator,
        isPlayer: isPlayer,
        setIsPlayer: setIsPlayer,
        sessionName: sessionName,
        sessionState: sessionState,
        sessionPlayers: sessionPlayersWithSignatures,
        triviaRound: triviaRound,
        categoryIndex: categoryIndex,
        clueIndex: clueIndex,
        spotlightResponderID: spotlightResponderID,
        pauseReason: pauseReason
    };

    return (
        <LayoutContext.Provider value={context}>
            {!isOffline && <ConnectionStatus />}
            {isPlayer ? <PlayerLayout /> : <HostLayout />}
            <PauseScreen />
        </LayoutContext.Provider>
    );
}