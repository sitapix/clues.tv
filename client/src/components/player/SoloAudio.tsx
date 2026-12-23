import { SessionTimeoutType } from "jparty-shared";
import { useEffect, useEffectEvent } from "react";

import { useHostAudio } from "../../audio/host-audio";
import { stopMusic } from "../../audio/music";
import { unlockSoundEffects } from "../../audio/sound-effects";
import { useActionWindow } from "../../session/action-window";
import { useClueView, useSession } from "../../session/session-context";

// without a big screen, the host's voice has to come from here instead
export default function SoloAudio() {
    const { sessionState } = useSession();
    const { triviaClue } = useClueView();
    const actionWindow = useActionWindow();
    const isResponseWindowOpen = actionWindow?.type === SessionTimeoutType.ResponseWindow && actionWindow.isOpen;
    const { isMuted, unlockAudio } = useHostAudio(sessionState, triviaClue?.bonus, isResponseWindowOpen);

    const handleClick = useEffectEvent(() => {
        unlockSoundEffects();

        if (isMuted) {
            unlockAudio();
        }
    });

    // playing means tapping the screen, so there's no need to ask for it
    useEffect(() => {
        const listener = () => handleClick();
        window.addEventListener("click", listener);
        return () => window.removeEventListener("click", listener);
    }, []);

    // anyone who changes their mind goes back to being a regular player, and those don't make any noise
    useEffect(() => stopMusic, []);

    return null;
}
