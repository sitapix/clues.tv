import { Checkbox, Flex } from "@chakra-ui/react";
import { useState } from "react";
import { PiCheckBold } from "react-icons/pi";

import {
    BACKGROUND_THEME_DISPLAY_NAMES,
    BACKGROUND_THEME_SWATCHES,
    BackgroundTheme,
    getBackgroundParticlesEnabled,
    getBackgroundTheme,
    updateBackgroundParticlesEnabled,
    updateBackgroundTheme
} from "../../misc/background-theme";

export default function BackgroundSettings() {
    const [backgroundTheme, setBackgroundTheme] = useState(getBackgroundTheme());
    const [particlesEnabled, setParticlesEnabled] = useState(getBackgroundParticlesEnabled());

    const selectBackgroundTheme = (theme: BackgroundTheme) => {
        setBackgroundTheme(theme);
        updateBackgroundTheme(theme);
    };

    const selectParticlesEnabled = (enabled: boolean) => {
        setParticlesEnabled(enabled);
        updateBackgroundParticlesEnabled(enabled);
    };

    return (
        <>
            <Flex className={"theme-choices"} gap={"var(--space-together)"} marginTop={"var(--space-together)"} role={"group"} aria-label={"Background color"}>
                {Object.values(BackgroundTheme).map(theme => (
                    <button
                        type={"button"}
                        key={theme}
                        className={"theme-swatch"}
                        aria-pressed={theme === backgroundTheme}
                        onClick={() => selectBackgroundTheme(theme)}
                    >
                        <span className={"theme-swatch-color"} style={{ background: BACKGROUND_THEME_SWATCHES[theme] }}>
                            {theme === backgroundTheme && <PiCheckBold aria-hidden />}
                        </span>
                        {BACKGROUND_THEME_DISPLAY_NAMES[theme]}
                    </button>
                ))}
            </Flex>

            <Checkbox
                className={"setting-checkbox"}
                isDisabled={backgroundTheme === BackgroundTheme.Kaleidoscope}
                isChecked={particlesEnabled}
                onChange={e => selectParticlesEnabled(e.target.checked)}
            >
                Show moving squares
            </Checkbox>
        </>
    );
}
