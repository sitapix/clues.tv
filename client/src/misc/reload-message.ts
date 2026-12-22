
import { type Serialized, ServerSocketMessage } from "jparty-shared";

const RELOAD_MESSAGE_KEY = "reloadMessage";

// reloading is how we get back to a clean slate, but it would be confusing if the user didn't know why it happened
export function reloadWithMessage(message: string, isError: boolean = false) {
    sessionStorage.setItem(RELOAD_MESSAGE_KEY, JSON.stringify({ message, isError }));
    location.reload();
}

const storedMessage = sessionStorage.getItem(RELOAD_MESSAGE_KEY);
sessionStorage.removeItem(RELOAD_MESSAGE_KEY);

const parsedMessage: Serialized<ServerSocketMessage> | undefined = storedMessage ? JSON.parse(storedMessage) : undefined;

export const reloadMessage = parsedMessage ? new ServerSocketMessage(parsedMessage.message, parsedMessage.isError) : undefined;
