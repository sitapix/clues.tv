import { useEffect, useState } from "react";

import { getPageZoom } from "./page-zoom";

// an iphone's keyboard covers up the page without telling it to get any smaller. this is how much of it can still be seen
export function useVisibleHeight(isEnabled: boolean) {
    const [heightPx, setHeightPx] = useState<number | undefined>(undefined);

    useEffect(() => {
        const viewport = window.visualViewport;
        if (!isEnabled || !viewport) {
            return;
        }

        // pinching also makes it smaller, but that's not a reason to rearrange anything
        const update = () => setHeightPx(Math.round((viewport.height * viewport.scale) / getPageZoom()));

        update();
        viewport.addEventListener("resize", update);

        return () => {
            viewport.removeEventListener("resize", update);
            setHeightPx(undefined);
        };
    }, [isEnabled]);

    return heightPx;
}
