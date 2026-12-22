import { Box, Button, Flex, Text } from "@chakra-ui/react";
import {
    canReverseDecision,
    getNumRequiredReversalVotes,
    getNumReversalVoters,
    PlayerSocket,
    SessionState,
    type SocketID,
    TriviaClueDecision
} from "jparty-shared";

import { MAX_COMPACT_SCOREBOARD_PLAYERS } from "./PlayerScoreboard";
import { formatDollarValueString, formatPlayerName } from "../../misc/client-utils";
import { socket } from "../../misc/socket";
import { useSession } from "../../session/session-context";

interface ClueDecisionInfoProps {
    playerID: SocketID;
}

export default function ClueDecisionInfo({ playerID }: ClueDecisionInfoProps) {
    const context = useSession();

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
    const numRequiredVoters = getNumRequiredReversalVotes(getNumReversalVoters(context.sessionPlayers));

    const hasVotedToReverseDecision = info.reversalVoterIDs.includes(context.ownPlayerID);
    const canVoteToReverseDecision = !hasVotedToReverseDecision && canReverseDecision(info);

    const emitVoteToReverseDecision = () => {
        // playerID is the socket ID of the player whose decision we want to reverse
        socket.emit(PlayerSocket.VoteToReverseDecision, playerID);
    };

    return (
        <Box className={"clue-decision"}>
            <Flex alignItems={"center"} gap={"0.75em"}>
                <Box flex={1} minWidth={0} textAlign={"left"} lineHeight={1.3}>
                    <Text fontWeight={"bold"}>{name}</Text>
                    <Text className={"muted-text"} fontSize={"0.9em"} overflowWrap={"anywhere"}>
                        {info.response ? <>"{info.response}"</> : "No answer"}
                        {info.isReversal && " (overturned)"}
                    </Text>

                    {numCurrentVoters > 0 && !info.isReversal && (
                        <Text className={"gold-text"} fontSize={"0.9em"} role={"status"}>
                            {numCurrentVoters} of {numRequiredVoters} votes to overturn
                        </Text>
                    )}
                </Box>

                {/* the scoreboard is already showing this while everyone's looking at the decision */}
                {(context.sessionState !== SessionState.ReadingClueDecision || Object.keys(context.sessionPlayers).length > MAX_COMPACT_SCOREBOARD_PLAYERS) && (
                    <Text className={`score-text score-change ${isCorrect ? "correct" : "incorrect"}`} fontSize={"1.1em"} whiteSpace={"nowrap"}>
                        {isCorrect ? "+" : ""}
                        {formatDollarValueString(isCorrect ? info.clueValue : -info.clueValue)}
                    </Text>
                )}

                {canVoteToReverseDecision && (
                    <Button
                        onClick={emitVoteToReverseDecision}
                        className={"secondary-button"}
                        flexShrink={0}
                        height={"2.75em"}
                        fontSize={"0.9em"}
                        aria-label={`Wrong call? Vote to overturn the ruling for ${name}`}
                    >
                        Wrong call?
                    </Button>
                )}
            </Flex>
        </Box>
    );
}
