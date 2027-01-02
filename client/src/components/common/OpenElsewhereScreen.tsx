import { useEffect } from "react";

import CoverScreen from "./CoverScreen";
import { stopMusic } from "../../audio/music";
import { stopVoice } from "../../audio/voice";
import { useSession } from "../../session/session-context";
import { resumeHere } from "../../session/session-store";

// every tab of the same browser is the same player, or the same big screen. so there can only be one at a time, and the newest one always wins.
// without this, it would look like the last one is frozen
export default function OpenElsewhereScreen() {
    const { isPlayer } = useSession();

    // the other one makes the same noise
    useEffect(() => {
        stopMusic();
        stopVoice();
    }, []);

    return (
        <CoverScreen
            isPlayer={isPlayer}
            title={"This game is open in another tab"}
            detail={"It only works in one of them at a time"}
            actions={[{ label: "Use this one", onClick: resumeHere }]}
        />
    );
}
