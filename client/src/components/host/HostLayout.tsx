
import { Box, Center, Flex, Spinner, Text } from "@chakra-ui/react";
import { AudioType, ClueAppeal, HostServerSocket, LeaderboardPlayers, LeaderboardStatsSchema, LeaderboardType, NORMAL_GAME_SETTINGS, PauseReason, ServerSocket, SessionAnnouncement, SessionState, SessionTimeoutType, TriviaClueBonus, TriviaGameSettingsPreset, VoiceType } from "jparty-shared";
import { useContext, useEffect, useRef, useState } from "react";
import { GoMute } from "react-icons/go";
import { CSSTransition, SwitchTransition } from "react-transition-group";

import HostAppeal from "./HostAppeal";
import HostClue from "./HostClue";
import HostGameOver from "./HostGameOver";
import HostLobby from "./HostLobby";
import HostMenu, { HostMenuSection } from "./HostMenu";
import HostRound from "./HostRound";
import HostWager from "./HostWager";
import Announcement from "./HostAnnouncement";
import { LayoutContext } from "../common/Layout";
import ServerMessageAlert from "../common/ServerMessage";
import Timer from "../common/Timer";
import { getSpeechSynthesisVoices, playAudio, playLocalVoice, playOpenAIVoice, playSpeechSynthesisVoice, setAudioPaused, setMusicEndingAfterCurrentTrack, subscribeToMuteState, isAudioMuted, unlockVoiceAudio } from "../../misc/audio";
import { addMockSocketEventHandler, removeMockSocketEventHandler } from "../../misc/mock-socket";
import { estimateClientTimeMs, socket } from "../../misc/socket";
import { Layer } from "../../misc/ui-constants";

import "../../style/components/HostLayout.css";

// these are found on the board, so they grow out of a panel like any other clue
const CLUE_BONUS_ANNOUNCEMENTS = [SessionAnnouncement.ClueBonusWager, SessionAnnouncement.ClueBonusAllWager, SessionAnnouncement.ClueBonusAllPlay];

enum HostComponentState {
    None,
    Announcement,
    Lobby,
    Round,
    GameOver
}

