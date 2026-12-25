import { Box, Button, Flex, Text } from "@chakra-ui/react";
import {
    canReverseDecision,
    getNumRequiredReversalVotes,
    getNumReversalVoters,
    PlayerSocket,
    SessionState,
    type SocketID,
    TriviaClueBonus,
    TriviaClueDecision
} from "clues-shared";
import { FaCheck, FaTimes } from "react-icons/fa";

import { MAX_SCORE_TILES } from "./PlayerScoreTiles";
import ScoreChange from "./ScoreChange";
import { formatPlayerName } from "../../misc/client-utils";
import { socket } from "../../misc/socket";
import { useSession } from "../../session/session-context";

interface ClueDecisionInfoProps {
    playerID: SocketID;
    // the score tiles aren't on screen
    alwaysShowChange?: boolean;
}

export default function ClueDecisionInfo({ playerID, alwaysShowChange }: ClueDecisionInfoProps) {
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
    const isOwnDecision = playerID === context.ownPlayerID;
    const name = formatPlayerName(player.name);
    const RulingIcon = isCorrect ? FaCheck : FaTimes;

    // the status already says it while it's being revealed. after that, everyone's score is already right underneath this, except for when there are too many of them. final wagers are only there for a moment
    const isChangeInStatus = context.sessionState === SessionState.ReadingClueDecision && playerID === context.spotlightResponderID;
    const showChange =
        !isChangeInStatus &&
        info.clueValue !== 0 &&
        (alwaysShowChange || Object.keys(context.sessionPlayers).length > MAX_SCORE_TILES + 1 || info.clue.bonus === TriviaClueBonus.AllWager);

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
                <Box className={`score-change ${isCorrect ? "correct" : "incorrect"}`} flexShrink={0} fontSize={"var(--text-large)"}>
                    <RulingIcon aria-label={isCorrect ? "Right" : "Wrong"} />
                </Box>

                <Box flex={1} minWidth={0} textAlign={"left"} lineHeight={1.25}>
                    <Text className={"muted-text"}>
                        {isOwnDecision ? "You" : name} {info.response ? "said" : "didn't answer"}
                        {info.isReversal && <span className={"gold-text"}> (overturned)</span>}
                        {showChange && (
                            <>
                                {" "}
                                <ScoreChange change={isCorrect ? info.clueValue : -info.clueValue} />
                            </>
                        )}
                    </Text>
                    {info.response && (
                        <Text fontWeight={"bold"} overflowWrap={"anywhere"}>
                            "{info.response}"
                        </Text>
                    )}

                    {numCurrentVoters > 0 && !info.isReversal && (
                        <Text className={"gold-text"} fontSize={"var(--text-small)"} role={"status"}>
                            {numCurrentVoters} of {numRequiredVoters} votes to overturn
                        </Text>
                    )}
                </Box>

                {canVoteToReverseDecision && (
                    <Button
                        onClick={emitVoteToReverseDecision}
                        className={"secondary-button"}
                        flexShrink={0}
                        aria-label={`Wrong call? Vote to overturn the ruling for ${isOwnDecision ? "you" : name}`}
                    >
                        Wrong call?
                    </Button>
                )}
            </Flex>
        </Box>
    );
}
