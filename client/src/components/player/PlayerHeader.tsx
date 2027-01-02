import { Box, Flex, Text } from "@chakra-ui/react";
import { type Player, SessionState, TriviaClueBonus } from "clues-shared";
import { PiCrownSimpleFill } from "react-icons/pi";

import PlayerConnectionNotice from "./PlayerConnectionNotice";
import ScoreChange from "./ScoreChange";
import Signature from "../common/Signature";
import { formatDollarValueString, formatOrdinal, getPlace, getScoreFontSize } from "../../misc/client-utils";
import { useClueView, useSession } from "../../session/session-context";

interface PlayerHeaderProps {
    player: Player;
    isConnectionLost: boolean;
    // something about the timer that matters more than what place they're in
    timerNote?: string | undefined;
}

// a player should never have to go looking for how they're doing. this is the only place that shows their own score
export default function PlayerHeader({ player, isConnectionLost, timerNote }: PlayerHeaderProps) {
    const context = useSession();
    const { triviaClue, getScoreChange } = useClueView();

    // there's already a big splash of color that says how much we just won or lost (see PlayerIdle)
    const isInStatus =
        context.sessionState === SessionState.ReadingClueDecision &&
        (context.spotlightResponderID === context.ownPlayerID || triviaClue?.bonus === TriviaClueBonus.AllPlay);

    const change = isInStatus ? 0 : getScoreChange(context.ownPlayerID);

    const scores = Object.values(context.sessionPlayers).map(sessionPlayer => sessionPlayer.score);
    const place = getPlace(player.score, scores);
    const isTied = scores.filter(score => score === player.score).length > 1;

    return (
        <Flex id={"player-header"}>
            {/* the timer covers this up while the clock is running */}
            <Box id={"player-header-signature"} className={"signature-tile"}>
                <Signature player={player} />
            </Box>

            {/* this might not even be their score anymore */}
            {isConnectionLost ? (
                <PlayerConnectionNotice />
            ) : (
                // one-off: a score and a place are exactly as tall as the top row, so everything in it lines up
                <Box textAlign={"left"} lineHeight={1.1} whiteSpace={"nowrap"} aria-label={"Your score"} role={"group"}>
                    <Text className={`score-text ${player.score < 0 ? "in-debt" : ""}`} fontSize={getScoreFontSize(player.score, 1.5)}>
                        {formatDollarValueString(player.score)}
                    </Text>
                    {timerNote ? (
                        <Text className={"player-header-place"}>{timerNote}</Text>
                    ) : (
                        (change !== 0 || scores.length > 1) && (
                            <Flex className={"player-header-place"}>
                                {change !== 0 && <ScoreChange change={change} />}
                                {scores.length > 1 && (
                                    <>
                                        {place === 1 && player.score > 0 && <PiCrownSimpleFill className={"crown"} aria-hidden />}
                                        <span>
                                            {/* there isn't enough room for all of it */}
                                            {isTied && !change ? "Tied for " : ""}
                                            {formatOrdinal(place)}
                                            {isTied && !change ? "" : ` of ${scores.length}`}
                                        </span>
                                    </>
                                )}
                            </Flex>
                        )
                    )}
                </Box>
            )}
        </Flex>
    );
}