export default function HostLayout() {
    const sessionStateRef = useRef(null);

    const context = useContext(LayoutContext);
    const [menuSection, setMenuSection] = useState<HostMenuSection | undefined>();
    const [isMuted, setIsMuted] = useState(isAudioMuted());
    const [allTimeLeaderboardPlayers, setAllTimeLeaderboardPlayers] = useState<LeaderboardPlayers | undefined>();
    const [monthlyLeaderboardPlayers, setMonthlyLeaderboardPlayers] = useState<LeaderboardPlayers | undefined>();
    const [weeklyLeaderboardPlayers, setWeeklyLeaderboardPlayers] = useState<LeaderboardPlayers | undefined>();
    const [allTimeLeaderboardStats, setAllTimeLeaderboardStats] = useState<LeaderboardStatsSchema | undefined>();
    const [monthlyLeaderboardStats, setMonthlyLeaderboardStats] = useState<LeaderboardStatsSchema | undefined>();
    const [weeklyLeaderboardStats, setWeeklyLeaderboardStats] = useState<LeaderboardStatsSchema | undefined>();
    const [announcement, setAnnouncement] = useState<SessionAnnouncement | undefined>();
    const queuedToHideAnnouncement = useRef(false);
    const [readingCategoryIndex, setReadingCategoryIndex] = useState(-1);
    const [numSubmittedResponders, setNumSubmittedResponders] = useState(0);
    const [numResponders, setNumResponders] = useState(0);
    const [showCorrectAnswer, setShowCorrectAnswer] = useState(false);
    const [gameSettingsPreset, setGameSettingsPreset] = useState(TriviaGameSettingsPreset.Normal);
    const [minClueYear, setMinClueYear] = useState(NORMAL_GAME_SETTINGS.minClueYear);
    const [maxClueYear, setMaxClueYear] = useState(NORMAL_GAME_SETTINGS.maxClueYear);
    const [gamePreviewCategoryNames, setGamePreviewCategoryNames] = useState<string[] | undefined>();
    const [responseWindowOpenTimeMs, setResponseWindowOpenTimeMs] = useState<number | undefined>();
    const [responseWindowOpen, setResponseWindowOpen] = useState(false);
    const [buzzWindowOpenTimeMs, setBuzzWindowOpenTimeMs] = useState<number | undefined>();
    const [buzzersOpen, setBuzzersOpen] = useState(false);
    const [appeal, setAppeal] = useState<ClueAppeal | undefined>();
    const isPausedRef = useRef(false);

    useEffect(() => {
        getSpeechSynthesisVoices();
        
        socket.on(HostServerSocket.UpdateLeaderboardPlayers, handleUpdateLeaderboardPlayers);
        socket.on(HostServerSocket.UpdateLeaderboardStats, handleUpdateLeaderboardStats);
        socket.on(HostServerSocket.PlayAudio, handlePlayAudio);
        socket.on(HostServerSocket.PlayVoice, handlePlayVoice);
        socket.on(HostServerSocket.ShowAnnouncement, handleShowAnnouncement);
        socket.on(HostServerSocket.HideAnnouncement, handleHideAnnouncement);
        socket.on(HostServerSocket.UpdateNumSubmittedResponders, handleUpdateNumSubmittedResponders);
        socket.on(HostServerSocket.UpdateReadingCategoryIndex, setReadingCategoryIndex);
        socket.on(HostServerSocket.RevealClueDecision, handleRevealClueDecision);
        socket.on(HostServerSocket.UpdateGameSettingsPreset, handleServerUpdateGameSettingsPreset);
        socket.on(HostServerSocket.UpdateClueYearRange, handleUpdateClueYearRange);
        socket.on(HostServerSocket.UpdateGamePreview, handleUpdateGamePreview);
        socket.on(ServerSocket.StartTimeout, handleStartTimeout);
        socket.on(ServerSocket.StopTimeout, handleStopTimeout);
        socket.on(ServerSocket.UpdatePaused, handleUpdatePaused);
        socket.on(HostServerSocket.UpdateAppeal, handleUpdateAppeal);
        // the state doesn't actually change until the players arrive, see Layout
        socket.on(ServerSocket.UpdateSessionPlayers, handleUpdateSessionState);

        addMockSocketEventHandler(HostServerSocket.UpdateLeaderboardPlayers, handleUpdateLeaderboardPlayers);
        addMockSocketEventHandler(HostServerSocket.UpdateLeaderboardStats, handleUpdateLeaderboardStats);
        addMockSocketEventHandler(HostServerSocket.PlayAudio, handlePlayAudio);
        addMockSocketEventHandler(HostServerSocket.PlayVoice, handlePlayVoice);
        addMockSocketEventHandler(HostServerSocket.ShowAnnouncement, handleShowAnnouncement);
        addMockSocketEventHandler(HostServerSocket.HideAnnouncement, handleHideAnnouncement);
        addMockSocketEventHandler(HostServerSocket.UpdateNumSubmittedResponders, handleUpdateNumSubmittedResponders);
        addMockSocketEventHandler(HostServerSocket.UpdateReadingCategoryIndex, setReadingCategoryIndex);
        addMockSocketEventHandler(HostServerSocket.RevealClueDecision, handleRevealClueDecision);
        addMockSocketEventHandler(HostServerSocket.UpdateGamePreview, handleUpdateGamePreview);
        addMockSocketEventHandler(ServerSocket.StartTimeout, handleStartTimeout);
        addMockSocketEventHandler(ServerSocket.UpdateSessionState, handleUpdateSessionState);

        return () => {
            socket.off(HostServerSocket.UpdateLeaderboardPlayers, handleUpdateLeaderboardPlayers);
            socket.off(HostServerSocket.UpdateLeaderboardStats, handleUpdateLeaderboardStats);
            socket.off(HostServerSocket.PlayAudio, handlePlayAudio);
            socket.off(HostServerSocket.PlayVoice, handlePlayVoice);
            socket.off(HostServerSocket.ShowAnnouncement, handleShowAnnouncement);
            socket.off(HostServerSocket.HideAnnouncement, handleHideAnnouncement);
            socket.off(HostServerSocket.UpdateNumSubmittedResponders, handleUpdateNumSubmittedResponders);
            socket.off(HostServerSocket.UpdateReadingCategoryIndex, setReadingCategoryIndex);
            socket.off(HostServerSocket.RevealClueDecision, handleRevealClueDecision);
            socket.off(HostServerSocket.UpdateGameSettingsPreset, handleServerUpdateGameSettingsPreset);
            socket.off(HostServerSocket.UpdateClueYearRange, handleUpdateClueYearRange);
            socket.off(HostServerSocket.UpdateGamePreview, handleUpdateGamePreview);
            socket.off(ServerSocket.StartTimeout, handleStartTimeout);
            socket.off(ServerSocket.StopTimeout, handleStopTimeout);
            socket.off(ServerSocket.UpdatePaused, handleUpdatePaused);
            socket.off(HostServerSocket.UpdateAppeal, handleUpdateAppeal);
            socket.off(ServerSocket.UpdateSessionPlayers, handleUpdateSessionState);

            removeMockSocketEventHandler(HostServerSocket.UpdateLeaderboardPlayers, handleUpdateLeaderboardPlayers);
            removeMockSocketEventHandler(HostServerSocket.UpdateLeaderboardStats, handleUpdateLeaderboardStats);
            removeMockSocketEventHandler(HostServerSocket.PlayAudio, handlePlayAudio);
            removeMockSocketEventHandler(HostServerSocket.PlayVoice, handlePlayVoice);
            removeMockSocketEventHandler(HostServerSocket.ShowAnnouncement, handleShowAnnouncement);
            removeMockSocketEventHandler(HostServerSocket.HideAnnouncement, handleHideAnnouncement);
            removeMockSocketEventHandler(HostServerSocket.UpdateNumSubmittedResponders, handleUpdateNumSubmittedResponders);
            removeMockSocketEventHandler(HostServerSocket.UpdateReadingCategoryIndex, setReadingCategoryIndex);
            removeMockSocketEventHandler(HostServerSocket.RevealClueDecision, handleRevealClueDecision);
            removeMockSocketEventHandler(HostServerSocket.UpdateGamePreview, handleUpdateGamePreview);
            removeMockSocketEventHandler(ServerSocket.StartTimeout, handleStartTimeout);
            removeMockSocketEventHandler(ServerSocket.UpdateSessionState, handleUpdateSessionState);
        }
    }, []);

    // keep the mute icon in sync with whether audio is actually playing, so it can never be stuck blinking while sound plays
    useEffect(() => {
        return subscribeToMuteState(setIsMuted);
    }, []);

    const handleStartTimeout = (timeoutType: SessionTimeoutType, openTimeMs: number) => {
        setResponseWindowOpenTimeMs((timeoutType === SessionTimeoutType.ResponseWindow) ? estimateClientTimeMs(openTimeMs) : undefined);

        if (timeoutType === SessionTimeoutType.BuzzWindow) {
            setBuzzWindowOpenTimeMs(estimateClientTimeMs(openTimeMs));
        }
    }

    const handleStopTimeout = () => {
        // the window isn't over, it's only on hold
        if (!isPausedRef.current) {
            setResponseWindowOpenTimeMs(undefined);
        }
    }

    const handleUpdatePaused = (pauseReason: PauseReason | null | undefined) => {
        isPausedRef.current = !!pauseReason;
        setAudioPaused(!!pauseReason);
    }

    const handleUpdateAppeal = (appeal: ClueAppeal | null | undefined) => {
        setAppeal(appeal ?? undefined);
    }

    // everyone's buzzer opens at the same time, and so does ours
    useEffect(() => {
        const remainingMs = (buzzWindowOpenTimeMs ?? 0) - Date.now();
        if ((context.sessionState !== SessionState.ClueTossup) || (buzzWindowOpenTimeMs === undefined)) {
            setBuzzersOpen(false);
            return;
        }

        setBuzzersOpen(remainingMs <= 0);

        const timeout = setTimeout(() => setBuzzersOpen(true), Math.max(remainingMs, 0));
        return () => clearTimeout(timeout);
    }, [context.sessionState, buzzWindowOpenTimeMs]);

    useEffect(() => {
        if (responseWindowOpenTimeMs === undefined) {
            setResponseWindowOpen(false);
            return;
        }

        const remainingMs = responseWindowOpenTimeMs - Date.now();
        if (remainingMs <= 0) {
            setResponseWindowOpen(true);
            return;
        }

        setResponseWindowOpen(false);

        const timeout = setTimeout(() => setResponseWindowOpen(true), remainingMs);
        return () => clearTimeout(timeout);
    }, [responseWindowOpenTimeMs]);

    const getMusicAudioType = () => {
        if (context.sessionState === SessionState.Lobby) {
            return AudioType.LobbyMusic;
        }

        if (responseWindowOpen && (context.sessionState === SessionState.ClueResponse) && (context.categoryIndex >= 0) && (context.clueIndex >= 0)) {
            const triviaClue = context.triviaRound?.categories[context.categoryIndex]?.clues[context.clueIndex];
            if (triviaClue?.bonus === TriviaClueBonus.AllWager) {
                return AudioType.ThinkingMusic;
            }
        }

        return AudioType.GameMusic;
    }

    useEffect(() => {
        setMusicEndingAfterCurrentTrack(context.sessionState === SessionState.GameOver);

        playAudio(getMusicAudioType());
    }, [context.sessionState, responseWindowOpen]);

    const handleUpdateSessionState = () => {
        if (queuedToHideAnnouncement.current) {
            queuedToHideAnnouncement.current = false;
            setAnnouncement(undefined);
        }
    }

    const handleUpdateLeaderboardPlayers = (leaderboardType: LeaderboardType, leaderboardPlayers: LeaderboardPlayers) => {
        switch (leaderboardType) {
            case LeaderboardType.AllTime:
                {
                    setAllTimeLeaderboardPlayers(leaderboardPlayers);
                }
                break;
            case LeaderboardType.Monthly:
                {
                    setMonthlyLeaderboardPlayers(leaderboardPlayers);
                }
                break;
            case LeaderboardType.Weekly:
                {
                    setWeeklyLeaderboardPlayers(leaderboardPlayers);
                }
                break;
        }
    }

    const handleUpdateLeaderboardStats = (leaderboardType: LeaderboardType, leaderboardStats: LeaderboardStatsSchema) => {
        switch (leaderboardType) {
            case LeaderboardType.AllTime:
                {
                    setAllTimeLeaderboardStats(leaderboardStats);
                }
                break;
            case LeaderboardType.Monthly:
                {
                    setMonthlyLeaderboardStats(leaderboardStats);
                }
                break;
            case LeaderboardType.Weekly:
                {
                    setWeeklyLeaderboardStats(leaderboardStats);
                }
                break;
        }
    }

    const handleServerUpdateGameSettingsPreset = (preset: TriviaGameSettingsPreset) => {
        setGameSettingsPreset(preset);
        setGamePreviewCategoryNames(undefined);
    }

    const handleUpdateClueYearRange = (minClueYear: number, maxClueYear: number) => {
        setMinClueYear(minClueYear);
        setMaxClueYear(maxClueYear);
    }

    const handleUpdateGamePreview = (categoryNames: string[] | null) => {
        setGamePreviewCategoryNames(categoryNames ?? undefined);
    }

    const handlePlayAudio = (audioType: AudioType) => {
        playAudio(audioType);
    }

    const handlePlayVoice = (voiceType: VoiceType, voiceLine: string, streamAudio?: boolean, voiceSpeed?: number) => {
        if (streamAudio) {
            playOpenAIVoice(voiceType, voiceLine, voiceSpeed);
        }
        else if (voiceType === VoiceType.LocalFeminine) {
            playLocalVoice(voiceLine, voiceSpeed);
        }
        else {
            playSpeechSynthesisVoice(voiceType, voiceLine, voiceSpeed);
        }
    }

    const handleShowAnnouncement = (announcement: SessionAnnouncement) => {
        setAnnouncement(announcement);
        queuedToHideAnnouncement.current = false;
    }

    const handleHideAnnouncement = (forceHide: boolean) => {
        if (forceHide) {
            queuedToHideAnnouncement.current = false;
            setAnnouncement(undefined);
        }
        else {
            queuedToHideAnnouncement.current = true;
        }
    }

    const handleUpdateNumSubmittedResponders = (numSubmittedResponders: number, numResponders: number) => {
        setNumSubmittedResponders(numSubmittedResponders);
        setNumResponders(numResponders);
    }

    const handleRevealClueDecision = (showCorrectAnswer: boolean) => {
        setShowCorrectAnswer(showCorrectAnswer);
    }

    const handleUserInteraction = () => {
        playAudio(getMusicAudioType());

        unlockVoiceAudio();
    }

    // returns both the JSX component and a state representing the specific component that was returned
    const getHostComponent = () => {
        const isClueBonusAnnouncement = (announcement !== undefined) && CLUE_BONUS_ANNOUNCEMENTS.includes(announcement);
        if ((announcement !== undefined) && !(isClueBonusAnnouncement && context.triviaRound)) {
            return [<Announcement announcement={announcement} />, SessionAnnouncement[announcement]];
        }

        if (context.sessionState === SessionState.Lobby) {
            return context.sessionName ?
                [<HostLobby
                    allTimeLeaderboardPlayers={allTimeLeaderboardPlayers}
                    monthlyLeaderboardPlayers={monthlyLeaderboardPlayers}
                    weeklyLeaderboardPlayers={weeklyLeaderboardPlayers}
                    allTimeLeaderboardStats={allTimeLeaderboardStats}
                    monthlyLeaderboardStats={monthlyLeaderboardStats}
                    weeklyLeaderboardStats={weeklyLeaderboardStats}
                    gameSettingsPreset={gameSettingsPreset} setGameSettingsPreset={setGameSettingsPreset}
                    minClueYear={minClueYear} setMinClueYear={setMinClueYear} maxClueYear={maxClueYear} setMaxClueYear={setMaxClueYear}
                    gamePreviewCategoryNames={gamePreviewCategoryNames} setGamePreviewCategoryNames={setGamePreviewCategoryNames}
                    openCustomGameMenu={() => setMenuSection(HostMenuSection.CustomGame)} />, HostComponentState.Lobby] :
                [<></>, HostComponentState.None];
        }

        if (!context.triviaRound) {
            // it's on its way
            return [<Spinner size={"xl"} color={"white"} />, HostComponentState.None];
        }

        if (context.sessionState === SessionState.GameOver) {
            return [<HostGameOver />, HostComponentState.GameOver];
        }

        const triviaClue = context.triviaRound.categories[context.categoryIndex]?.clues[context.clueIndex];

        return [
            <HostRound triviaRound={context.triviaRound} readingCategoryIndex={readingCategoryIndex} card={getRoundCard()}
                hideBoard={triviaClue?.bonus === TriviaClueBonus.AllWager} />,
            HostComponentState.Round
        ];
    }

    // whatever is covering the board right now
    const getRoundCard = () => {
        if (announcement !== undefined) {
            return <Announcement announcement={announcement} />;
        }

        const triviaCategory = context.triviaRound?.categories[context.categoryIndex];
        const triviaClue = triviaCategory?.clues[context.clueIndex];

        if (!triviaCategory || !triviaClue) {
            return undefined;
        }

        switch (context.sessionState) {
            case SessionState.ReadingClueSelection:
            case SessionState.ReadingClue:
            case SessionState.ClueTossup:
                return <HostClue triviaCategory={triviaCategory} triviaClue={triviaClue} buzzersOpen={buzzersOpen} />;
            case SessionState.ClueResponse:
                return <HostClue triviaCategory={triviaCategory} triviaClue={triviaClue} numSubmittedResponders={numSubmittedResponders} numResponders={numResponders} />;
            case SessionState.WagerResponse:
                return <HostWager triviaCategory={triviaCategory} triviaClue={triviaClue} numSubmittedResponders={numSubmittedResponders} numResponders={numResponders} />;
            case SessionState.WaitingForClueDecision:
            case SessionState.ReadingClueDecision:
                return <HostClue triviaCategory={triviaCategory} triviaClue={triviaClue} showCorrectAnswer={showCorrectAnswer} />;
            default:
                return undefined;
        }
    }

    const [HostComponent, componentState] = getHostComponent();

    // the lobby and the final scores take their time sliding around. everything on the board is a lot snappier
    const isSlowTransition = (componentState === HostComponentState.Lobby) || (componentState === HostComponentState.GameOver);
    const transitionTimeout = isSlowTransition ? { appear: 1050, enter: 1050, exit: 1000 } : { appear: 450, enter: 450, exit: 200 };

    return (
        <Box onClick={handleUserInteraction} overflow={"hidden"}>
            {isMuted && (
                <button id={"mute-icon-box"}>
                    <GoMute size={"3em"} />
                    <Text className={"title-text"} fontSize={"1.25em"}>Click anywhere to turn on sound</Text>
                </button>
            )}

            <Timer />
            <ServerMessageAlert />
            <HostAppeal appeal={appeal} />
            <HostMenu section={menuSection} setSection={setMenuSection} />

            <Flex height={"100vh"} width={"100vw"} alignContent={"center"} justifyContent={"center"}>
                <Center zIndex={Layer.Bottom}>
                    <SwitchTransition>
                        <CSSTransition key={componentState as HostComponentState} nodeRef={sessionStateRef} timeout={transitionTimeout} classNames={"session-state"}
                            appear mountOnEnter unmountOnExit>

                            <Box ref={sessionStateRef}>
                                {HostComponent}
                            </Box>
                        </CSSTransition>
                    </SwitchTransition>
                </Center>
            </Flex>
        </Box>
    );
}
