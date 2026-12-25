import { Box, Button, Flex, Spinner } from "@chakra-ui/react";
import { HostSocket, type Player, PlayerResponseType, PlayerState, ServerSocket, SessionState } from "clues-shared";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { PiPauseFill } from "react-icons/pi";
import { CSSTransition, SwitchTransition } from "react-transition-group";

import PhoneLobby from "./PhoneLobby";
import PlayerAnnouncer from "./PlayerAnnouncer";
import PlayerBuzzer from "./PlayerBuzzer";
import PlayerClueSelection from "./PlayerClueSelection";
import PlayerHeader from "./PlayerHeader";
import PlayerIdle from "./PlayerIdle";
import PlayerLobby from "./PlayerLobby";
import PlayerMenu from "./PlayerMenu";
import PlayerResponse from "./PlayerResponse";
import PlayerScoreTiles from "./PlayerScoreTiles";
import PlayerSignature from "./PlayerSignature";
import SkipButton from "./SkipButton";
import SoloAudio from "./SoloAudio";
import SoloSetup from "./SoloSetup";
import FitScreen from "../common/FitScreen";
import ServerMessageAlert from "../common/ServerMessage";
import Timer from "../common/Timer";
import { socket } from "../../misc/socket";
import { useStillPage } from "../../misc/still-page";
import { useTapCooldown } from "../../misc/tap-cooldown";
import { Layer } from "../../misc/ui-constants";
import { useVisibleHeight } from "../../misc/visible-height";
import { onServerEvent } from "../../session/server-events";
import { useClueView, useSession } from "../../session/session-context";

import "../../style/components/PlayerLayout.css";

// each state represents the component currently being displayed
// importantly: multiple session states may render the same component
const PlayerComponentState = {
    None: 0,
    Lobby: 1,
    Idle: 2,
    Signature: 3,
    ClueSelection: 4,
    Buzzer: 5,
    Response: 6,
    SoloSetup: 7,
    PhoneLobby: 8
} as const;

type PlayerComponentState = (typeof PlayerComponentState)[keyof typeof PlayerComponentState];

// the board needs all the space it can get, and our own score is always in the header
const SCORE_TILE_STATES: PlayerComponentState[] = [PlayerComponentState.Idle, PlayerComponentState.Buzzer, PlayerComponentState.Response];

// the answer screen isn't one of these. it has to fit above the keyboard
const FORM_STATES: PlayerComponentState[] = [PlayerComponentState.Lobby, PlayerComponentState.SoloSetup];

// even the largest phones don't have this much room above the keyboard
const MIN_SCORE_TILES_HEIGHT_PX = 450;

// a small phone with its keyboard open
const CRAMPED_HEIGHT_PX = 340;

