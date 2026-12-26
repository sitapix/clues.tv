import { HostSocket, PauseReason, SessionState } from "clues-shared";
import { useEffect, useState } from "react";

import CoverScreen from "./CoverScreen";
import { socket } from "../../misc/socket";
import { useSession } from "../../session/session-context";
import PlayerScoreboard, { MAX_LIVE_SCOREBOARD_PLAYERS } from "../player/PlayerScoreboard";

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

    return (
        <CoverScreen
            isPlayer={isPlayer}
            title={getTitle()}
            detail={getDetail()}
            action={
                pauseReason === PauseReason.Manual && canResume ? { label: "Resume", onClick: () => socket.emit(HostSocket.UpdatePaused, false) } : undefined
            }
        >
            {/* the clue isn't here, because pausing would be an easy way to get more time to think about it */}
            {Object.keys(sessionPlayers).length > 1 && <PlayerScoreboard maxLivePlayers={MAX_LIVE_SCOREBOARD_PLAYERS} />}
        </CoverScreen>
    );
}
