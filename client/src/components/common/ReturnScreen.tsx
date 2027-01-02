import CoverScreen from "./CoverScreen";
import { emitLeaveSession } from "../../misc/leave-session";
import { useSession } from "../../session/session-context";
import { returnToLastGame } from "../../session/session-store";

// a game that nobody finished is kept for hours, in case they only took a break. but whoever opens the site the next day might not even remember it
export default function ReturnScreen() {
    const { isPlayer, isSolo, sessionName } = useSession();

    return (
        <CoverScreen
            isPlayer={isPlayer}
            title={"Go back to your last game?"}
            detail={isSolo ? "You never finished it" : `Nobody finished game ${sessionName.toUpperCase()}`}
            actions={[
                { label: "Leave game", onClick: () => emitLeaveSession(isPlayer && !isSolo), isSecondary: true },
                { label: "Go back", onClick: returnToLastGame }
            ]}
        />
    );
}
