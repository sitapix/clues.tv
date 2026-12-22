import { Button, Flex, Text } from "@chakra-ui/react";
import { HostSocket, PauseReason, SessionState } from "jparty-shared";
import { useEffect, useState } from "react";

import { socket } from "../../misc/socket";
import { Layer } from "../../misc/ui-constants";
import { useSession } from "../../session/session-context";

import "../../style/components/PauseScreen.css";

// refreshing the big screen only takes a moment. there's no need to interrupt anyone for that
const SHOW_DISCONNECTED_DELAY_MS = 1000;

export default function PauseScreen() {
    const context = useSession();
    const [isVisible, setIsVisible] = useState(false);

    const { pauseReason, isPlayer, isSpectator } = context;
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

        const timeout = setTimeout(show, pauseReason === PauseReason.HostDisconnected ? SHOW_DISCONNECTED_DELAY_MS : 0);
        return () => clearTimeout(timeout);
    }, [pauseReason]);

    if (!isVisible || !pauseReason || !isInGame) {
        return null;
    }

    const isHostDisconnected = pauseReason === PauseReason.HostDisconnected;

    const getDetail = () => {
        if (isHostDisconnected) {
            return "The game will pick up right where it left off";
        }

        return isPlayer || isSpectator ? "The host can resume it from the TV" : "Take your time. The clock is stopped";
    };

    return (
        // a player's menu should always be within reach
        <Flex id={"pause-screen"} className={isPlayer ? "player-screen" : "monitor screen"} zIndex={isPlayer ? Layer.Bottom : Layer.Top} role={"status"}>
            <Text className={"title-text"} fontSize={isPlayer ? "1.75em" : "4.5em"} lineHeight={1.2}>
                {isHostDisconnected ? "TV disconnected. Hang tight" : "Game paused"}
            </Text>
            <Text fontSize={isPlayer ? "1em" : "1.5em"}>{getDetail()}</Text>

            {!isHostDisconnected && !isPlayer && !isSpectator && (
                <Button onClick={() => socket.emit(HostSocket.UpdatePaused, false)} className={"resume-button"} size={"lg"} autoFocus>
                    Resume
                </Button>
            )}
        </Flex>
    );
}
