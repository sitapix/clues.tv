import { VolumeType } from "clues-shared";

import { LocalStorageKey } from "../../misc/ui-constants";
import { useSession } from "../../session/session-context";
import { VoiceSpeedSlider, VolumeSlider } from "../host/HostSoundSettings";

export default function SoloSoundSettings() {
    const { sessionName } = useSession();

    return (
        <div className={"player-sound"}>
            <VolumeSlider label={"Everything"} volumeType={VolumeType.Master} />
            <VolumeSlider label={"Music"} volumeType={VolumeType.Music} />
            <VolumeSlider label={"Host"} volumeType={VolumeType.Voice} />
            {/* this belongs to a game, so there has to be one. every solo game is a new session, so it's also remembered for the next one */}
            {sessionName && <VoiceSpeedSlider onSelect={voiceSpeed => localStorage.setItem(LocalStorageKey.SoloVoiceSpeed, `${voiceSpeed}`)} />}
            <VolumeSlider label={"Sound effects"} volumeType={VolumeType.SoundEffects} />
        </div>
    );
}
