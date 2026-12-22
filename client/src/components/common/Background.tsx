import { useEffect, useState } from "react";

import {
    BACKGROUND_THEME_CHANGE_EVENT,
    BACKGROUND_THEME_COLORS,
    BackgroundTheme,
    getBackgroundParticlesEnabled,
    getBackgroundTheme
} from "../../misc/background-theme";

const NUM_SQUARES = 14;

export default function Background() {
    const [theme, setTheme] = useState(getBackgroundTheme());
    const [particlesEnabled, setParticlesEnabled] = useState(getBackgroundParticlesEnabled());

    const isKaleidoscope = theme === BackgroundTheme.Kaleidoscope;

    useEffect(() => {
        const handleThemeChange = () => {
            setTheme(getBackgroundTheme());
            setParticlesEnabled(getBackgroundParticlesEnabled());
        };

        window.addEventListener(BACKGROUND_THEME_CHANGE_EVENT, handleThemeChange);

        return () => window.removeEventListener(BACKGROUND_THEME_CHANGE_EVENT, handleThemeChange);
    }, []);

    useEffect(() => {
        const root = document.documentElement;

        // the colors on a player's screen are different for each theme
        root.dataset.backgroundTheme = theme;

        if (theme === BackgroundTheme.Kaleidoscope) {
            root.style.backgroundColor = "";
            root.classList.add("kaleidoscope-canvas");
        } else {
            root.classList.remove("kaleidoscope-canvas");
            root.style.backgroundColor = BACKGROUND_THEME_COLORS[theme].backgroundColor;
        }
    }, [theme]);

    const themeColors = BACKGROUND_THEME_COLORS[theme];

    return (
        <div
            className={isKaleidoscope ? "kaleidoscope-background" : "solid-background"}
            style={isKaleidoscope ? undefined : { backgroundColor: themeColors.backgroundColor }}
        >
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
                            top: `${(index * 61) % 100}%`,
                            animationDuration: `${24 + ((index * 7) % 16)}s`,
                            animationDelay: `${-index * 5}s`
                        }}
                    />
                ))}
        </div>
    );
}
