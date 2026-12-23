import { Box, Button, Flex, Slider, SliderFilledTrack, SliderThumb, SliderTrack, Text } from "@chakra-ui/react";
import { useState } from "react";

import BackgroundSettings from "../common/BackgroundSettings";
import { emitLeaveSession } from "../../misc/leave-session";
import { getUIScale, MAX_UI_SCALE, MIN_UI_SCALE, updateUIScale } from "../../misc/ui-scale";
import { useSession } from "../../session/session-context";

export default function PlayerSettings() {
    const context = useSession();

    const [isConfirmingLeave, setIsConfirmingLeave] = useState(false);
    const [uiScale, setUIScale] = useState(getUIScale());

    return (
        <>
            <Flex className={"setting-row"}>
                <Text className={"setting-name"}>UI scale</Text>
                <Text className={"muted-text"}>{uiScale}%</Text>
            </Flex>

            <Box padding={"0.25em 0.75em 0.75em"}>
                <Slider
                    aria-label={"UI scale"}
                    value={uiScale}
                    min={MIN_UI_SCALE}
                    max={MAX_UI_SCALE}
                    step={5}
                    onChange={setUIScale}
                    onChangeEnd={updateUIScale}
                >
                    <SliderTrack height={"0.4em"} borderRadius={"1em"} backgroundColor={"var(--phone-surface)"}>
                        <SliderFilledTrack backgroundColor={"var(--jeopardy-yellow)"} />
                    </SliderTrack>
                    <SliderThumb boxSize={"1.75em"} />
                </Slider>
            </Box>

            <Text className={"setting-name"} marginTop={"1em"}>
                Background
            </Text>
            <BackgroundSettings />

            {/* as far away from everything else as possible */}
            {context.sessionName && (
                <Box marginTop={"auto"} paddingTop={"1.5em"}>
                    <Text className={"muted-text"} marginBottom={"0.6em"}>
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
                        <Flex gap={"0.6em"}>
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
