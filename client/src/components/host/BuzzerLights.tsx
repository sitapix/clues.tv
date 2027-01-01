import { Box } from "@chakra-ui/react";

import "../../style/components/BuzzerLights.css";

const LIGHTS = ["1", "2", "3", "4", "5", "6", "7"];

interface BuzzerLightsProps {
    // the host just finished reading, so they're about to open
    isReady: boolean;
    isOpen: boolean;
}

// just like the ones around a real board. they're dark while the host is reading, so that everyone knows what they're waiting for. then they all come on
// at once, and nobody has to look away from the clue to see it
export default function BuzzerLights({ isReady, isOpen }: BuzzerLightsProps) {
    const className = `buzzer-lights ${isOpen ? "open" : isReady ? "ready" : ""}`;

    return (
        // what's under the clue already says the same thing
        <Box aria-hidden>
            {["left", "right"].map(side => (
                <Box key={side} className={`${className} ${side}`}>
                    {LIGHTS.map(light => (
                        <Box key={light} className={"buzzer-light"} />
                    ))}
                </Box>
            ))}
        </Box>
    );
}
