import { Box, Button, Text } from "@chakra-ui/react";
import { useState } from "react";

import { SettingSlider } from "./HostControls";
import BackgroundSettings from "../common/BackgroundSettings";
import { useFullscreen } from "../../misc/fullscreen";
import { getUIScale, MAX_UI_SCALE, MIN_UI_SCALE, updateUIScale } from "../../misc/ui-scale";

export default function HostDisplaySettings() {
    const [uiScale, setUIScale] = useState(getUIScale());
    const { canUseFullscreen, isFullscreen, toggleFullscreen } = useFullscreen();

    return (
        <Box className={"setting-columns"}>
            <Box className={"setting-group"}>
                <Text className={"setting-group-name"}>Size</Text>

                {/* everything moves around when this changes, including the slider. wait until they let go */}
                <SettingSlider
                    label={"Text and menus"}
                    value={uiScale}
                    displayValue={`${uiScale}%`}
                    min={MIN_UI_SCALE}
                    max={MAX_UI_SCALE}
                    step={5}
                    onChange={setUIScale}
                    onChangeEnd={updateUIScale}
                />

                {canUseFullscreen && (
                    <Button onClick={toggleFullscreen} className={"secondary-button"} flexShrink={0}>
                        {isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                    </Button>
                )}
            </Box>

            <Box className={"setting-group"}>
                <Text className={"setting-group-name"}>Background</Text>
                <BackgroundSettings />
            </Box>
        </Box>
    );
}
