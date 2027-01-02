import { Box } from "@chakra-ui/react";
import { getSortedSessionPlayers, SessionState } from "clues-shared";
import { type CSSProperties, useEffect, useRef, useState } from "react";

import { formatDollarValueString, formatPlayerName, getDollarValueWidth } from "../../misc/client-utils";
import { useSession } from "../../session/session-context";

import "../../style/components/HostScoreStrip.css";

// one thing at a time: the ruling, then the money, then who's ahead
const SCORE_CHANGE_DELAY_MS = 1300;
const ORDER_CHANGE_DELAY_MS = 1900;
const CLEAR_CHANGE_DELAY_MS = 2500;

const MAX_CELL_WIDTH_EM = 14;

// older TVs can't measure the space left for a score. estimate it for a widescreen board
const STRIP_WIDTH_EM = 66;
const CELL_PADDING_EM = 0.8;
const DIGIT_WIDTH_EM = 0.8;

type Scores = Record<string, number>;

// everyone's score, always on screen, in the same order as every other scoreboard
export default function HostScoreStrip() {
    const context = useSession();

    const players = getSortedSessionPlayers(context.sessionPlayers).map(([_, player]) => player);
    const spotlightClientID = context.sessionPlayers[context.spotlightResponderID]?.clientID;

    const latestOrder = players.map(player => player.clientID);
    const latestScores: Scores = Object.fromEntries(players.map(player => [player.clientID, player.score]));

    // these lag behind the real thing while a change is being shown
    const [scores, setScores] = useState(latestScores);
    const [order, setOrder] = useState(latestOrder);
    const [changes, setChanges] = useState<Scores>({});

    const scoresRef = useRef(scores);
    scoresRef.current = scores;

    // biome-ignore lint/correctness/useExhaustiveDependencies: compares what's in the scores, because they're new objects every time
    useEffect(() => {
        const newChanges: Scores = {};

        for (const { clientID, score } of players) {
            const previousScore = scoresRef.current[clientID];
            if (previousScore !== undefined && previousScore !== score) {
                newChanges[clientID] = score - previousScore;
            }
        }

        setChanges(newChanges);

        if (!Object.keys(newChanges).length) {
            setScores(latestScores);
            setOrder(latestOrder);
            return;
        }

        const timeouts = [
            setTimeout(() => setScores(latestScores), SCORE_CHANGE_DELAY_MS),
            setTimeout(() => setOrder(latestOrder), ORDER_CHANGE_DELAY_MS),
            setTimeout(() => setChanges({}), CLEAR_CHANGE_DELAY_MS)
        ];

        return () => timeouts.forEach(clearTimeout);
    }, [JSON.stringify([latestOrder, latestScores])]);

    // someone who just joined isn't in there yet
    const visibleOrder = [...order.filter(clientID => clientID in latestScores), ...latestOrder.filter(clientID => !order.includes(clientID))];
    const cellWidth = `min(${100 / Math.max(players.length, 1)}%, ${MAX_CELL_WIDTH_EM}em)`;

    // a few huge scores in a large group would run into each other
    const getScoreScale = (width: number) => Math.min(1, (STRIP_WIDTH_EM / Math.max(players.length, 1) - CELL_PADDING_EM) / (width * DIGIT_WIDTH_EM));

    // the elements themselves always stay in the same order, so that the browser can slide them around
    const stablePlayers = [...players].sort((a, b) => a.clientID.localeCompare(b.clientID));

    return (
        <Box className={"host-score-strip"} role={"group"} aria-label={"Scoreboard"}>
            {stablePlayers.map(player => {
                const index = visibleOrder.indexOf(player.clientID);
                const score = scores[player.clientID] ?? player.score;
                const scoreWidth = getDollarValueWidth(score);
                const change = changes[player.clientID];
                // it waits for the money to land. otherwise the old score would also jump as soon as there's a ruling
                const isLanding = !!change && score === player.score;
                const isSpotlight = player.clientID === spotlightClientID && context.sessionState !== SessionState.PromptClueSelection;

                return (
                    <Box
                        key={player.clientID}
                        className={`host-score ${isSpotlight ? "spotlight" : ""}`}
                        opacity={player.connected ? 1 : 0.5}
                        style={{ width: cellWidth, left: `calc(50% + ${index - players.length / 2} * ${cellWidth})` }}
                    >
                        <span className={"host-score-name"}>{formatPlayerName(player.name)}</span>
                        <span
                            key={score}
                            className={`host-score-value score-text ${score < 0 ? "negative" : ""} ${isLanding ? "changed" : ""}`}
                            style={{ "--score-scale": getScoreScale(scoreWidth), "--score-length": scoreWidth } as CSSProperties}
                        >
                            {formatDollarValueString(score)}
                        </span>

                        {!!change && (
                            <span className={`host-score-change score-text ${change > 0 ? "correct" : "incorrect"}`}>
                                {change > 0 ? "+" : ""}
                                {formatDollarValueString(change)}
                            </span>
                        )}
                    </Box>
                );
            })}
        </Box>
    );
}
