import { ReservedEvent } from "clues-shared";
import { useEffect, useState } from "react";

import { isOffline } from "./env";
import { socket } from "./socket";

// clients disconnect for a split second all the time. that's not worth worrying anyone about
const SHOW_DISCONNECTED_DELAY_MS = 1500;

export function useConnectionLost() {
    const [isConnectionLost, setIsConnectionLost] = useState(false);

    useEffect(() => {
        // there was never going to be one
        if (isOffline) {
            return;
        }

        let timeout: ReturnType<typeof setTimeout> | undefined;

        const handleDisconnect = () => {
            clearTimeout(timeout);
            timeout = setTimeout(() => setIsConnectionLost(true), SHOW_DISCONNECTED_DELAY_MS);
        };

        const handleConnect = () => {
            clearTimeout(timeout);
            setIsConnectionLost(false);
        };

        socket.on(ReservedEvent.Connect, handleConnect);
        socket.on(ReservedEvent.Disconnect, handleDisconnect);

        if (!socket.connected) {
            handleDisconnect();
        }

        return () => {
            clearTimeout(timeout);
            socket.off(ReservedEvent.Connect, handleConnect);
            socket.off(ReservedEvent.Disconnect, handleDisconnect);
        };
    }, []);

    return isConnectionLost;
}
