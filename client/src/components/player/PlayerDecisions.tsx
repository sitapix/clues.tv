import { Box, Button, Heading, useDisclosure } from "@chakra-ui/react";
import { getSortedSessionPlayerIDs, SessionState, TriviaClueBonus, TriviaClueDecision } from "jparty-shared";
import { useContext } from "react";

import ClueDecisionInfo from "./ClueDecisionInfo";
import PlayerSheet from "./PlayerSheet";
import FitScreen from "../common/FitScreen";
import { LayoutContext } from "../common/Layout";
import { formatPlayerName } from "../../misc/client-utils";
import { socket } from "../../misc/socket";

// any more than this wouldn't fit without making everything else tiny
const MAX_INLINE_DECISIONS = 2;

interface PlayerDecisionsProps {
    // for when there's something more important to look at
    collapsed?: boolean
}

// how everyone's responses to the last clue were ruled, and the only chance to do something about it
export default function PlayerDecisions({ collapsed }: PlayerDecisionsProps) {
    const context = useContext(LayoutContext);
    const { isOpen, onOpen, onClose } = useDisclosure();

    // the big screen gets to reveal it first
    const isWaiting = context.sessionState === SessionState.WaitingForClueDecision;

    const decidedPlayerIDs = getSortedSessionPlayerIDs(context.sessionPlayers).filter(playerID => {
        const info = context.sessionPlayers[playerID].clueDecisionInfo;
        
        // some of the final decisions have been revealed already while we're waiting for the rest of them
        return !!info && (info.decision !== TriviaClueDecision.NeedsMoreDetail) && (!isWaiting || (info.clue.bonus === TriviaClueBonus.AllWager));
    });

    if (!decidedPlayerIDs.length) {
        return null;
    }

    const decisions = decidedPlayerIDs.map(playerID => <ClueDecisionInfo key={context.sessionPlayers[playerID].clientID} playerID={playerID} />);

    if (!collapsed && (decidedPlayerIDs.length <= MAX_INLINE_DECISIONS)) {
        return (
            <Box>
                <Heading as={"h2"} className={"section-label"}>Answers</Heading>
                {decisions}
            </Box>
        );
    }

    return (
        <Box marginTop={"1em"}>
            <Button onClick={onOpen} className={"secondary-button"} width={"100%"}>
                {(decidedPlayerIDs.length === 1) ? `See ${(decidedPlayerIDs[0] === socket.id) ? "your" : `${formatPlayerName(context.sessionPlayers[decidedPlayerIDs[0]].name)}'s`} answer` : `See all ${decidedPlayerIDs.length} answers`}
            </Button>

            <PlayerSheet label={"Answers"} isOpen={isOpen} onClose={onClose} header={<Heading as={"h2"} className={"title-text"} fontSize={"1.4em"}>Answers</Heading>}>
                <Box className={"player-sheet-body"}>
                    <FitScreen>{decisions}</FitScreen>
                </Box>
            </PlayerSheet>
        </Box>
    );
}
