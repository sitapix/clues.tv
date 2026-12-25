import { Button } from "@chakra-ui/react";
import { HostSocket, SessionState } from "clues-shared";
import { PiFastForwardFill } from "react-icons/pi";

import { stopVoice } from "../../audio/voice";
import { socket } from "../../misc/socket";
import { useSession } from "../../session/session-context";

// nobody else is waiting in a solo game, so there's no reason to sit through something that they've already read
export default function SkipButton() {
    const { sessionState, announcement } = useSession();
    const canSkip = announcement !== undefined || sessionState === SessionState.ReadingCategoryNames || sessionState === SessionState.ReadingClueDecision;

    const skip = () => {
        // there isn't always another line to interrupt this one
        stopVoice();
        socket.emit(HostSocket.SkipAhead, sessionState, announcement ?? null);
    };

    // it always takes up space, so that nothing moves when it shows up
    return (
        <Button onClick={skip} className={`secondary-button skip-button ${canSkip ? "" : "unavailable"}`} aria-label={"Skip"} padding={0}>
            <PiFastForwardFill />
        </Button>
    );
}
