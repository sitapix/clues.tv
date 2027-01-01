import { Box } from "@chakra-ui/react";

import "../../style/components/LoadingLights.css";

const NUM_LIGHTS = 7;

interface LoadingLightsProps {
    label: string;
    // otherwise, it's only there for screen readers, and for anyone who can't see the lights move
    showLabel?: boolean;
}

// the same lights as on the loading page (see index.html), so that getting back into a game looks like one long load instead of two
export default function LoadingLights({ label, showLabel = false }: LoadingLightsProps) {
    return (
        <Box className={`loading-lights ${showLabel ? "with-label" : ""}`} role={"status"}>
            <span aria-hidden className={"loading-lights-row"}>
                {Array.from({ length: NUM_LIGHTS }, (_, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: a light is a place in the row
                    <span key={i} className={"loading-light"} />
                ))}
            </span>
            <span className={"loading-label"}>{label}</span>
        </Box>
    );
}
