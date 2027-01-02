import { Box, Flex, Text } from "@chakra-ui/react";
import { PlayerState, SessionState } from "clues-shared";
import type { CSSProperties } from "react";
import { PiCrownSimpleFill } from "react-icons/pi";

import ScoreChange from "./ScoreChange";
import { formatDollarValueString, formatPlayerName, getDollarValueWidth, getPlace } from "../../misc/client-utils";
import { useClueView, useSession } from "../../session/session-context";

import "../../style/components/PlayerScoreTiles.css";

// any more than this would be too small to read. they get a scoreboard instead, whenever there's room for one (see PlayerIdle)
export const MAX_SCORE_TILES = 5;

// any more than this, and there isn't enough room for a name to share its line with anything else
const MAX_LARGE_TILES = 2;

const MAX_FULL_SIZE_SCORE_WIDTH = 6;

// there are more of them next to each other, and our own has an outline
const MAX_FULL_SIZE_RANKED_WIDTH = 5.5;

// there might be a crown next to this one
const MAX_FULL_SIZE_CHANGE_WIDTH = 5;

// how many of them fit next to each other. a shorter phone only has room for one of these rows (see PlayerWager.css)
const RANKED_ROW_LENGTH = 6;
const MAX_RANKED_TILES = 2 * RANKED_ROW_LENGTH;

const fitWidth = (width: number, maxWidth: number) => ({ "--amount-scale": Math.min(1, maxWidth / width) }) as CSSProperties;

// it's the same size whether or not they're in debt
const fitAmount = (amount: number, maxWidth: number) => fitWidth(getDollarValueWidth(-Math.abs(amount)), maxWidth);

// whoever is right in front of us and right behind us, because that's who a wager is about
function getClosest<T>(ranked: T[], ownIndex: number, count: number) {
    const start = Math.max(Math.min(Math.floor(ownIndex - count / 2 + 1), ranked.length - count), 0);
    return ranked.slice(start, start + count);
}

interface PlayerScoreTilesProps {
    // the status at the top of the screen already says how much whoever answered just won or lost, so this can go straight to their new score
    isChangeInStatus?: boolean;
    // from first to last, and we're one of them. it's for deciding how much to wager, and not for keeping an eye on someone
    isRanked?: boolean;
}

// how everyone else is doing. our own score is always in the header, so it's only in here when it's about who's ahead of whom.
// otherwise these stay in the same order for the entire game, so that nobody has to go looking for anyone
export default function PlayerScoreTiles({ isChangeInStatus = false, isRanked = false }: PlayerScoreTilesProps) {
    const { sessionPlayers, sessionState, spotlightResponderID, ownPlayerID } = useSession();
    const { getScoreChange, getActivity } = useClueView();

    const scores = Object.values(sessionPlayers).map(player => player.score);
    const players = Object.entries(sessionPlayers)
        .filter(([playerID]) => isRanked || playerID !== ownPlayerID)
        .sort(([_a, a], [_b, b]) => (isRanked && b.score - a.score) || a.clientID.localeCompare(b.clientID));
    const ownIndex = players.findIndex(([playerID]) => playerID === ownPlayerID);

    if (players.length <= (isRanked ? 1 : 0) || (!isRanked && players.length > MAX_SCORE_TILES)) {
        return null;
    }

    const shownPlayers = isRanked ? getClosest(players, ownIndex, MAX_RANKED_TILES) : players;
    const closestPlayers = isRanked ? getClosest(players, ownIndex, RANKED_ROW_LENGTH) : players;
    const isSmall = shownPlayers.length > MAX_LARGE_TILES;
    // they're only here to be compared, and that's easier if all of them are the same size
    const rankedStyle = isRanked
        ? fitWidth(Math.max(...shownPlayers.map(([_, { score }]) => getDollarValueWidth(score))), MAX_FULL_SIZE_RANKED_WIDTH)
        : undefined;
    const isTwoRows = isRanked && shownPlayers.length > RANKED_ROW_LENGTH;

    return (
        <Box
            as={"ul"}
            id={"player-score-tiles"}
            className={`${isSmall ? "small" : ""} ${isTwoRows ? "two-rows" : ""}`}
            aria-label={isRanked ? "Everyone's scores" : "Other players' scores"}
        >
            {shownPlayers.map(entry => {
                const [playerID, player] = entry;
                const isOwn = playerID === ownPlayerID;
                const change = getScoreChange(playerID);
                // everyone else could be wagering at the same time, and then all of them would have an outline
                const activity = isRanked ? isOwn && player.state === PlayerState.PromptWager : getActivity(playerID);
                const isLeading = player.score > 0 && getPlace(player.score, scores) === 1;

                // what just happened to them matters more than whose turn it is
                const outline = change > 0 ? "correct" : change < 0 ? "incorrect" : activity ? "active" : "";

                const crown = isLeading && <PiCrownSimpleFill className={"crown"} aria-label={"In the lead"} />;
                // once someone's picking again, a change could be mistaken for their total
                const showChange =
                    !!change &&
                    sessionState !== SessionState.PromptClueSelection &&
                    !(isChangeInStatus && sessionState === SessionState.ReadingClueDecision && playerID === spotlightResponderID);
                const score = (
                    <Text
                        as={"span"}
                        className={`score-tile-score score-text ${player.score < 0 ? "in-debt" : ""}`}
                        style={rankedStyle ?? fitAmount(player.score, MAX_FULL_SIZE_SCORE_WIDTH)}
                    >
                        {formatDollarValueString(player.score)}
                    </Text>
                );
                const scoreChange = (
                    <span className={"score-tile-detail"} style={fitAmount(change, MAX_FULL_SIZE_CHANGE_WIDTH)}>
                        <ScoreChange change={change} />
                    </span>
                );

                return (
                    <Box
                        as={"li"}
                        key={player.clientID}
                        className={`score-tile ${outline} ${isOwn ? "own" : ""} ${closestPlayers.includes(entry) ? "" : "far"}`}
                        opacity={player.connected ? 1 : 0.5}
                    >
                        {isSmall && (
                            // there's only room for two lines, and a score can wait for a few seconds. their name can't
                            <Flex className={"score-tile-top"}>
                                {crown}
                                {showChange ? scoreChange : score}
                            </Flex>
                        )}

                        <Flex className={"score-tile-top"}>
                            <Text as={"span"} className={"score-tile-name"}>
                                {isOwn ? "You" : formatPlayerName(player.name)}
                            </Text>
                            {!isSmall && crown}
                            {!isSmall && showChange && scoreChange}
                        </Flex>

                        {!isSmall && score}
                    </Box>
                );
            })}
        </Box>
    );
}
