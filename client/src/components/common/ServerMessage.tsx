import { Alert, AlertIcon, AlertDescription, CloseButton } from "@chakra-ui/react";
import { ServerSocket, type ServerSocketMessage } from "jparty-shared";
import { useEffect, useRef, useState } from "react";

import { socket } from "../../misc/socket";
import { reloadMessage } from "../../misc/reload-message";
import { Layer } from "../../misc/ui-constants";

const SERVER_MESSAGE_LIFETIME_MS = 5000;

// a pop-up alert fixed to the bottom of the screen that displays a message sent directly from the server
export default function ServerMessage() {
    const [serverMessage, setServerMessage] = useState<ServerSocketMessage | undefined>(reloadMessage);
    const hideServerMessageTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);

    const hideServerMessage = () => {
        setServerMessage(undefined);
    };

    useEffect(() => {
        const handleServerMessage = (serverMessage: ServerSocketMessage) => {
            setServerMessage(serverMessage);
            clearTimeout(hideServerMessageTimeoutRef.current);
            hideServerMessageTimeoutRef.current = setTimeout(() => setServerMessage(undefined), SERVER_MESSAGE_LIFETIME_MS);
        };

        socket.on(ServerSocket.Message, handleServerMessage);

        if (reloadMessage) {
            handleServerMessage(reloadMessage);
        }

        return () => {
            clearTimeout(hideServerMessageTimeoutRef.current);
            socket.off(ServerSocket.Message, handleServerMessage);
        };
    }, []);

    if (!serverMessage) {
        return null;
    }

    return (
        <Alert status={serverMessage.isError ? "error" : "success"} position={"fixed"} bottom={0} justifyContent={"center"} zIndex={Layer.ServerMessageAlert}>
            <AlertIcon />
            <AlertDescription>{serverMessage.message}</AlertDescription>
            <CloseButton aria-label={"Dismiss"} onClick={hideServerMessage} position={"relative"} alignSelf={"flex-start"} right={-1} />
        </Alert>
    );
}
