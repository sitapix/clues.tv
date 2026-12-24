import { Alert, AlertIcon, AlertDescription, CloseButton } from "@chakra-ui/react";
import { ServerSocket, type ServerSocketMessage } from "jparty-shared";
import { useEffect, useRef, useState } from "react";

import { socket } from "../../misc/socket";
import { reloadMessage } from "../../misc/reload-message";
import { Layer } from "../../misc/ui-constants";
import { useSession } from "../../session/session-context";

const SERVER_MESSAGE_LIFETIME_MS = 5000;

// a pop-up alert fixed to the bottom of the screen that displays a message sent directly from the server
export default function ServerMessage() {
    const { isPlayer, sessionName } = useSession();
    const [serverMessage, setServerMessage] = useState<ServerSocketMessage | undefined>(reloadMessage);
    const hideServerMessageTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);

    const hideServerMessage = () => {
        setServerMessage(undefined);
    };

    useEffect(() => {
        const hideLater = () => {
            clearTimeout(hideServerMessageTimeoutRef.current);
            hideServerMessageTimeoutRef.current = setTimeout(() => setServerMessage(undefined), SERVER_MESSAGE_LIFETIME_MS);
        };

        const handleServerMessage = (serverMessage: ServerSocketMessage) => {
            setServerMessage(serverMessage);
            hideLater();
        };

        socket.on(ServerSocket.Message, handleServerMessage);

        // a phone might've been in someone's pocket when this happened, so it stays until they've seen it. nobody has to walk up to a big screen
        if (reloadMessage && !isPlayer) {
            hideLater();
        }

        return () => {
            clearTimeout(hideServerMessageTimeoutRef.current);
            socket.off(ServerSocket.Message, handleServerMessage);
        };
    }, [isPlayer]);

    // this is about a game that isn't here anymore. once they're in another one, it's old news
    const isAboutLastGame = !!serverMessage && serverMessage === reloadMessage;

    if (!serverMessage || (isAboutLastGame && isPlayer && sessionName)) {
        return null;
    }

    const status = serverMessage.isError ? "error" : isAboutLastGame ? "info" : "success";

    return (
        <Alert status={status} position={"fixed"} bottom={0} justifyContent={"center"} zIndex={Layer.ServerMessageAlert}>
            <AlertIcon />
            <AlertDescription>{serverMessage.message}</AlertDescription>
            <CloseButton aria-label={"Dismiss"} onClick={hideServerMessage} position={"relative"} alignSelf={"flex-start"} right={-1} />
        </Alert>
    );
}
