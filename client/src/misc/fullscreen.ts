import { useEffect, useState } from "react";

const canUseFullscreen = !!document.fullscreenEnabled;

export function useFullscreen() {
    const [isFullscreen, setIsFullscreen] = useState(!!document.fullscreenElement);

    useEffect(() => {
        const handleChange = () => setIsFullscreen(!!document.fullscreenElement);

        document.addEventListener("fullscreenchange", handleChange);
        return () => document.removeEventListener("fullscreenchange", handleChange);
    }, []);

    const toggleFullscreen = () => {
        const request = isFullscreen ? document.exitFullscreen() : document.documentElement.requestFullscreen();
        request.catch(console.error);
    };

    return { canUseFullscreen, isFullscreen, toggleFullscreen };
}
