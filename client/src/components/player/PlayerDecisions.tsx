import { Box, Button, Heading, useDisclosure } from "@chakra-ui/react";
import { getSortedSessionPlayers, HostSocket, SessionState, TriviaClueBonus, TriviaClueDecision } from "jparty-shared";
import { useEffect } from "react";

import ClueDecisionInfo from "./ClueDecisionInfo";
import PlayerClue from "./PlayerClue";
import PlayerSheet from "./PlayerSheet";
import FitScreen from "../common/FitScreen";
import { socket } from "../../misc/socket";
import { useClueView, useSession } from "../../session/session-context";

// any more than this wouldn't fit without making everything else tiny
const MAX_INLINE_DECISIONS = 2;

interface PlayerDecisionsProps {
    // only a small button, for when there's something more important to look at
    collapsed?: boolean;
}

// how everyone's responses to the last clue were ruled, and the only chance to do something about it
export default function PlayerDecisions({ collapsed }: PlayerDecisionsProps) {
    const context = useSession();
    const { triviaClue, isPlaying, isLastClue } = useClueView();
    const { isOpen, onOpen, onClose } = useDisclosure();

    // bots won't pick the next clue until we're done with this one
    const isReviewing = isOpen && !!collapsed && context.isSolo;

    useEffect(() => {
        if (!isReviewing) {
            return;
        }

        socket.emit(HostSocket.UpdateReviewingAnswer, true);
        return () => {
            socket.emit(HostSocket.UpdateReviewingAnswer, false);
        };
    }, [isReviewing]);

    // the big screen gets to reveal it first
    const isWaiting = context.sessionState === SessionState.WaitingForClueDecision;

    const decidedPlayers = getSortedSessionPlayers(context.sessionPlayers).filter(([_, { clueDecisionInfo: info }]) => {
        // it's too late to do anything about the last clue once there's a new one
        if (isPlaying && info?.clue.id !== triviaClue?.id) {
            return false;
        }

        // some of the final decisions have been revealed already while we're waiting for the rest of them
        return !!info && info.decision !== TriviaClueDecision.NeedsMoreDetail && (!isWaiting || info.clue.bonus === TriviaClueBonus.AllWager);
    });

    // only the host can change anything once the game is over
    if ((!decidedPlayers.length && !(collapsed && isLastClue && !context.hasBigScreen)) || context.sessionState === SessionState.GameOver) {
        return null;
    }

    const decisions = decidedPlayers.map(([playerID, player]) => <ClueDecisionInfo key={player.clientID} playerID={playerID} alwaysShowChange={!!collapsed} />);

    // nobody would know that there's a vote going on if it was only behind the button
    const { appeal } = context;
    const vote = collapsed && !context.hasBigScreen && appeal && !appeal.isOverturned && appeal.numVotes > 0;

    if (!collapsed && decidedPlayers.length <= MAX_INLINE_DECISIONS) {
        return <Box>{decisions}</Box>;
    }

    return (
        <>
            <Button onClick={onOpen} className={"secondary-button"} flexShrink={0}>
                {vote
                    ? `Wrong call? ${appeal.numVotes} of ${appeal.numVotesNeeded} votes`
                    : collapsed
                      ? "Last answer"
                      : `See all ${decidedPlayers.length} answers`}
            </Button>

            <PlayerSheet
                label={"Answers"}
                isOpen={isOpen}
                onClose={onClose}
                header={
                    <Heading as={"h2"} className={"title-text"} fontSize={"1.4em"}>
                        {collapsed ? "Last answer" : "Answers"}
                    </Heading>
                }
            >
                <Box className={"player-sheet-body"}>
                    <FitScreen>
                        {collapsed && <PlayerClue />}
                        {decisions}
                    </FitScreen>
                </Box>
            </PlayerSheet>
        </>
    );
}
