import { VolumeType } from "jparty-shared";

import { VolumeSlider } from "../host/HostSoundSettings";

export default function SoloSoundSettings() {
    return (
        <>
            <VolumeSlider label={"Everything"} volumeType={VolumeType.Master} />
            <VolumeSlider label={"Music"} volumeType={VolumeType.Music} />
            <VolumeSlider label={"Host"} volumeType={VolumeType.Voice} />
            <VolumeSlider label={"Sound effects"} volumeType={VolumeType.SoundEffects} />
        </>
    );
}
