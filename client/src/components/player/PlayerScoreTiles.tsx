import { Box, Flex, Text } from "@chakra-ui/react";
import type { CSSProperties } from "react";
import { PiCrownSimpleFill } from "react-icons/pi";

import ScoreChange from "./ScoreChange";
import { formatDollarValueString, formatPlayerName, getPlace } from "../../misc/client-utils";
import { useClueView, useSession } from "../../session/session-context";

import "../../style/components/PlayerScoreTiles.css";

// any more than this would be too small to read. everyone's score is on the big screen anyway, and a solo game never has this many
export const MAX_SCORE_TILES = 5;

// any more than this, and there isn't enough room for a name to share its line with anything else
const MAX_LARGE_TILES = 2;

// the outline and the status already say whose turn it is, so this is only here if it fits
const MAX_TILES_WITH_ACTIVITY = 3;

const MAX_FULL_SIZE_SCORE_LENGTH = 6;

// there might be a crown next to this one
const MAX_FULL_SIZE_CHANGE_LENGTH = 5;

function fitAmount(amount: number, maxLength: number) {
    return { "--amount-scale": Math.min(1, maxLength / formatDollarValueString(-Math.abs(amount)).length) } as CSSProperties;
}

// how everyone else is doing. our own score is always in the header.
// these stay in the same order for the entire game, so that nobody has to go looking for anyone
export default function PlayerScoreTiles() {
    const { sessionPlayers, ownPlayerID } = useSession();
    const { getScoreChange, getActivity } = useClueView();

    const scores = Object.values(sessionPlayers).map(player => player.score);
    const otherPlayers = Object.entries(sessionPlayers)
        .filter(([playerID]) => playerID !== ownPlayerID)
        .sort(([_a, a], [_b, b]) => a.clientID.localeCompare(b.clientID));

    if (!otherPlayers.length || otherPlayers.length > MAX_SCORE_TILES) {
        return null;
    }

    const isSmall = otherPlayers.length > MAX_LARGE_TILES;

    return (
        <Box as={"ul"} id={"player-score-tiles"} className={isSmall ? "small" : ""} aria-label={"Other players' scores"}>
            {otherPlayers.map(([playerID, player]) => {
                const change = getScoreChange(playerID);
                const activity = getActivity(playerID);
                const isLeading = player.score > 0 && getPlace(player.score, scores) === 1;

                // what just happened to them matters more than whose turn it is
                const outline = change > 0 ? "correct" : change < 0 ? "incorrect" : activity ? "active" : "";

                const crown = isLeading && <PiCrownSimpleFill className={"crown"} aria-label={"In the lead"} />;
                const detail = change ? (
                    <ScoreChange change={change} />
                ) : (
                    activity && otherPlayers.length <= MAX_TILES_WITH_ACTIVITY && <span className={"gold-text"}>{activity}</span>
                );

                return (
                    <Box as={"li"} key={player.clientID} className={`score-tile ${outline}`} opacity={player.connected ? 1 : 0.5}>
                        <Flex className={"score-tile-top"}>
                            {!isSmall && (
                                <Text as={"span"} className={"score-tile-name"}>
                                    {formatPlayerName(player.name)}
                                </Text>
                            )}
                            {crown}
                            <span className={"score-tile-detail"} style={fitAmount(change, MAX_FULL_SIZE_CHANGE_LENGTH)}>
                                {detail}
                            </span>
                        </Flex>

                        <Text
                            className={`score-tile-score score-text ${player.score < 0 ? "in-debt" : ""}`}
                            style={fitAmount(player.score, MAX_FULL_SIZE_SCORE_LENGTH)}
                        >
                            {formatDollarValueString(player.score)}
                        </Text>

                        {isSmall && <Text className={"score-tile-name"}>{formatPlayerName(player.name)}</Text>}
                    </Box>
                );
            })}
        </Box>
    );
}
