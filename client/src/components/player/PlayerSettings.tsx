import { Box, Button, Checkbox, Flex, Slider, SliderFilledTrack, SliderThumb, SliderTrack, Text } from "@chakra-ui/react";
import { useContext, useState } from "react";

import { LayoutContext } from "../common/Layout";
import { emitLeaveSession } from "../common/MenuPanel_Settings";
import {
    BACKGROUND_THEME_DISPLAY_NAMES, BACKGROUND_THEME_SWATCHES, BackgroundTheme, getBackgroundParticlesEnabled, getBackgroundTheme,
    updateBackgroundParticlesEnabled, updateBackgroundTheme
} from "../../misc/background-theme";
import { getUIScale, MAX_UI_SCALE, MIN_UI_SCALE, updateUIScale } from "../../misc/ui-scale";

export default function PlayerSettings() {
    const context = useContext(LayoutContext);

    const [isConfirmingLeave, setIsConfirmingLeave] = useState(false);
    const [uiScale, setUIScale] = useState(getUIScale());
    const [backgroundTheme, setBackgroundTheme] = useState(getBackgroundTheme());
    const [particlesEnabled, setParticlesEnabled] = useState(getBackgroundParticlesEnabled());

    const selectBackgroundTheme = (theme: BackgroundTheme) => {
        setBackgroundTheme(theme);
        updateBackgroundTheme(theme);
    }

    const selectParticlesEnabled = (enabled: boolean) => {
        setParticlesEnabled(enabled);
        updateBackgroundParticlesEnabled(enabled);
    }

    return (
        <>
            <Flex className={"setting-row"}>
                <Text className={"setting-name"}>UI scale</Text>
                <Text className={"muted-text"}>{uiScale}%</Text>
            </Flex>

            <Box padding={"0.25em 0.75em 0.75em"}>
                <Slider aria-label={"UI scale"} value={uiScale} min={MIN_UI_SCALE} max={MAX_UI_SCALE} step={5} onChange={setUIScale} onChangeEnd={updateUIScale}>
                    <SliderTrack height={"0.4em"} borderRadius={"1em"} backgroundColor={"var(--phone-surface)"}>
                        <SliderFilledTrack backgroundColor={"var(--jeopardy-yellow)"} />
                    </SliderTrack>
                    <SliderThumb boxSize={"1.75em"} />
                </Slider>
            </Box>

            <Text className={"setting-name"} marginTop={"1em"}>Background</Text>
            <Flex gap={"0.6em"} marginTop={"0.6em"}>
                {Object.values(BackgroundTheme).map(theme => (
                    <button key={theme} className={"theme-swatch"} aria-pressed={theme === backgroundTheme} onClick={() => selectBackgroundTheme(theme)}>
                        <span className={"theme-swatch-color"} style={{ background: BACKGROUND_THEME_SWATCHES[theme] }} />
                        {BACKGROUND_THEME_DISPLAY_NAMES[theme]}
                    </button>
                ))}
            </Flex>

            <Checkbox className={"setting-checkbox"} colorScheme={"yellow"} isDisabled={backgroundTheme === BackgroundTheme.Kaleidoscope}
                isChecked={particlesEnabled} onChange={(e) => selectParticlesEnabled(e.target.checked)}>
                Show moving squares
            </Checkbox>

            {/* as far away from everything else as possible */}
            {context.sessionName && (
                <Box marginTop={"auto"} paddingTop={"1.5em"}>
                    <Text className={"muted-text"} marginBottom={"0.6em"}>
                        {isConfirmingLeave ? "Leave this game?" : <>You're in game <b>{context.sessionName.toUpperCase()}</b></>}
                    </Text>

                    {isConfirmingLeave ?
                        <Flex gap={"0.6em"}>
                            <Button onClick={() => setIsConfirmingLeave(false)} className={"secondary-button"} flex={1}>Stay</Button>
                            <Button onClick={() => emitLeaveSession(true)} className={"danger-button"} flex={1}>Leave</Button>
                        </Flex> :
                        <Button onClick={() => setIsConfirmingLeave(true)} className={"danger-button"} width={"100%"}>Leave game</Button>}
                </Box>
            )}
        </>
    );
}
