
import { Box, Button, Flex, Stack, Text } from "@chakra-ui/react";
import { MAX_EARNED_REVERSAL_SCORE_FOR_LEADERBOARD, PlayerSocket, SessionState, SocketID, TriviaClueBonus, TriviaClueDecision } from "jparty-shared";
import { useContext, useState } from "react";

import { MAX_COMPACT_SCOREBOARD_PLAYERS } from "./PlayerScoreboard";
import { LayoutContext } from "../common/Layout";
import { formatDollarValueString, formatPlayerName } from "../../misc/client-utils";
import { socket } from "../../misc/socket";

// reversing a decision takes a majority of the players who are here right now
function getNumRequiredVoters(numPlayers: number) {
    return Math.floor(numPlayers / 2) + 1;
}

interface ClueDecisionInfoProps {
    playerID: SocketID
}

export default function ClueDecisionInfo({ playerID }: ClueDecisionInfoProps) {
    const context = useContext(LayoutContext);

    const [isConfirmingVote, setIsConfirmingVote] = useState(false);

    const player = context.sessionPlayers[playerID];
    if (!player) {
        return null;
    }

    const info = player.clueDecisionInfo;
    if (!info) {
        return null;
    }

    const isCorrect = info.decision === TriviaClueDecision.Correct;
    const name = formatPlayerName(player.name);

    // voting info
    const numCurrentVoters = info.reversalVoterIDs.filter(voterID => context.sessionPlayers[voterID]?.connected).length;
    const numRequiredVoters = getNumRequiredVoters(Object.values(context.sessionPlayers).filter(player => player.connected).length);

    const hasVotedToReverseDecision = info.reversalVoterIDs.includes(socket.id || "");
    const canVoteToReverseDecision = !hasVotedToReverseDecision && (info.decision !== TriviaClueDecision.NeedsMoreDetail) && !info.isReversal && (info.clue.bonus !== TriviaClueBonus.AllWager);

    // check to see if this responder is currently qualified for the leaderboard, and that this reversal would grant them enough money to disqualify them
    const wasRuledIncorrect = info.decision === TriviaClueDecision.Incorrect;
    const isResponderQualified = player.earnedReversalScore <= MAX_EARNED_REVERSAL_SCORE_FOR_LEADERBOARD;
    const needsConfirmation = wasRuledIncorrect && isResponderQualified && ((player.earnedReversalScore + info.clueValue) > MAX_EARNED_REVERSAL_SCORE_FOR_LEADERBOARD);

    const emitVoteToReverseDecision = () => {
        setIsConfirmingVote(false);

        // playerID is the socket ID of the player whose decision we want to reverse
        socket.emit(PlayerSocket.VoteToReverseDecision, playerID);
    }

    const handleVoteClick = () => {
        if (needsConfirmation) {
            setIsConfirmingVote(true);
        }
        else {
            emitVoteToReverseDecision();
        }
    }

    return (
        <Box className={"clue-decision"}>
            <Flex alignItems={"center"} gap={"0.75em"}>
                <Box flex={1} minWidth={0} textAlign={"left"} lineHeight={1.3}>
                    <Text fontWeight={"bold"}>{name}</Text>
                    <Text className={"muted-text"} fontSize={"0.9em"} overflowWrap={"anywhere"}>
                        {info.response ? <>"{info.response}"</> : "No answer"}{info.isReversal && " (reversed)"}
                    </Text>
                </Box>

                {/* the scoreboard is already showing this while everyone's looking at the decision */}
                {((context.sessionState !== SessionState.ReadingClueDecision) || (Object.keys(context.sessionPlayers).length > MAX_COMPACT_SCOREBOARD_PLAYERS)) && <Text className={`score-text score-change ${isCorrect ? "correct" : "incorrect"}`} fontSize={"1.1em"} whiteSpace={"nowrap"}>
                    {isCorrect ? "+" : ""}{formatDollarValueString(isCorrect ? info.clueValue : -info.clueValue)}
                </Text>}

                {canVoteToReverseDecision && !isConfirmingVote &&
                    <Button onClick={handleVoteClick} className={"secondary-button"} flexShrink={0} height={"2.75em"} fontSize={"0.9em"}
                        aria-label={`Wrong call? Vote to reverse the ruling for ${name}`}>Reverse</Button>}

                {hasVotedToReverseDecision && !info.isReversal &&
                    <Text className={"muted-text"} fontSize={"0.9em"} whiteSpace={"nowrap"} role={"status"}>{numCurrentVoters} of {numRequiredVoters} votes</Text>}
            </Flex>

            {canVoteToReverseDecision && isConfirmingVote && (
                <Box marginTop={"0.5em"}>
                    <Text fontSize={"0.9em"}>
                        Are you sure? {name} has earned {formatDollarValueString(player.earnedReversalScore)} from decision reversals.
                        They will be disqualified from the leaderboard if this decision is reversed
                    </Text>
                    <Stack direction={"row"} justifyContent={"center"}>
                        <Button onClick={emitVoteToReverseDecision} margin={"0.5em"} className={"primary-button"}>Yes, reverse it</Button>
                        <Button onClick={() => setIsConfirmingVote(false)} className={"secondary-button"} margin={"0.5em"}>Cancel</Button>
                    </Stack>
                </Box>
            )}
        </Box>
    )
}
