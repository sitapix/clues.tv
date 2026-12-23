import { VolumeType } from "jparty-shared";

import { LocalStorageKey } from "../../misc/ui-constants";
import { VoiceSpeedSlider, VolumeSlider } from "../host/HostSoundSettings";

export default function SoloSoundSettings() {
    return (
        <>
            <VolumeSlider label={"Everything"} volumeType={VolumeType.Master} />
            <VolumeSlider label={"Music"} volumeType={VolumeType.Music} />
            <VolumeSlider label={"Host"} volumeType={VolumeType.Voice} />
            {/* every solo game is a new session, so this has to be remembered for the next one */}
            <VoiceSpeedSlider onSelect={voiceSpeed => localStorage.setItem(LocalStorageKey.SoloVoiceSpeed, `${voiceSpeed}`)} />
            <VolumeSlider label={"Sound effects"} volumeType={VolumeType.SoundEffects} />
        </>
    );
}
