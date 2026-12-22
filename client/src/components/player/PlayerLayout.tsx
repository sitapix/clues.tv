
import { Box, Flex, Spinner } from "@chakra-ui/react";
import { HostServerSocket, PlayerResponseType, PlayerState, ServerSocket, SessionAnnouncement, SessionState, TriviaClueBonus, TriviaClueDecision } from "jparty-shared";
import { useContext, useEffect, useRef, useState } from "react";
import { CSSTransition, SwitchTransition } from "react-transition-group";

import PlayerBuzzer from "./PlayerBuzzer";
import { useClueDecision, useCurrentClue } from "./PlayerClue";
import PlayerClueSelection from "./PlayerClueSelection";
import PlayerHeader from "./PlayerHeader";
import PlayerIdle from "./PlayerIdle";
import PlayerLobby from "./PlayerLobby";
import PlayerMenu from "./PlayerMenu";
import PlayerResponse from "./PlayerResponse";
import { MAX_COMPACT_SCOREBOARD_PLAYERS } from "./PlayerScoreboard";
import PlayerScoreStrip from "./PlayerScoreStrip";
import PlayerSignature from "./PlayerSignature";
import FitScreen from "../common/FitScreen";
import { LayoutContext } from "../common/Layout";
import ServerMessageAlert from "../common/ServerMessage";
import Timer from "../common/Timer";
import { socket } from "../../misc/socket";
import { Layer } from "../../misc/ui-constants";

import "../../style/components/PlayerLayout.css";

// each state represents the component currently being displayed
// importantly: multiple session states may render the same component
enum PlayerComponentState {
    None,
    Lobby,
    Idle,
    Signature,
    ClueSelection,
    Buzzer,
    Response
}

