
import { Box, Button, Stack, Text } from "@chakra-ui/react";
import { MAX_EARNED_REVERSAL_SCORE_FOR_LEADERBOARD, PlayerSocket, SocketID, TriviaClueBonus, TriviaClueDecision } from "jparty-shared";
import { useContext, useState } from "react";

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

    // ruling info
    const rulingString = info.isReversal ? "Reversed to" : "Ruled";
    const decisionModifier = (info.decision === TriviaClueDecision.Incorrect) ? -1 : 1;
    const clueValueString = (info.decision !== TriviaClueDecision.NeedsMoreDetail) && ` for ${formatDollarValueString(info.clueValue * decisionModifier)}`;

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
        <Box key={player.clientID} className={"child-box"} padding={"0.5em"} margin={"0.5em"}>
            <Text overflowWrap={"anywhere"}>
                <b>{formatPlayerName(player.name)}</b> said {info.response ? <>"<i>{info.response}</i>"</> : "nothing"}. {rulingString} <b>{info.decision}</b>{clueValueString}
            </Text>

            {canVoteToReverseDecision && !isConfirmingVote &&
                <Button onClick={handleVoteClick} size={"sm"} margin={"0.5em"}>Wrong call? Vote to reverse it</Button>}

            {canVoteToReverseDecision && isConfirmingVote && (
                <>
                    <Text fontSize={"0.9em"}>
                        Are you sure? {formatPlayerName(player.name)} has earned {formatDollarValueString(player.earnedReversalScore)} from decision reversals.
                        They will be disqualified from the leaderboard if this decision is reversed
                    </Text>
                    <Stack direction={"row"} justifyContent={"center"}>
                        <Button onClick={emitVoteToReverseDecision} size={"sm"} margin={"0.5em"} colorScheme={"red"}>Yes, vote to reverse</Button>
                        <Button onClick={() => setIsConfirmingVote(false)} size={"sm"} margin={"0.5em"}>Cancel</Button>
                    </Stack>
                </>
            )}

            {hasVotedToReverseDecision && !info.isReversal && <Text>{numCurrentVoters} of {numRequiredVoters} votes needed to reverse</Text>}
        </Box>
    )
}