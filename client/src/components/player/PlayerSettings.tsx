import { Box, Text } from "@chakra-ui/react";

import SignatureButton from "./SignatureButton";
import BackgroundSettings from "../common/BackgroundSettings";
import DisplaySize from "../common/DisplaySize";

interface PlayerSettingsProps {
    onEditSignature: () => void;
}

export default function PlayerSettings({ onEditSignature }: PlayerSettingsProps) {
    return (
        <Box className={"player-settings"}>
            <Box className={"settings-group"}>
                <DisplaySize />
            </Box>
            <Box className={"settings-group background-settings"}>
                <Text className={"setting-name"}>Background</Text>
                <BackgroundSettings />
            </Box>
            <SignatureButton onClick={onEditSignature} />
        </Box>
    );
}
