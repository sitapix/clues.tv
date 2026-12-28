import { Box, Button, Flex, Spinner } from "@chakra-ui/react";
import { HostSocket, type Player, PlayerResponseType, PlayerState, ServerSocket, SessionState } from "clues-shared";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { PiPauseFill } from "react-icons/pi";
import { CSSTransition, SwitchTransition } from "react-transition-group";

import PhoneLobby from "./PhoneLobby";
import PlayerAnnouncer from "./PlayerAnnouncer";
import PlayerBuzzer from "./PlayerBuzzer";
import PlayerClueSelection from "./PlayerClueSelection";
import PlayerConnectionNotice from "./PlayerConnectionNotice";
import PlayerHeader from "./PlayerHeader";
import PlayerIdle from "./PlayerIdle";
import PlayerLobby from "./PlayerLobby";
import PlayerMenu from "./PlayerMenu";
import PlayerResponse from "./PlayerResponse";
import PlayerScoreTiles from "./PlayerScoreTiles";
import PlayerSignature from "./PlayerSignature";
import SoloAudio from "./SoloAudio";
import SoloSetup from "./SoloSetup";
import FitScreen from "../common/FitScreen";
import ServerMessageAlert from "../common/ServerMessage";
import Timer from "../common/Timer";
import { useConnectionLost } from "../../misc/connection-lost";
import { socket } from "../../misc/socket";
import { useStillPage } from "../../misc/still-page";
import { useTapCooldown } from "../../misc/tap-cooldown";
import { Layer } from "../../misc/ui-constants";
import { useVisibleHeight } from "../../misc/visible-height";
import { clearResponseDraft } from "../../session/response-draft";
import { onServerEvent } from "../../session/server-events";
import { useClueView, useSession } from "../../session/session-context";

import "../../style/components/PlayerLayout.css";

// each state represents the component currently being displayed
// importantly: multiple session states may render the same component
const PlayerComponentState = {
    None: 0,
    Lobby: 1,
    Idle: 2,
    ClueSelection: 3,
    Buzzer: 4,
    Response: 5,
    SoloSetup: 6,
    PhoneLobby: 7
} as const;

type PlayerComponentState = (typeof PlayerComponentState)[keyof typeof PlayerComponentState];

// everyone's waiting for these. the buzzer isn't one of them, because it's up to them whether they want to
const TURN_LABELS: { [state in PlayerState]?: string } = {
    [PlayerState.PromptClueSelection]: "Your pick!",
    [PlayerState.PromptClueResponse]: "Your turn to answer",
    [PlayerState.PromptWager]: "Your turn to wager"
};

// the answer screen isn't one of these. it has to fit above the keyboard
const FORM_STATES: PlayerComponentState[] = [PlayerComponentState.Lobby, PlayerComponentState.SoloSetup];

// even the largest phones don't have this much room above the keyboard
const MIN_SCORE_TILES_HEIGHT_PX = 450;

// a small phone with its keyboard open
const CRAMPED_HEIGHT_PX = 340;

