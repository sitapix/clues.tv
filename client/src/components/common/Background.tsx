import { useEffect, useLayoutEffect, useState } from "react";

import {
    BACKGROUND_THEME_CHANGE_EVENT,
    BACKGROUND_THEME_COLORS,
    BackgroundTheme,
    getBackgroundParticlesEnabled,
    getBackgroundTheme,
    PHONE_BACKGROUND_THEME_COLORS
} from "../../misc/background-theme";
import { useSessionStore } from "../../session/session-store";

const NUM_SQUARES = 14;

export default function Background() {
    const [theme, setTheme] = useState(getBackgroundTheme());
    const [particlesEnabled, setParticlesEnabled] = useState(getBackgroundParticlesEnabled());

    const { isPlayer, isSettingUpSolo } = useSessionStore();
    const isPhone = isPlayer || isSettingUpSolo;

    const themeColors = (isPhone ? PHONE_BACKGROUND_THEME_COLORS : BACKGROUND_THEME_COLORS)[theme];
    const { backgroundColor } = themeColors;
    const isKaleidoscope = theme === BackgroundTheme.Kaleidoscope;

    useEffect(() => {
        const handleThemeChange = () => {
            setTheme(getBackgroundTheme());
            setParticlesEnabled(getBackgroundParticlesEnabled());
        };

        window.addEventListener(BACKGROUND_THEME_CHANGE_EVENT, handleThemeChange);

        return () => window.removeEventListener(BACKGROUND_THEME_CHANGE_EVENT, handleThemeChange);
    }, []);

    useLayoutEffect(() => {
        const root = document.documentElement;

        // the colors on a player's screen are different for each theme
        root.dataset.backgroundTheme = theme;

        // the page itself also needs this color. it's what's behind the clock at the top of an iphone, where nothing of ours can go
        root.style.setProperty("--page-background", backgroundColor);
        root.classList.toggle("kaleidoscope-canvas", isKaleidoscope);
        root.classList.toggle("phone-canvas", isPhone);

        // android uses this one for its bars
        document.querySelector('meta[name="theme-color"]')?.setAttribute("content", backgroundColor);
    }, [theme, backgroundColor, isKaleidoscope, isPhone]);

    return (
        <div className={isKaleidoscope ? "kaleidoscope-background" : "solid-background"} style={isKaleidoscope ? undefined : { backgroundColor }}>
            {!isKaleidoscope &&
                particlesEnabled &&
                [...Array(NUM_SQUARES)].map((_, index) => (
                    <div
                        // biome-ignore lint/suspicious/noArrayIndexKey: they're all the same, and there's always the same number of them
                        key={index}
                        className={"background-square"}
                        style={{
                            backgroundColor: themeColors.accentColor,

                            // scatter these around using numbers that don't line up with each other
                            left: `${(index * 37) % 100}%`,
                            top: `calc(var(--background-height) * ${((index * 61) % 100) / 100})`,
                            animationDuration: `${24 + ((index * 7) % 16)}s`,
                            animationDelay: `${-index * 5}s`
                        }}
                    />
                ))}
        </div>
    );
}
