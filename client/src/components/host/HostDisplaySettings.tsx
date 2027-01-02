import { Box, Button, Text } from "@chakra-ui/react";

import BackgroundSettings from "../common/BackgroundSettings";
import DisplaySize from "../common/DisplaySize";
import { useFullscreen } from "../../misc/fullscreen";

export default function HostDisplaySettings() {
    const { canUseFullscreen, isFullscreen, toggleFullscreen } = useFullscreen();

    return (
        <Box className={"setting-columns"}>
            <Box className={"setting-group"}>
                <Text className={"setting-group-name"}>Size</Text>

                <DisplaySize />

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
