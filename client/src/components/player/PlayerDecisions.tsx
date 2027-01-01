import { Box, Button, Heading, useDisclosure } from "@chakra-ui/react";
import {
    canReverseDecision,
    getNumRequiredReversalVotes,
    getNumReversalVoters,
    getSortedSessionPlayers,
    HostSocket,
    PlayerState,
    SessionState,
    TriviaClueDecision
} from "clues-shared";
import { useEffect } from "react";

import ClueDecisionInfo from "./ClueDecisionInfo";
import PlayerClue from "./PlayerClue";
import PlayerSheet from "./PlayerSheet";
import RulingVote from "./RulingVote";
import FitScreen from "../common/FitScreen";
import { socket } from "../../misc/socket";
import { useClueView, useSession } from "../../session/session-context";

// a long list of answers takes longer to read than the game waits for. so if they're still open when the board comes back, they stay open
let openClueID: number | string | undefined;

interface PlayerDecisionsProps {
    // the board is on screen, so the clue has to be behind the button as well
    collapsed?: boolean;
}

// how everyone's responses to the last clue were ruled, and the only chance to do something about it
export default function PlayerDecisions({ collapsed }: PlayerDecisionsProps) {
    const context = useSession();
    const { triviaClue, isPlaying, isLastClue } = useClueView();

    const clueID = getSortedSessionPlayers(context.sessionPlayers).find(([_, player]) => player.clueDecisionInfo)?.[1].clueDecisionInfo?.clue.id;
    const isPicking = context.sessionPlayers[context.ownPlayerID]?.state === PlayerState.PromptClueSelection;

    const { isOpen, onOpen, onClose } = useDisclosure({
        // everyone's waiting on whoever is picking, so that can't be hidden behind anything
        defaultIsOpen: !!collapsed && !isPicking && clueID !== undefined && clueID === openClueID,
        onOpen: () => {
            openClueID = clueID;
        },
        onClose: () => {
            openClueID = undefined;
        }
    });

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

    const decidedPlayers = getSortedSessionPlayers(context.sessionPlayers).filter(([_, { clueDecisionInfo: info }]) => {
        // it's too late to do anything about the last clue once there's a new one
        if (isPlaying && info?.clue.id !== triviaClue?.id) {
            return false;
        }

        return !!info && info.decision !== TriviaClueDecision.NeedsMoreDetail;
    });

    // the big screen gets to reveal it first, and only the host can change anything once the game is over.
    // while someone's answering, anything about an earlier answer would look like it's about theirs
    const isHidden =
        context.sessionState === SessionState.ClueResponse ||
        context.sessionState === SessionState.WaitingForClueDecision ||
        context.sessionState === SessionState.GameOver;

    if (isHidden || (!decidedPlayers.length && !(collapsed && isLastClue))) {
        return null;
    }

    const decisions = decidedPlayers.map(([playerID, player]) => <ClueDecisionInfo key={player.clientID} playerID={playerID} alwaysShowChange={!!collapsed} />);

    // nobody would know that there's a vote going on if it was only behind the button. once they've voted, there's nothing left for them to do
    const [topVote] = decidedPlayers
        .filter(([_, { clueDecisionInfo: info }]) => info && canReverseDecision(info) && !info.reversalVoterIDs.includes(context.ownPlayerID))
        .map(([_, { clueDecisionInfo: info }]) => info?.reversalVoterIDs.filter(voterID => context.sessionPlayers[voterID]?.connected).length ?? 0)
        .sort((a, b) => b - a);
    const numVotesNeeded = getNumRequiredReversalVotes(getNumReversalVoters(context.sessionPlayers));

    // what they said was just on screen, so all that's left is whether everyone agrees with the ruling
    const [onlyDecision] = decidedPlayers;
    if (onlyDecision && isPlaying && decidedPlayers.length === 1) {
        const [playerID] = onlyDecision;
        return <RulingVote playerID={playerID} showName={playerID !== context.spotlightResponderID} showVotes />;
    }

    return (
        <>
            <Button onClick={onOpen} className={"secondary-button"} flexShrink={0}>
                {topVote ? `Overturn it? ${topVote} of ${numVotesNeeded} votes` : isPlaying ? `See all ${decidedPlayers.length} answers` : "Last answer"}
            </Button>

            <PlayerSheet
                label={"Answers"}
                isOpen={isOpen}
                onClose={onClose}
                header={
                    <Heading as={"h2"} className={"title-text"} fontSize={"var(--text-title)"}>
                        {isPlaying ? "Answers" : "Last answer"}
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