export default function PlayerLayout() {
    const sessionStateRef = useRef(null);
    const screenRef = useRef<HTMLDivElement>(null);

    const context = useSession();

    const [isEditingSignature, setIsEditingSignature] = useState(false);
    const editSignature = () => setIsEditingSignature(true);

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

    const { responseWindowID } = context;
    const isAnyoneResponding = context.sessionState === SessionState.ClueResponse || context.sessionState === SessionState.WagerResponse;

    useEffect(() => {
        if (!isAnyoneResponding) {
            clearResponseDraft();
        }
    }, [isAnyoneResponding]);

    // the big screen already said something, but they might not be in the same room as it
    useEffect(() => onServerEvent(ServerSocket.NudgeClueSelector, () => navigator.vibrate?.([200, 100, 200])), []);

    const clueView = useClueView();
    const canStillBuzz = clueView.canStillBuzz(context.ownPlayerID);

    const isInGame = context.sessionState !== SessionState.Lobby && context.sessionState !== SessionState.GameOver;

    // returns both the JSX component and a state representing the specific component that was returned
    const getPlayerComponent = (): { component: ReactNode; state: PlayerComponentState } => {
        // a solo game never waits in the lobby, unless there was something wrong with it
        if (context.isSettingUpSolo || (context.isSolo && context.sessionState === SessionState.Lobby)) {
            return { component: <SoloSetup onEditSignature={editSignature} />, state: PlayerComponentState.SoloSetup };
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

        if (canStillBuzz) {
            return { component: <PlayerBuzzer />, state: PlayerComponentState.Buzzer };
        } else if (!context.hasBigScreen && clueView.isBoardOpen) {
            // there's no big screen, so this is the only place to see the board while someone else is picking
            return { component: <PlayerClueSelection />, state: PlayerComponentState.ClueSelection };
        } else if (!context.hasBigScreen && context.sessionState === SessionState.Lobby) {
            return { component: <PhoneLobby onEditSignature={editSignature} />, state: PlayerComponentState.PhoneLobby };
        } else if (isIdle) {
            return {
                component: <PlayerIdle player={player} onEditSignature={editSignature} promptStartGame={player.state === PlayerState.PromptStartGame} />,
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
                        return {
                            component: (
                                <PlayerResponse key={responseWindowID} windowID={responseWindowID} player={player} responseType={PlayerResponseType.Clue} />
                            ),
                            state: PlayerComponentState.Response
                        };
                    }
                }
                break;
            case SessionState.WagerResponse:
                {
                    if (player.state === PlayerState.PromptWager) {
                        return {
                            component: (
                                <PlayerResponse key={responseWindowID} windowID={responseWindowID} player={player} responseType={PlayerResponseType.Wager} />
                            ),
                            state: PlayerComponentState.Response
                        };
                    }
                }
                break;
        }

        return { component: <PlayerIdle player={player} onEditSignature={editSignature} />, state: PlayerComponentState.Idle };
    };

    const { component, state: componentState } = getPlayerComponent();
    const clueID = clueView.triviaClue?.id;

    // every screen scrolls in the same place, so the next one would start out wherever they left the last one
    // biome-ignore lint/correctness/useExhaustiveDependencies: these aren't used in here, but they're what makes it a different screen
    useLayoutEffect(() => {
        screenRef.current?.scrollTo(0, 0);
    }, [componentState, clueID]);

    const { isCoolingDown, tapHandlers } = useTapCooldown(
        componentState === PlayerComponentState.Buzzer,
        activePrompt === PlayerState.PromptClueSelection || context.sessionState === SessionState.GameOver
    );

    useStillPage();
    const isConnectionLost = useConnectionLost();

    // the last screen stays for a moment after there's a new one, and it shouldn't have to fit above a keyboard that isn't for it
    const [shownState, setShownState] = useState<PlayerComponentState | undefined>(undefined);
    const visibleHeight = useVisibleHeight(shownState === PlayerComponentState.Response);
    const isKeyboardOpen = !!visibleHeight && visibleHeight < MIN_SCORE_TILES_HEIGHT_PX;
    const isCramped = !!visibleHeight && visibleHeight < CRAMPED_HEIGHT_PX;

    // a wager depends on everyone's scores, but there's only room for them without a keyboard. every other screen brings its own
    const showScoreTiles = context.sessionState === SessionState.WagerResponse && componentState === PlayerComponentState.Response && !isKeyboardOpen;

    return (
        <>
            <Timer small />
            {(context.isPhoneHost || context.isSettingUpSolo) && <SoloAudio />}
            <ServerMessageAlert isAtTop />
            <PlayerAnnouncer />
            <PlayerSignature isOpen={isEditingSignature} onClose={() => setIsEditingSignature(false)} />

            {/* everything that's always on screen lives in the same bar, so that it can never cover up what the player is trying to do */}
            <Flex id={"player-top-bar"} zIndex={Layer.Middle}>
                {context.isPhoneHost && isInGame && !context.pauseReason && !isConnectionLost && (
                    // there's a score next to this, so it can't take up much space
                    <Button onClick={() => socket.emit(HostSocket.UpdatePaused, true)} className={"menu-button"} aria-label={"Pause"}>
                        <PiPauseFill />
                    </Button>
                )}
                {/* nobody can take their turn while the game's paused */}
                <PlayerMenu
                    onEditSignature={editSignature}
                    turnLabel={activePrompt === undefined || context.pauseReason ? undefined : TURN_LABELS[activePrompt]}
                />
            </Flex>

            {isInGame && player ? (
                <PlayerHeader player={player} isConnectionLost={isConnectionLost} />
            ) : (
                // until they pick something, it doesn't matter whether we're connected
                isConnectionLost &&
                !context.isAtHome && (
                    <Flex id={"player-header"} className={"only-notice"}>
                        <PlayerConnectionNotice />
                    </Flex>
                )
            )}

            <Flex
                ref={screenRef}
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
                            onEnter={() => setShownState(componentState)}
                        >
                            <Box ref={sessionStateRef} className={"player-component"}>
                                {component}
                            </Box>
                        </CSSTransition>
                    </SwitchTransition>
                </FitScreen>

                {/* right above where the keyboard would be */}
                {showScoreTiles && <PlayerScoreTiles />}
            </Flex>
        </>
    );
}
