import { Box, Button, Flex, Slider, SliderFilledTrack, SliderThumb, SliderTrack, Text } from "@chakra-ui/react";
import { useState } from "react";

import SignatureButton from "./SignatureButton";
import BackgroundSettings from "../common/BackgroundSettings";
import { emitLeaveSession } from "../../misc/leave-session";
import { getUIScale, MAX_UI_SCALE, MIN_UI_SCALE, updateUIScale } from "../../misc/ui-scale";
import { useSession } from "../../session/session-context";

interface PlayerSettingsProps {
    onEditSignature: () => void;
}

export default function PlayerSettings({ onEditSignature }: PlayerSettingsProps) {
    const context = useSession();

    const [isConfirmingLeave, setIsConfirmingLeave] = useState(false);
    const [uiScale, setUIScale] = useState(getUIScale());

    return (
        <>
            <Box className={"setting"}>
                <Flex className={"setting-row"}>
                    <Text className={"setting-name"}>UI scale</Text>
                    <Text className={"muted-text"}>{uiScale}%</Text>
                </Flex>

                <Slider
                    aria-label={"UI scale"}
                    value={uiScale}
                    min={MIN_UI_SCALE}
                    max={MAX_UI_SCALE}
                    step={5}
                    onChange={setUIScale}
                    onChangeEnd={updateUIScale}
                >
                    <SliderTrack>
                        <SliderFilledTrack />
                    </SliderTrack>
                    <SliderThumb />
                </Slider>
            </Box>

            <Text className={"setting-name"} marginTop={"var(--space-apart)"}>
                Background
            </Text>
            <BackgroundSettings />

            <Box marginTop={"var(--space-apart)"}>
                <SignatureButton onClick={onEditSignature} />
            </Box>

            {/* as far away from everything else as possible */}
            {context.sessionName && (
                <Box marginTop={"auto"} paddingTop={"var(--space-apart)"}>
                    <Text className={"muted-text"} marginBottom={"var(--space-together)"}>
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
                        <Button onClick={() => setIsConfirmingLeave(true)} className={"danger-button"} width={"100%"}>
                            Leave game
                        </Button>
                    )}
                </Box>
            )}
        </>
    );
}
