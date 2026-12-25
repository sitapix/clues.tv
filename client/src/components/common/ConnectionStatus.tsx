import { Box, Spinner } from "@chakra-ui/react";
import { ReservedEvent } from "clues-shared";
import { useEffect, useState } from "react";

import { socket } from "../../misc/socket";
import { Layer } from "../../misc/ui-constants";

// clients disconnect for a split second all the time. that's not worth worrying anyone about
const SHOW_DISCONNECTED_DELAY_MS = 1500;

export default function ConnectionStatus() {
    const [isDisconnected, setIsDisconnected] = useState(false);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout> | undefined;

        const handleDisconnect = () => {
            clearTimeout(timeout);
            timeout = setTimeout(() => setIsDisconnected(true), SHOW_DISCONNECTED_DELAY_MS);
        };

        const handleConnect = () => {
            clearTimeout(timeout);
            setIsDisconnected(false);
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

    if (!isDisconnected) {
        return null;
    }

    return (
        <Box
            role={"status"}
            position={"fixed"}
            top={"1em"}
            left={"50%"}
            transform={"translateX(-50%)"}
            zIndex={Layer.ServerMessageAlert}
            className={"mobile-box"}
            padding={"var(--space-together) var(--space-edge)"}
            display={"flex"}
            alignItems={"center"}
            gap={"var(--space-together)"}
            whiteSpace={"nowrap"}
        >
            <Spinner size={"sm"} /> <b>Connection lost. Reconnecting...</b>
        </Box>
    );
}
