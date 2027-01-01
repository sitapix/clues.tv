import { Button, Text } from "@chakra-ui/react";
import { canReverseDecision, getNumRequiredReversalVotes, getNumReversalVoters, PlayerSocket, type SocketID, TriviaClueDecision } from "clues-shared";

import { formatPlayerName } from "../../misc/client-utils";
import { socket } from "../../misc/socket";
import { useSession } from "../../session/session-context";

interface RulingVoteProps {
    playerID: SocketID;
    // everything around this is about someone else, or about nobody at all
    showName?: boolean;
    // the only thing on screen that says how the vote is going
    showVotes?: boolean;
    // there's already a vote, and it's the one thing on screen for this player to do
    isAsked?: boolean;
}

// what someone would say out loud if they didn't agree with a ruling. it takes most of the room to change it
export default function RulingVote({ playerID, showName, showVotes, isAsked }: RulingVoteProps) {
    const { sessionPlayers, ownPlayerID } = useSession();

    const player = sessionPlayers[playerID];
    const info = player?.clueDecisionInfo;
    if (!info) {
        return null;
    }

    const isCorrect = info.decision === TriviaClueDecision.Correct;
    const isOwn = playerID === ownPlayerID;

    const numVotes = info.reversalVoterIDs.filter(voterID => sessionPlayers[voterID]?.connected).length;
    const votes = `${numVotes} of ${getNumRequiredReversalVotes(getNumReversalVoters(sessionPlayers))} votes`;

    if (info.isReversal || info.reversalVoterIDs.includes(ownPlayerID)) {
        return (
            showVotes && (
                <Text className={"player-status-note gold-text"} role={"status"}>
                    {info.isReversal ? "Overturned" : `${votes} to overturn`}
                </Text>
            )
        );
    }

    // nobody argues with their own money. with only two players it takes both of them to agree though, so they can still join in once there's a vote
    if (!canReverseDecision(info) || (showVotes && isOwn && isCorrect && !numVotes)) {
        return null;
    }

    const name = formatPlayerName(player.name);
    const label = isOwn
        ? `I was ${isCorrect ? "wrong" : "right"}`
        : showName
          ? `${name} was ${isCorrect ? "wrong" : "right"}`
          : isCorrect
            ? "That's not right"
            : "They were right";

    return (
        <Button
            onClick={() => socket.emit(PlayerSocket.VoteToReverseDecision, playerID)}
            className={`${isAsked ? "primary-button" : "secondary-button"} ruling-vote-button`}
            flexShrink={0}
            aria-label={`${label}. Vote to overturn the ruling for ${isOwn ? "you" : name}${numVotes ? `, ${votes} so far` : ""}`}
        >
            {label}
            {showVotes && numVotes > 0 && ` (${votes})`}
        </Button>
    );
}
