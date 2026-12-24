import { useEffect } from "react";

import { useHostAudio } from "../../audio/host-audio";
import { stopMusic } from "../../audio/music";
import { useClueView, useSession } from "../../session/session-context";

// without a big screen, the host's voice has to come from a phone instead. it's only ever one of them, otherwise they'd all echo each other
export default function SoloAudio() {
    const { sessionState } = useSession();
    const { triviaClue } = useClueView();

    // playing means tapping the screen, so there's no need to ask anyone to turn on the sound
    useHostAudio(sessionState, triviaClue?.bonus);

    // anyone who changes their mind goes back to being a regular player, and those don't make any noise
    useEffect(() => stopMusic, []);

    return null;
}
