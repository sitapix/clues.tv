import { Box, Text } from "@chakra-ui/react";
import { SessionTimeoutType } from "jparty-shared";
import { useEffect, useRef, useState } from "react";
import { isMobile } from "react-device-detect";
import { CSSTransition } from "react-transition-group";

import { Layer } from "../../misc/ui-constants";
import { type ActionWindow, useActionWindow } from "../../session/action-window";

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

    const actionWindow = useActionWindow();
    const [timeMs, setTimeMs] = useState(Date.now());

    useEffect(() => {
        const interval = setInterval(() => setTimeMs(Date.now()), 250);
        return () => clearInterval(interval);
    }, []);

    // hold on to the last one, so that the timer doesn't flash "0" on its way out
    const lastWindowRef = useRef<ActionWindow | undefined>(undefined);
    if (actionWindow) {
        lastWindowRef.current = actionWindow;
    }

    const { type, openTimeMs, closeTimeMs } = lastWindowRef.current || { type: undefined, openTimeMs: 0, closeTimeMs: 0 };

    const timeRemainingSec = Math.max(Math.round((closeTimeMs - Math.max(timeMs, openTimeMs)) / 1000), 0);
    const isLowOnTime = timeRemainingSec <= (type === SessionTimeoutType.BuzzWindow ? LOW_BUZZ_TIME_REMAINING_SEC : LOW_TIME_REMAINING_SEC);

    // don't show the timer until the window is actually open.
    // no need to wait for a "stop timeout" message from the server if we know the timer expired
    const isExpired = timeMs >= closeTimeMs;

    return (
        <CSSTransition
            nodeRef={timerRef}
            in={!!actionWindow?.isOpen && !actionWindow.isOnHold && !isExpired}
            timeout={500}
            classNames={"timer"}
            appear
            mountOnEnter
            unmountOnExit
        >
            <Box ref={timerRef}>
                <Box
                    id={small ? "mobile-timer-wrapper" : "desktop-timer-wrapper"}
                    className={`timer-wrapper ${small ? "" : "box screen"} ${isLowOnTime ? "low" : ""}`}
                    zIndex={Layer.Top}
                    role={"timer"}
                    aria-label={"Time remaining"}
                >
                    <Box id={"timer"}>
                        <Text
                            key={isLowOnTime ? timeRemainingSec : undefined}
                            className={"score-text"}
                            fontSize={small ? "2em" : "4em"}
                            {...(isLowOnTime && !small && { color: "var(--jeopardy-yellow)" })}
                        >
                            {timeRemainingSec}
                        </Text>
                    </Box>
                </Box>
            </Box>
        </CSSTransition>
    );
}
