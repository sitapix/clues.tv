import { HostSocket, PlayerSocket } from "jparty-shared";

import { leaveQASession } from "./qa-dashboard";
import { socket } from "./socket";
import { LocalStorageKey } from "./ui-constants";

export function emitLeaveSession(isPlayer: boolean) {
    const reload = () => {
        localStorage.removeItem(LocalStorageKey.SessionName);
        leaveQASession();
        location.reload();
    };

    if (!localStorage[LocalStorageKey.SessionName]) {
        reload();
        return;
    }

    // reloading right away could cut this message off before it's sent, so wait for the server to confirm that it heard us
    socket.timeout(1000).emit(isPlayer ? PlayerSocket.LeaveSession : HostSocket.LeaveSession, reload);
}
