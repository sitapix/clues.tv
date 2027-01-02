import { SessionTimeoutType } from "clues-shared";
import { useEffect, useEffectEvent, useState } from "react";

import { isActionWindowOpen, useActionWindow, useIsActionWindowOpen } from "./action-window";
import { getResponseDraft, ResponseSender } from "./response-draft";
import { useSession } from "./session-context";
import { checkConnection, socket } from "../misc/socket";

// it's usually gone before this. any longer, and they'll wonder whether it worked
const SHOW_SENDING_DELAY_MS = 400;

// a connection can be dead without anyone telling us
const RESEND_INTERVAL_MS = 2000;

// whatever someone is typing or wagering, and everything it takes to get it to the server. after a refresh, the server's copy is all we have
export function useResponse(windowID: string, savedResponse: string) {
    const context = useSession();
    // a reconnect can restore the newer draft in this tab
    const [response, setResponse] = useState(() => getResponseDraft(windowID)?.response ?? savedResponse);
    const [isLockedIn, setIsLockedIn] = useState(() => !!getResponseDraft(windowID)?.isLockedIn);
    const [isSlow, setIsSlow] = useState(false);
    const [sender] = useState(
        () =>
            new ResponseSender(windowID, (event, text, id) => {
                // don't let the socket queue old edits. we'll send the latest one when we're back
                if (socket.connected) {
                    socket.emit(event, text, id);
                }
            })
    );
    const actionWindow = useActionWindow();
    const isWindowOpen = useIsActionWindowOpen(SessionTimeoutType.ResponseWindow);
    const isPaused = !!context.pauseReason;

    const isCurrent = context.responseWindowID === windowID;
    const isSubmitted = isCurrent && !!context.sessionPlayers[context.ownPlayerID]?.submitted;

    // they locked it in before they refreshed. this doesn't change back once the server moves on
    if (isSubmitted && !isLockedIn) {
        setIsLockedIn(true);
    }

    const resend = useEffectEvent(() => {
        if (isWindowOpen && !isPaused && isCurrent && !isSubmitted) {
            sender.flush();
        }
    });

    // we're someone else to the server every time that we reconnect
    // biome-ignore lint/correctness/useExhaustiveDependencies: see above
    useEffect(() => {
        resend();
        return () => sender.cancel();
    }, [isWindowOpen, isPaused, context.ownPlayerID, sender]);

    const isWaiting = isLockedIn && !isSubmitted && isCurrent && !isPaused && isWindowOpen;

    // nobody should have to wonder whether their answer counts
    useEffect(() => {
        if (!isWaiting) {
            return;
        }

        let waiting = true;
        const timeout = setTimeout(() => setIsSlow(true), socket.connected ? SHOW_SENDING_DELAY_MS : 0);
        const interval = setInterval(() => checkConnection().then(isConnected => waiting && isConnected && resend()), RESEND_INTERVAL_MS);

        return () => {
            waiting = false;
            clearTimeout(timeout);
            clearInterval(interval);
        };
    }, [isWaiting]);

    const edit = (newResponse: string) => {
        // they can already type before the clock starts. the server only listens to it after that, and then it gets all of this (see resend)
        if (isLockedIn || isPaused) {
            return;
        }

        setResponse(newResponse);
        sender.edit(newResponse, actionWindow?.closeTimeMs ?? 0);
    };

    // returns whether it worked, because this can't be undone
    const lockIn = (finalResponse: string) => {
        if (isLockedIn || isPaused || !isActionWindowOpen(SessionTimeoutType.ResponseWindow)) {
            return false;
        }

        setResponse(finalResponse);
        setIsLockedIn(true);
        sender.lockIn(finalResponse);
        return true;
    };

    return {
        response,
        edit,
        lockIn,
        isLockedIn: isLockedIn || isSubmitted,
        isSending: isSlow && isLockedIn && !isSubmitted && isCurrent,
        isWindowOpen,
        isPaused
    };
}
