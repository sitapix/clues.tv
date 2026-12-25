import { Box, Text } from "@chakra-ui/react";
import type { Player } from "clues-shared";
import { type CSSProperties, type ReactNode, useEffect } from "react";

import { announce } from "./PlayerAnnouncer";
import ScoreChange from "./ScoreChange";
import { formatDollarValueString } from "../../misc/client-utils";
import Signature from "../common/Signature";

export interface PlayerStatusInfo {
    title: string;
    detail?: string | undefined;
    // the only time that this is a bright color is when something happened to us, or when it's "yours" to do something about.
    // anyone else's result is "neutral"
    tone?: "correct" | "incorrect" | "neutral" | "yours";

    // whoever this is about. their signature is a lot faster to recognize than their name is to read
    player?: Player | undefined;

    // there's only ever one of these. it's what everyone's waiting to see, so it's larger than anything else
    change?: number | undefined;
    amount?: number | undefined;
    // it's empty while there's nothing to see yet
    answer?: string | undefined;
    // it's different after every letter, which nobody wants to listen to
    isTyping?: boolean;
}

interface PlayerStatusProps {
    status: PlayerStatusInfo;
    // "panel" is exactly where the buzzer would be, and "bar" is only as tall as it has to be. outside of a game, it's only text
    variant?: "panel" | "bar";
    // whatever goes with it, i.e. a button
    children?: ReactNode;
}

const MAX_ANSWER_SIZE_EM = 2.4;
const MAX_TWO_LINE_SIZE_EM = 1.45;
const MIN_ANSWER_SIZE_EM = 1.15;

// about how many ems wide the panel is, and how wide each letter is
const ANSWER_WIDTH_EM = 17;
const ANSWER_LETTER_WIDTH = 0.6;

// "You're in!" is already the end of a sentence
export function joinSentences(sentences: string[]) {
    return sentences.map((sentence, i) => (i < sentences.length - 1 && !/[.!?…]$/.test(sentence) ? `${sentence}.` : sentence)).join(" ");
}

// one line for as long as it's still easy to read, and then two. these are the same height, so nothing moves while someone's typing
function getAnswerSizeEm(answer: string) {
    const getSizeEm = (lineLength: number) => ANSWER_WIDTH_EM / (Math.max(lineLength, 1) * ANSWER_LETTER_WIDTH);

    const oneLineSizeEm = getSizeEm(answer.length);
    if (oneLineSizeEm >= MAX_TWO_LINE_SIZE_EM) {
        return Math.min(MAX_ANSWER_SIZE_EM, oneLineSizeEm);
    }

    const longestWordLength = Math.max(...answer.split(/\s+/).map(word => word.length));
    return Math.min(MAX_TWO_LINE_SIZE_EM, Math.max(MIN_ANSWER_SIZE_EM, getSizeEm(Math.max(longestWordLength, answer.length * 0.6))));
}

// what's going on right now. during a game it's always at the bottom, so there's only one place to look for it
export default function PlayerStatus({ status, variant, children }: PlayerStatusProps) {
    const { title, detail, tone, player, change, amount, answer, isTyping } = status;

    const spokenChange = change && `${change > 0 ? "plus" : "minus"} ${formatDollarValueString(Math.abs(change))}`;
    const spokenAmount = amount !== undefined && formatDollarValueString(amount);
    const message = joinSentences([title, !isTyping && answer, spokenChange, spokenAmount, detail].filter(text => !!text) as string[]);
    useEffect(() => announce(message), [message]);

    const hasHighlight = !!change || amount !== undefined || answer !== undefined;

    return (
        <Box className={`player-status ${variant ?? ""} ${tone ?? ""}`}>
            <Box className={"player-status-text"}>
                <Box key={title} className={`player-status-message ${player ? "with-signature" : ""} ${hasHighlight ? "with-highlight" : ""}`}>
                    {player && (
                        <Box className={"player-status-signature signature-tile"}>
                            <Signature player={player} />
                        </Box>
                    )}
                    <Text className={"title-text"}>{title}</Text>
                </Box>

                {!!change && <ScoreChange change={change} />}
                {amount !== undefined && <span className={"score-change score-text"}>{formatDollarValueString(amount)}</span>}
                {answer !== undefined && (
                    <Text
                        className={`player-status-answer show-text ${answer ? "" : "muted-text"}`}
                        style={{ "--answer-size": `${answer ? getAnswerSizeEm(answer) : MAX_ANSWER_SIZE_EM}em` } as CSSProperties}
                    >
                        <span>{answer || "…"}</span>
                    </Text>
                )}

                {detail && (
                    <Text key={detail} className={"player-status-detail"}>
                        {detail}
                    </Text>
                )}
            </Box>
            {children}
        </Box>
    );
}
