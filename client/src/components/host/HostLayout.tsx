import { Box, Center, Flex } from "@chakra-ui/react";
import { getEnumName, SessionAnnouncement, SessionState, SessionTimeoutType, TriviaClueBonus } from "clues-shared";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { GoMute } from "react-icons/go";
import { CSSTransition, SwitchTransition } from "react-transition-group";

import HostAppeal from "./HostAppeal";
import HostClue from "./HostClue";
import HostGameOver from "./HostGameOver";
import HostHome from "./HostHome";
import HostLobby from "./HostLobby";
import HostMenu, { HostMenuSection } from "./HostMenu";
import HostRound from "./HostRound";
import HostWager from "./HostWager";
import Announcement from "./HostAnnouncement";
import LoadingLights from "../common/LoadingLights";
import ServerMessageAlert from "../common/ServerMessage";
import Timer from "../common/Timer";
import { useHostAudio } from "../../audio/host-audio";
import { Layer } from "../../misc/ui-constants";
import { setHostView } from "../../misc/ui-scale";
import { useIsActionWindowOpen } from "../../session/action-window";
import { useClueView, useSession } from "../../session/session-context";

import "../../style/components/HostLayout.css";

// these are found on the board, so they grow out of a panel like any other clue
const CLUE_BONUS_ANNOUNCEMENTS: SessionAnnouncement[] = [
    SessionAnnouncement.ClueBonusWager,
    SessionAnnouncement.ClueBonusAllWager,
    SessionAnnouncement.ClueBonusAllPlay
];

const HostComponentState = {
    None: 0,
    Announcement: 1,
    Lobby: 2,
    Round: 3,
    GameOver: 4,
    Home: 5
} as const;

type HostComponentState = (typeof HostComponentState)[keyof typeof HostComponentState];

export default function HostLayout() {
    const sessionStateRef = useRef(null);

    const context = useSession();
    const [menuSection, setMenuSection] = useState<HostMenuSection | undefined>();
    const { announcement, readingCategoryIndex, numSubmittedResponders, numResponders, showCorrectAnswer } = context;
    const { triviaCategory, triviaClue } = useClueView();

    // on a small screen, the menu covers everything that would otherwise be too large
    const canScroll = context.sessionState === SessionState.Lobby || menuSection !== undefined;
    const view = context.isAtHome ? "home" : canScroll ? "scrollable" : "board";

    useLayoutEffect(() => setHostView(view), [view]);

    // everyone's buzzer opens at the same time, and so does ours
    const buzzersOpen = useIsActionWindowOpen(SessionTimeoutType.BuzzWindow) && context.sessionState === SessionState.ClueTossup;

    const { isMuted } = useHostAudio(context.sessionState, triviaClue?.bonus, context.isAtHome);

    // whoever starts the game from here turns on the sound by doing it. but it could also be started from a phone, and then nobody would hear a thing
    const isLobby = context.sessionState === SessionState.Lobby;
    const isSoundNeeded = isLobby ? Object.keys(context.sessionPlayers).length > 0 : context.sessionState !== SessionState.GameOver && !context.pauseReason;

    // returns both the JSX component and a state representing the specific component that was returned. each announcement has a state of its own
    const getHostComponent = (): { component: ReactNode; state: HostComponentState | string } => {
        const isClueBonusAnnouncement = announcement !== undefined && CLUE_BONUS_ANNOUNCEMENTS.includes(announcement);
        if (announcement !== undefined && !(isClueBonusAnnouncement && context.triviaRound)) {
            return { component: <Announcement announcement={announcement} />, state: getEnumName(SessionAnnouncement, announcement) };
        }

        if (context.isAtHome) {
            return { component: <HostHome />, state: HostComponentState.Home };
        }

        if (context.sessionState === SessionState.Lobby) {
            return context.sessionName
                ? { component: <HostLobby openCustomGameMenu={() => setMenuSection(HostMenuSection.CustomGame)} />, state: HostComponentState.Lobby }
                : { component: null, state: HostComponentState.None };
        }

        if (!context.triviaRound) {
            // it's on its way
            return { component: <LoadingLights label={"Loading…"} />, state: HostComponentState.None };
        }

        if (context.sessionState === SessionState.GameOver) {
            return { component: <HostGameOver />, state: HostComponentState.GameOver };
        }

        return {
            component: (
                <HostRound
                    triviaRound={context.triviaRound}
                    readingCategoryIndex={readingCategoryIndex}
                    card={getRoundCard()}
                    hideBoard={triviaClue?.bonus === TriviaClueBonus.AllWager}
                />
            ),
            state: HostComponentState.Round
        };
    };

    // whatever is covering the board right now
    const getRoundCard = () => {
        if (announcement !== undefined) {
            return <Announcement announcement={announcement} />;
        }

        if (!triviaCategory || !triviaClue) {
            return undefined;
        }

        switch (context.sessionState) {
            case SessionState.ReadingClueSelection:
            case SessionState.ReadingClue:
            case SessionState.ClueTossup:
                return <HostClue triviaCategory={triviaCategory} triviaClue={triviaClue} buzzersOpen={buzzersOpen} />;
            case SessionState.ClueResponse:
                return (
                    <HostClue
                        triviaCategory={triviaCategory}
                        triviaClue={triviaClue}
                        numSubmittedResponders={numSubmittedResponders}
                        numResponders={numResponders}
                    />
                );
            case SessionState.WagerResponse:
                return (
                    <HostWager
                        triviaCategory={triviaCategory}
                        triviaClue={triviaClue}
                        numSubmittedResponders={numSubmittedResponders}
                        numResponders={numResponders}
                    />
                );
            case SessionState.WaitingForClueDecision:
            case SessionState.ReadingClueDecision:
                return <HostClue triviaCategory={triviaCategory} triviaClue={triviaClue} showCorrectAnswer={showCorrectAnswer} />;
            default:
                return undefined;
        }
    };

    const { component, state: componentState } = getHostComponent();

    // the lobby and the final scores slide all the way off of the screen, and everything on the board only fades (see --time-travel and --time-show)
    const isSliding = componentState === HostComponentState.Lobby || componentState === HostComponentState.GameOver;
    const transitionTimeout = { appear: 550, enter: 550, exit: isSliding ? 500 : 200 };

    return (
        <Box overflow={"hidden"}>
            {isMuted && isSoundNeeded && (
                <button type={"button"} id={"sound-prompt"} className={`${isLobby ? "in-lobby" : ""} ${context.isSpectator ? "watching" : ""}`}>
                    <GoMute aria-hidden />
                    <span>Turn on sound</span>
                </button>
            )}

            <Timer />
            <ServerMessageAlert />
            <HostAppeal appeal={context.appeal} />
            <HostMenu section={menuSection} setSection={setMenuSection} />

            <Flex height={"100vh"} width={"100vw"} alignContent={"center"} justifyContent={"center"}>
                <Center zIndex={Layer.Bottom}>
                    <SwitchTransition>
                        <CSSTransition
                            key={componentState}
                            nodeRef={sessionStateRef}
                            timeout={transitionTimeout}
                            classNames={"session-state"}
                            appear
                            mountOnEnter
                            unmountOnExit
                        >
                            <Box ref={sessionStateRef}>{component}</Box>
                        </CSSTransition>
                    </SwitchTransition>
                </Center>
            </Flex>
        </Box>
    );
}