export default function PlayerLayout() {
    const sessionStateRef = useRef(null);

    const context = useSession();

    const [isEditingSignature, setIsEditingSignature] = useState(false);

    const player: Player | undefined = context.sessionPlayers[context.ownPlayerID];
    const isIdle = player ? player.state === PlayerState.Idle || player.state === PlayerState.PromptStartGame : false;

    const hasActivePrompt =
        (context.sessionState === SessionState.PromptClueSelection && player?.state === PlayerState.PromptClueSelection) ||
        (context.sessionState === SessionState.ClueTossup && player?.state === PlayerState.PromptBuzz) ||
        (context.sessionState === SessionState.ClueResponse && player?.state === PlayerState.PromptClueResponse) ||
        (context.sessionState === SessionState.WagerResponse && player?.state === PlayerState.PromptWager);

    // an arriving prompt takes priority over anything else the player might be doing. one prompt can also lead straight into another
    const activePrompt = hasActivePrompt ? player?.state : undefined;

    useEffect(() => {
        if (activePrompt !== undefined) {
            setIsEditingSignature(false);

            // the buzzer isn't always about to open, but anything else means that everyone's waiting on us
            if (activePrompt !== PlayerState.PromptBuzz) {
                navigator.vibrate?.(200);
            }
        }
    }, [activePrompt]);

    // the big screen already said something, but they might not be in the same room as it
    useEffect(() => onServerEvent(ServerSocket.NudgeClueSelector, () => navigator.vibrate?.([200, 100, 200])), []);

    const clueView = useClueView();
    const canStillBuzz = clueView.canStillBuzz(context.ownPlayerID);

    const isInGame = context.sessionState !== SessionState.Lobby && context.sessionState !== SessionState.GameOver;

    // returns both the JSX component and a state representing the specific component that was returned
    const getPlayerComponent = (): { component: ReactNode; state: PlayerComponentState } => {
        // a solo game never waits in the lobby, unless there was something wrong with it
        if (context.isSettingUpSolo || (context.isSolo && context.sessionState === SessionState.Lobby)) {
            return { component: <SoloSetup />, state: PlayerComponentState.SoloSetup };
        }

        if (!player) {
            if (context.sessionState === SessionState.Lobby) {
                return { component: <PlayerLobby />, state: PlayerComponentState.Lobby };
            } else {
                return {
                    component: (
                        <Box>
                            <Spinner size={"sm"} /> Getting you back in the game...
                        </Box>
                    ),
                    state: PlayerComponentState.None
                };
            }
        }

        if (isEditingSignature) {
            return { component: <PlayerSignature player={player} setIsEditingSignature={setIsEditingSignature} />, state: PlayerComponentState.Signature };
        } else if (canStillBuzz) {
            return { component: <PlayerBuzzer />, state: PlayerComponentState.Buzzer };
        } else if (!context.hasBigScreen && clueView.isBoardOpen) {
            // there's no big screen, so this is the only place to see the board while someone else is picking
            return { component: <PlayerClueSelection />, state: PlayerComponentState.ClueSelection };
        } else if (!context.hasBigScreen && context.sessionState === SessionState.Lobby) {
            return { component: <PhoneLobby player={player} setIsEditingSignature={setIsEditingSignature} />, state: PlayerComponentState.PhoneLobby };
        } else if (isIdle) {
            return {
                component: (
                    <PlayerIdle player={player} setIsEditingSignature={setIsEditingSignature} promptStartGame={player.state === PlayerState.PromptStartGame} />
                ),
                state: PlayerComponentState.Idle
            };
        }

        // players are idle by default unless there's a specific combination of session and player state that indicates they're
        // doing something else (i.e. responding, selecting a clue)
        switch (context.sessionState) {
            case SessionState.PromptClueSelection:
                {
                    if (player.state === PlayerState.PromptClueSelection) {
                        return { component: <PlayerClueSelection />, state: PlayerComponentState.ClueSelection };
                    }
                }
                break;
            case SessionState.ClueResponse:
                {
                    if (player.state === PlayerState.PromptClueResponse) {
                        return { component: <PlayerResponse player={player} responseType={PlayerResponseType.Clue} />, state: PlayerComponentState.Response };
                    }
                }
                break;
            case SessionState.WagerResponse:
                {
                    if (player.state === PlayerState.PromptWager) {
                        return { component: <PlayerResponse player={player} responseType={PlayerResponseType.Wager} />, state: PlayerComponentState.Response };
                    }
                }
                break;
        }

        return { component: <PlayerIdle player={player} setIsEditingSignature={setIsEditingSignature} />, state: PlayerComponentState.Idle };
    };

    const { component, state: componentState } = getPlayerComponent();
    const { isCoolingDown, tapHandlers } = useTapCooldown(componentState === PlayerComponentState.Buzzer, activePrompt === PlayerState.PromptClueSelection);

    // the clock is running, and nobody else's score is going to help. a wager is different, because it depends on everyone's scores
    const isAnswering = componentState === PlayerComponentState.Response && context.sessionState === SessionState.ClueResponse;

    useStillPage();
    const visibleHeight = useVisibleHeight(componentState === PlayerComponentState.Response);
    const isKeyboardOpen = !!visibleHeight && visibleHeight < MIN_SCORE_TILES_HEIGHT_PX;
    const isCramped = !!visibleHeight && visibleHeight < CRAMPED_HEIGHT_PX;

    // everyone's score is already on screen (see PlayerIdle)
    const isScoreboardOpen = componentState === PlayerComponentState.Idle && !clueView.isPlaying && !clueView.isLastClue;

    const showScoreTiles = isInGame && !isScoreboardOpen && !isAnswering && !isKeyboardOpen && SCORE_TILE_STATES.includes(componentState);

    return (
        <>
            <Timer small />
            {(context.isPhoneHost || context.isSettingUpSolo) && <SoloAudio />}
            <ServerMessageAlert />
            <PlayerAnnouncer />

            {/* everything that's always on screen lives in the same bar, so that it can never cover up what the player is trying to do */}
            <Flex id={"player-top-bar"} zIndex={Layer.Middle}>
                {context.isPhoneHost && isInGame && !context.pauseReason && (
                    // there's a score next to this, so it can't take up much space
                    <Button onClick={() => socket.emit(HostSocket.UpdatePaused, true)} className={"menu-button"} aria-label={"Pause"} padding={0}>
                        <PiPauseFill />
                    </Button>
                )}
                <PlayerMenu />
            </Flex>

            {isInGame && player && <PlayerHeader player={player} />}

            <Flex
                className={`player-screen ${isCoolingDown ? "cooling-down" : ""} ${isCramped ? "cramped" : ""}`}
                style={visibleHeight ? { height: visibleHeight } : undefined}
                {...tapHandlers}
            >
                <FitScreen ignoresKeyboard={FORM_STATES.includes(componentState)}>
                    <SwitchTransition>
                        <CSSTransition
                            key={componentState}
                            nodeRef={sessionStateRef}
                            timeout={0}
                            classNames={"session-state"}
                            appear
                            mountOnEnter
                            unmountOnExit
                        >
                            <Box ref={sessionStateRef} className={"player-component"}>
                                {component}
                            </Box>
                        </CSSTransition>
                    </SwitchTransition>
                </FitScreen>

                {/* the board and the buzzer both need this corner, and there's always something to do on those */}
                {context.isSolo && isInGame && componentState === PlayerComponentState.Idle && <SkipButton />}

                {/* always along the bottom edge, no matter how much there is to fit above it */}
                {showScoreTiles && <PlayerScoreTiles />}
            </Flex>
        </>
    );
}
