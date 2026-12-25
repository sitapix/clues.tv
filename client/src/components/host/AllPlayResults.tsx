import { Box, Text } from "@chakra-ui/react";
import { getSortedSessionPlayers, TriviaClueDecision } from "clues-shared";
import type { CSSProperties } from "react";
import { FaCheck, FaTimes } from "react-icons/fa";

import { formatPlayerName } from "../../misc/client-utils";
import { useClueView, useSession } from "../../session/session-context";

import "../../style/components/AllPlayResults.css";

const MAX_COLUMNS = 4;

// any more than this, and everyone only gets a single line
const MAX_LARGE_RESULTS = 8;
// wider columns, so that there's room for more than the start of an answer
const MAX_WIDE_RESULTS = 12;
const MAX_RESULTS = 16;

// what everyone said, and whether they were right, all at once
export default function AllPlayResults() {
    const { sessionPlayers } = useSession();
    const { getDecision } = useClueView();

    const results = getSortedSessionPlayers(sessionPlayers).flatMap(([_, player]) => {
        const info = getDecision(player);
        return info ? [{ player, info }] : [];
    });

    // the last place is for how many of them didn't fit
    const shownResults = results.length > MAX_RESULTS ? results.slice(0, MAX_RESULTS - 1) : results;
    const numHidden = results.length - shownResults.length;

    // two even rows look better than a full one with a leftover
    const numColumns =
        results.length <= MAX_COLUMNS
            ? Math.max(results.length, 1)
            : results.length > MAX_LARGE_RESULTS && results.length <= MAX_WIDE_RESULTS
              ? 3
              : Math.min(Math.ceil(results.length / 2), MAX_COLUMNS);
    const size = results.length <= MAX_COLUMNS ? "one-row" : results.length <= MAX_LARGE_RESULTS ? "two-rows" : "compact";

    return (
        <Box
            as={"ul"}
            className={`box screen all-play-results ${size}`}
            aria-label={"Everyone's answers"}
            style={{ "--num-columns": numColumns } as CSSProperties}
        >
            {shownResults.map(({ player, info }) => {
                const isCorrect = info.decision === TriviaClueDecision.Correct;
                const RulingIcon = isCorrect ? FaCheck : FaTimes;

                return (
                    <Box as={"li"} key={player.clientID} className={`all-play-result ${isCorrect ? "correct" : "incorrect"}`}>
                        <RulingIcon className={"all-play-result-icon"} aria-label={isCorrect ? "Right" : "Wrong"} />
                        <Box className={"all-play-result-text"}>
                            <Text className={"all-play-result-name"}>{formatPlayerName(player.name)}</Text>
                            <Text className={`all-play-result-response ${info.response ? "" : "empty"}`}>{info.response || "No answer"}</Text>
                        </Box>
                    </Box>
                );
            })}
            {numHidden > 0 && (
                <Box as={"li"} className={"all-play-result"}>
                    +{numHidden} more
                </Box>
            )}
        </Box>
    );
}
