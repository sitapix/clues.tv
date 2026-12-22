import { Box, Text } from "@chakra-ui/react";
import { useState } from "react";

import { SettingSlider } from "./HostControls";
import BackgroundSettings from "../common/BackgroundSettings";
import { getUIScale, MAX_UI_SCALE, MIN_UI_SCALE, updateUIScale } from "../../misc/ui-scale";

export default function HostDisplaySettings() {
    const [uiScale, setUIScale] = useState(getUIScale());

    return (
        <Box className={"setting-columns"}>
            <Box className={"setting-group"}>
                <Text className={"setting-group-name"}>Size</Text>

                {/* everything moves around when this changes, including the slider. wait until they let go */}
                <SettingSlider label={"Text and menus"} value={uiScale} displayValue={`${uiScale}%`} min={MIN_UI_SCALE} max={MAX_UI_SCALE} step={5}
                    onChange={setUIScale} onChangeEnd={updateUIScale} />
            </Box>

            <Box className={"setting-group"}>
                <Text className={"setting-group-name"}>Background</Text>
                <BackgroundSettings />
            </Box>
        </Box>
    );
}
