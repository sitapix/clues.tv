import { Stack } from "@chakra-ui/react";
import { getSortedSessionPlayerIDs, SessionState, TriviaClueDecision } from "jparty-shared";
import { useContext } from "react";

import ClueDecisionInfo from "./ClueDecisionInfo";
import { LayoutContext } from "../common/Layout";

// how everyone's responses to the last clue were ruled, and the only chance to do something about it
export default function PlayerDecisions() {
    const context = useContext(LayoutContext);

    // the big screen gets to reveal it first
    if (context.sessionState === SessionState.WaitingForClueDecision) {
        return null;
    }

    const decidedPlayerIDs = getSortedSessionPlayerIDs(context.sessionPlayers).filter(playerID => {
        const info = context.sessionPlayers[playerID].clueDecisionInfo;
        return !!info && (info.decision !== TriviaClueDecision.NeedsMoreDetail);
    });

    if (!decidedPlayerIDs.length) {
        return null;
    }

    return (
        <Stack direction={"column"} gap={0} marginTop={"0.5em"}>
            {decidedPlayerIDs.map(playerID => <ClueDecisionInfo key={context.sessionPlayers[playerID].clientID} playerID={playerID} />)}
        </Stack>
    );
}