export default function PlayerLayout() {
    const sessionStateRef = useRef(null);

    const context = useContext(LayoutContext);

    const [isEditingSignature, setIsEditingSignature] = useState(false);
    const [announcement, setAnnouncement] = useState<SessionAnnouncement | undefined>();

    useEffect(() => {
        // hold on to it until the next update from the server, otherwise we'd go back to whatever was here before the announcement for a moment
        let queuedToHide = false;

        const handleShowAnnouncement = (announcement: SessionAnnouncement) => {
            queuedToHide = false;
            setAnnouncement(announcement);
        }

        const handleHideAnnouncement = (forceHide: boolean) => {
            if (forceHide) {
                queuedToHide = false;
                setAnnouncement(undefined);
            }
            else {
                queuedToHide = true;
            }
        }

        const handleUpdate = () => {
            if (queuedToHide) {
                queuedToHide = false;
                setAnnouncement(undefined);
            }
        }

        socket.on(HostServerSocket.ShowAnnouncement, handleShowAnnouncement);
        socket.on(HostServerSocket.HideAnnouncement, handleHideAnnouncement);
        socket.on(ServerSocket.UpdateSessionPlayers, handleUpdate);

        return () => {
            socket.off(HostServerSocket.ShowAnnouncement, handleShowAnnouncement);
            socket.off(HostServerSocket.HideAnnouncement, handleHideAnnouncement);
            socket.off(ServerSocket.UpdateSessionPlayers, handleUpdate);
        }
    }, []);

    const getPlayer = () => {
        if (socket.id) {
            return context.sessionPlayers[socket.id];
        }
        else if (context.debugMode) {
            return context.sessionPlayers["socket1"];
        }
    }

    const player = getPlayer();
    const isIdle = player ? ((player.state === PlayerState.Idle) || (player.state === PlayerState.PromptStartGame)) : false;

    const hasActivePrompt =
        ((context.sessionState === SessionState.PromptClueSelection) && (player?.state === PlayerState.PromptClueSelection)) ||
        ((context.sessionState === SessionState.ClueTossup) && (player?.state === PlayerState.PromptBuzz)) ||
        ((context.sessionState === SessionState.ClueResponse) && (player?.state === PlayerState.PromptClueResponse)) ||
        ((context.sessionState === SessionState.WagerResponse) && (player?.state === PlayerState.PromptWager));

    // an arriving prompt takes priority over anything else the player might be doing
    useEffect(() => {
        if (hasActivePrompt) {
            setIsEditingSignature(false);

            // the buzzer isn't always about to open, but anything else means that everyone's waiting on us
            if (player?.state !== PlayerState.PromptBuzz) {
                navigator.vibrate?.(200);
            }
        }
    }, [hasActivePrompt]);

    // the buzzer shows up while a clue is still being read, and stays until this player has had their turn or the clue is over
    const { triviaClue } = useCurrentClue();
    const ownDecision = useClueDecision(socket.id);
    const spotlightDecision = useClueDecision(context.spotlightResponderID);

    const isClueLive =
        ((context.sessionState >= SessionState.ReadingClue) && (context.sessionState <= SessionState.WaitingForClueDecision)) ||

        // if this player can still answer, the buzzers will open again after an incorrect response. there's no spotlight if time ran out instead
        ((context.sessionState === SessionState.ReadingClueDecision) && !!context.spotlightResponderID && (spotlightDecision?.decision !== TriviaClueDecision.Correct));

    const canStillBuzz = isClueLive && (triviaClue?.bonus === TriviaClueBonus.None) && !ownDecision &&
        (context.spotlightResponderID !== socket.id) && (player?.state !== PlayerState.PromptClueResponse);

    const isInGame = (context.sessionState !== SessionState.Lobby) && (context.sessionState !== SessionState.GameOver);

    // returns both the JSX component and a state representing the specific component that was returned
    const getPlayerComponent = () => {
        if (!player) {
            if (context.sessionState === SessionState.Lobby) {
                return [<PlayerLobby />, PlayerComponentState.Lobby];
            }
            else {
                return [<Box><Spinner size={"sm"} /> Getting you back in the game...</Box>, PlayerComponentState.None];
            }
        }

        if (isEditingSignature) {
            return [<PlayerSignature player={player} setIsEditingSignature={setIsEditingSignature} />, PlayerComponentState.Signature];
        }
        else if (canStillBuzz) {
            return [<PlayerBuzzer />, PlayerComponentState.Buzzer];
        }
        else if (isIdle) {
            return [<PlayerIdle player={player} announcement={announcement} setIsEditingSignature={setIsEditingSignature} promptStartGame={player.state === PlayerState.PromptStartGame} />, PlayerComponentState.Idle];
        }

        // players are idle by default unless there's a specific combination of session and player state that indicates they're
        // doing something else (i.e. responding, selecting a clue)
        switch (context.sessionState) {
            case SessionState.PromptClueSelection:
                {
                    if (player.state === PlayerState.PromptClueSelection) {
                        return [<PlayerClueSelection />, PlayerComponentState.ClueSelection];
                    }
                }
                break;
            case SessionState.ClueResponse:
                {
                    if (player.state === PlayerState.PromptClueResponse) {
                        return [<PlayerResponse player={player} responseType={PlayerResponseType.Clue} />, PlayerComponentState.Response];
                    }
                }
                break;
            case SessionState.WagerResponse:
                {
                    if (player.state === PlayerState.PromptWager) {
                        return [<PlayerResponse player={player} responseType={PlayerResponseType.Wager} />, PlayerComponentState.Response];
                    }
                }
                break;
        }

        return [<PlayerIdle player={player} announcement={announcement} setIsEditingSignature={setIsEditingSignature} />, PlayerComponentState.Idle];
    }

    const [PlayerComponent, componentState] = getPlayerComponent();

    // the idle screen already has a full scoreboard
    const showScoreStrip = [PlayerComponentState.ClueSelection, PlayerComponentState.Buzzer, PlayerComponentState.Response].includes(componentState as PlayerComponentState) &&
        // the board needs all the space it can get
        !((componentState === PlayerComponentState.ClueSelection) && (Object.keys(context.sessionPlayers).length > MAX_COMPACT_SCOREBOARD_PLAYERS));

    return (
        <>
            <Timer small />
            <ServerMessageAlert />

            {/* everything that's always on screen lives in the same bar, so that it can never cover up what the player is trying to do */}
            <Flex id={"player-top-bar"} zIndex={Layer.Middle}>
                <PlayerMenu />
            </Flex>

            {isInGame && player && <PlayerHeader player={player} />}

            <Flex className={"player-screen"}>
                <FitScreen>
                    <SwitchTransition>
                        <CSSTransition key={componentState as PlayerComponentState} nodeRef={sessionStateRef} timeout={0} classNames={"session-state"}
                            appear mountOnEnter unmountOnExit>

                            <Box ref={sessionStateRef} className={"player-component"}>
                                {PlayerComponent}
                                {showScoreStrip && <PlayerScoreStrip />}
                            </Box>
                        </CSSTransition>
                    </SwitchTransition>
                </FitScreen>
            </Flex>
        </>
    );
}
