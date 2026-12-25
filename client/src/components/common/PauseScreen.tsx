import { Box, Button, Flex, Text } from "@chakra-ui/react";
import { HostSocket, PauseReason, SessionState } from "clues-shared";
import { useEffect, useState } from "react";

import FitScreen from "./FitScreen";
import { socket } from "../../misc/socket";
import { Layer } from "../../misc/ui-constants";
import { useSession } from "../../session/session-context";
import PlayerScoreboard, { MAX_LIVE_SCOREBOARD_PLAYERS } from "../player/PlayerScoreboard";
import PlayerStatus from "../player/PlayerStatus";

import "../../style/components/PauseScreen.css";

// refreshing the big screen only takes a moment. there's no need to interrupt anyone for that
const SHOW_DISCONNECTED_DELAY_MS = 1000;

export default function PauseScreen() {
    const context = useSession();
    const [isVisible, setIsVisible] = useState(false);

    const { pauseReason, isPlayer, isSpectator, isSolo, isPhoneHost, hasBigScreen, sessionPlayers } = context;
    const canResume = isPhoneHost || (!isPlayer && !isSpectator);
    const isInGame = context.sessionState !== SessionState.Lobby && context.sessionState !== SessionState.GameOver;

    useEffect(() => {
        if (!pauseReason) {
            setIsVisible(false);
            return;
        }

        const show = () => {
            setIsVisible(true);

            // put away the keyboard
            (document.activeElement as HTMLElement | null)?.blur();
        };

        const timeout = setTimeout(show, pauseReason === PauseReason.Manual ? 0 : SHOW_DISCONNECTED_DELAY_MS);
        return () => clearTimeout(timeout);
    }, [pauseReason]);

    if (!isVisible || !pauseReason || !isInGame) {
        return null;
    }

    const isHostDisconnected = pauseReason === PauseReason.HostDisconnected;

    const isRestarting = pauseReason === PauseReason.Restarting;

    const getDetail = () => {
        if (isRestarting) {
            return "Your scores are safe. If you were in the middle of a clue, it starts over";
        }

        if (isHostDisconnected && !hasBigScreen && !isSolo) {
            return "Someone else takes over if they don't come back";
        }

        if (isHostDisconnected) {
            return "The game will pick up where it left off";
        }

        return canResume ? "Take your time. The clock is stopped" : `The host can resume it${hasBigScreen ? " from the TV" : ""}`;
    };

    const getTitle = () => {
        if (isRestarting) {
            return "Waiting for everyone to reconnect";
        }

        if (!isHostDisconnected) {
            return "Game paused";
        }

        return isSolo ? "Reconnecting. Hang tight" : `${hasBigScreen ? "TV" : "The host"} disconnected. Hang tight`;
    };

    const resumeButton = pauseReason === PauseReason.Manual && canResume && (
        <Button
            onClick={() => socket.emit(HostSocket.UpdatePaused, false)}
            className={isPlayer ? "primary-button" : "resume-button"}
            {...(!isPlayer && { size: "lg" })}
            autoFocus
        >
            Resume
        </Button>
    );

    // it's in the same places as the rest of the game. the clue isn't, because pausing would be an easy way to get more time to think about it
    if (isPlayer) {
        return (
            <Flex id={"pause-screen"} className={"player-screen"}>
                <FitScreen>
                    <Flex className={"buzzer-screen"}>
                        <Box className={"live-scoreboard"}>
                            {Object.keys(sessionPlayers).length > 1 && <PlayerScoreboard maxLivePlayers={MAX_LIVE_SCOREBOARD_PLAYERS} />}
                        </Box>

                        <Box className={"buzzer-space message-space"}>
                            <PlayerStatus status={{ title: getTitle(), detail: getDetail() }} variant={"panel"}>
                                {resumeButton}
                            </PlayerStatus>
                        </Box>
                    </Flex>
                </FitScreen>
            </Flex>
        );
    }

    return (
        <Flex id={"pause-screen"} className={"monitor screen"} zIndex={Layer.Top} role={"status"}>
            <Text className={"title-text"} fontSize={"4.5em"} lineHeight={1.2}>
                {getTitle()}
            </Text>
            <Text fontSize={"1.5em"}>{getDetail()}</Text>

            {resumeButton}
        </Flex>
    );
}
