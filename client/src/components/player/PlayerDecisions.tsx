import { Box, Button, Heading, useDisclosure } from "@chakra-ui/react";
import { getSortedSessionPlayers, SessionState, TriviaClueBonus, TriviaClueDecision } from "jparty-shared";

import ClueDecisionInfo from "./ClueDecisionInfo";
import PlayerSheet from "./PlayerSheet";
import FitScreen from "../common/FitScreen";
import { formatPlayerName } from "../../misc/client-utils";
import { useSession } from "../../session/session-context";

// any more than this wouldn't fit without making everything else tiny
const MAX_INLINE_DECISIONS = 2;

interface PlayerDecisionsProps {
    // for when there's something more important to look at
    collapsed?: boolean;
}

// how everyone's responses to the last clue were ruled, and the only chance to do something about it
export default function PlayerDecisions({ collapsed }: PlayerDecisionsProps) {
    const context = useSession();
    const { isOpen, onOpen, onClose } = useDisclosure();

    // the big screen gets to reveal it first
    const isWaiting = context.sessionState === SessionState.WaitingForClueDecision;

    const decidedPlayers = getSortedSessionPlayers(context.sessionPlayers).filter(([_, { clueDecisionInfo: info }]) => {
        // some of the final decisions have been revealed already while we're waiting for the rest of them
        return !!info && info.decision !== TriviaClueDecision.NeedsMoreDetail && (!isWaiting || info.clue.bonus === TriviaClueBonus.AllWager);
    });

    const [firstPlayer, ...otherPlayers] = decidedPlayers;

    // only the host can change anything once the game is over
    if (!firstPlayer || context.sessionState === SessionState.GameOver) {
        return null;
    }

    const decisions = decidedPlayers.map(([playerID, player]) => <ClueDecisionInfo key={player.clientID} playerID={playerID} />);

    if (!collapsed && decidedPlayers.length <= MAX_INLINE_DECISIONS) {
        return (
            <Box>
                <Heading as={"h2"} className={"section-label"}>
                    Answers
                </Heading>
                {decisions}
            </Box>
        );
    }

    const [firstPlayerID, { name: firstPlayerName }] = firstPlayer;
    const firstPlayerPossessive = firstPlayerID === context.ownPlayerID ? "your" : `${formatPlayerName(firstPlayerName)}'s`;

    return (
        <Box marginTop={"1em"}>
            <Button onClick={onOpen} className={"secondary-button"} width={"100%"}>
                {otherPlayers.length ? `See all ${decidedPlayers.length} answers` : `See ${firstPlayerPossessive} answer`}
            </Button>

            <PlayerSheet
                label={"Answers"}
                isOpen={isOpen}
                onClose={onClose}
                header={
                    <Heading as={"h2"} className={"title-text"} fontSize={"1.4em"}>
                        Answers
                    </Heading>
                }
            >
                <Box className={"player-sheet-body"}>
                    <FitScreen>{decisions}</FitScreen>
                </Box>
            </PlayerSheet>
        </Box>
    );
}
