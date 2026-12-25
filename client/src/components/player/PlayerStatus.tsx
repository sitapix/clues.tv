import { Box, Text } from "@chakra-ui/react";
import { type ReactNode, useEffect } from "react";

import { announce } from "./PlayerAnnouncer";
import ScoreChange from "./ScoreChange";
import { formatDollarValueString } from "../../misc/client-utils";

export interface PlayerStatusInfo {
    title: string;
    detail?: string | undefined;
    // the only time that this is a bright color is when something happened to us, or when it's "yours" to do something about.
    // anyone else's result is "neutral"
    tone?: "correct" | "incorrect" | "neutral" | "yours";
    change?: number | undefined;
}

interface PlayerStatusProps {
    status: PlayerStatusInfo;
    // "panel" is exactly where the buzzer would be, and "bar" is only as tall as it has to be. outside of a game, it's only text
    variant?: "panel" | "bar";
    // whatever goes with it, i.e. a button
    children?: ReactNode;
}

// "You're in!" is already the end of a sentence
export function joinSentences(sentences: string[]) {
    return sentences.map((sentence, i) => (i < sentences.length - 1 && !/[.!?…]$/.test(sentence) ? `${sentence}.` : sentence)).join(" ");
}

// what's going on right now. during a game it's always at the bottom, so there's only one place to look for it
export default function PlayerStatus({ status: { title, detail, tone, change }, variant, children }: PlayerStatusProps) {
    const changeText = change && `${change > 0 ? "plus" : "minus"} ${formatDollarValueString(Math.abs(change))}`;
    const message = joinSentences([title, detail, changeText].filter(text => !!text) as string[]);
    useEffect(() => announce(message), [message]);

    return (
        <Box className={`player-status ${variant ?? ""} ${tone ?? ""}`}>
            <Box className={"player-status-text"}>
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
