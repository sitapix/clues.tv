
import { Box, Text } from "@chakra-ui/react";
import { ServerSocket, SessionTimeoutType } from "jparty-shared";
import { useEffect, useRef, useState } from "react";
import { isMobile } from "react-device-detect";
import { CSSTransition } from "react-transition-group";

import { addMockSocketEventHandler, removeMockSocketEventHandler } from "../../misc/mock-socket";
import { estimateClientTimeMs, socket } from "../../misc/socket";
import { Layer } from "../../misc/ui-constants";

import "../../style/components/Timer.css";

const LOW_TIME_REMAINING_SEC = 5;

// that would be the entire buzz window
const LOW_BUZZ_TIME_REMAINING_SEC = 2;

interface TimerProps {
    // the small timer fits next to the buttons at the top of a player's screen
    small?: boolean;
}

export default function Timer({ small = isMobile }: TimerProps) {
    const timerRef = useRef(null);

    const [currentTimeoutType, setCurrentTimeoutType] = useState<SessionTimeoutType | undefined>();
    const lastTimeoutTypeRef = useRef<SessionTimeoutType | undefined>(undefined);
    const [currentTimeoutOpenTimeMs, setCurrentTimeoutOpenTimeMs] = useState(0);
    const [currentTimeoutEndTimeMs, setCurrentTimeoutEndTimeMs] = useState(0);
    const [windowOpen, setWindowOpen] = useState(false);
    const [timeMs, setTimeMs] = useState(Date.now());

    useEffect(() => {
        const interval = setInterval(() => setTimeMs(Date.now()), 250);

        socket.on(ServerSocket.StartTimeout, handleStartTimeout);
        socket.on(ServerSocket.StopTimeout, handleStopTimeout);

        addMockSocketEventHandler(ServerSocket.StartTimeout, handleStartTimeout);

        return () => {
            clearInterval(interval);
            socket.off(ServerSocket.StartTimeout, handleStartTimeout);
            socket.off(ServerSocket.StopTimeout, handleStopTimeout);

            removeMockSocketEventHandler(ServerSocket.StartTimeout, handleStartTimeout);
        };
    }, []);

    const handleStartTimeout = (timeoutType: SessionTimeoutType, openTimeMs: number, closeTimeMs: number) => {
        setCurrentTimeoutType(timeoutType);
        lastTimeoutTypeRef.current = timeoutType;
        setCurrentTimeoutOpenTimeMs(estimateClientTimeMs(openTimeMs));
        setCurrentTimeoutEndTimeMs(estimateClientTimeMs(closeTimeMs));
    }

    const handleStopTimeout = () => {
        setCurrentTimeoutType(undefined);
        // hold on to the end time, so that the timer doesn't flash "0" on its way out
    }

    // don't show the timer until the window is actually open
    useEffect(() => {
        if (currentTimeoutType === undefined) {
            setWindowOpen(false);
            return;
        }

        const remainingMs = currentTimeoutOpenTimeMs - Date.now();
        if (remainingMs <= 0) {
            setWindowOpen(true);
            return;
        }

        setWindowOpen(false);

        const timeout = setTimeout(() => setWindowOpen(true), remainingMs);
        return () => clearTimeout(timeout);
    }, [currentTimeoutType, currentTimeoutOpenTimeMs]);

    const timeRemainingSec = Math.max(Math.round((currentTimeoutEndTimeMs - Math.max(timeMs, currentTimeoutOpenTimeMs)) / 1000), 0);
    const isLowOnTime = timeRemainingSec <= ((lastTimeoutTypeRef.current === SessionTimeoutType.BuzzWindow) ? LOW_BUZZ_TIME_REMAINING_SEC : LOW_TIME_REMAINING_SEC);

    // no need to wait for a "stop timeout" message from the server if we know the timer expired
    const isExpired = timeMs >= currentTimeoutEndTimeMs;

    return (
        <CSSTransition nodeRef={timerRef} in={windowOpen && !isExpired} timeout={500} classNames={"timer"}
            appear mountOnEnter unmountOnExit>

            <Box ref={timerRef}>
                <Box id={small ? "mobile-timer-wrapper" : "desktop-timer-wrapper"} className={`timer-wrapper ${small ? "mobile-box" : "box"} screen`} zIndex={Layer.Top} role={"timer"} aria-label={"Time remaining"}>
                    <Box id={"timer"}>
                        <Text className={small ? "score-text" : "title-text"} fontSize={small ? "2em" : "4em"} color={isLowOnTime ? "var(--jeopardy-yellow)" : undefined}>{timeRemainingSec}</Text>
                    </Box>
                </Box>
            </Box>
        </CSSTransition>
    )
}