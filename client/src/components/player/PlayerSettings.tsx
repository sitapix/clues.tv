import { Box, Button, Flex, Text } from "@chakra-ui/react";
import { useState } from "react";
import { PiSignOutBold } from "react-icons/pi";

import SignatureButton from "./SignatureButton";
import BackgroundSettings from "../common/BackgroundSettings";
import DisplaySize from "../common/DisplaySize";
import { emitLeaveSession } from "../../misc/leave-session";
import { useSession } from "../../session/session-context";

interface PlayerSettingsProps {
    onEditSignature: () => void;
}

export default function PlayerSettings({ onEditSignature }: PlayerSettingsProps) {
    const context = useSession();

    const [isConfirmingLeave, setIsConfirmingLeave] = useState(false);

    return (
        <>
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

            {/* as far away from everything else as possible */}
            {context.sessionName && (
                <Box marginTop={"auto"} paddingTop={"var(--space-apart)"}>
                    <Text className={"muted-text"} marginBottom={"var(--space-together)"} role={"status"}>
                        {isConfirmingLeave ? (
                            "Leave this game?"
                        ) : context.isSolo ? (
                            "You're playing solo"
                        ) : (
                            <>
                                You're in game <b>{context.sessionName.toUpperCase()}</b>
                            </>
                        )}
                    </Text>

                    {isConfirmingLeave ? (
                        <Flex gap={"var(--space-together)"}>
                            <Button onClick={() => setIsConfirmingLeave(false)} className={"secondary-button"} flex={1}>
                                Stay
                            </Button>
                            <Button onClick={() => emitLeaveSession(!context.isSolo)} className={"danger-button"} flex={1}>
                                Leave
                            </Button>
                        </Flex>
                    ) : (
                        <Button onClick={() => setIsConfirmingLeave(true)} className={"secondary-button leave-game"} width={"100%"}>
                            <PiSignOutBold aria-hidden />
                            Leave game
                        </Button>
                    )}
                </Box>
            )}
        </>
    );
}
