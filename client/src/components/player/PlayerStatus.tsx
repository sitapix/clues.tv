import { Box, Text } from "@chakra-ui/react";
import type { ReactNode } from "react";

import ScoreChange from "./ScoreChange";

export interface PlayerStatusInfo {
    title: string;
    detail?: string | undefined;
    // the only time that this is a bright color is when something happened to us. anyone else's result is "neutral"
    tone?: "correct" | "incorrect" | "neutral";
    change?: number | undefined;
}

interface PlayerStatusProps {
    status: PlayerStatusInfo;
    // the button that goes with it
    children?: ReactNode;
}

// what's going on right now. it's in the same place on every screen of the game
export default function PlayerStatus({ status: { title, detail, tone, change }, children }: PlayerStatusProps) {
    return (
        <Box className={`player-status ${tone ?? ""}`}>
            {/* this has to be here before it changes, otherwise screen readers would miss it */}
            <Box role={"status"} className={"player-status-text"}>
                <Box key={`${title}-${detail}`} className={"player-status-message"}>
                    <Text className={"title-text"}>{title}</Text>
                    {detail && <Text className={"player-status-detail"}>{detail}</Text>}
                </Box>
                {!!change && <ScoreChange change={change} />}
            </Box>
            {children}
        </Box>
    );
}
