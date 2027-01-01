import { type Player, PlayerResponseType, TriviaClueDecision } from "clues-shared";

import type { PlayerStatusInfo } from "./PlayerStatus";
import { formatPlayerName } from "../../misc/client-utils";

// someone could be looking at either their buzzer or a message while another player answers, and they shouldn't be able to tell the difference

export function getAnsweringStatus(responder: Player, hasBigScreen: boolean, verb = "is answering"): PlayerStatusInfo {
    return {
        title: `${formatPlayerName(responder.name)} ${verb}`,
        player: responder,
        // the big screen already shows this one
        answer: hasBigScreen ? undefined : responder.responses[PlayerResponseType.Clue],
        isTyping: true
    };
}

export function getJudgingStatus(responder: Player, hasBigScreen: boolean): PlayerStatusInfo {
    return {
        title: `Is ${formatPlayerName(responder.name)} right?`,
        player: responder,
        answer: (!hasBigScreen && responder.responses[PlayerResponseType.Clue]) || undefined
    };
}

// someone else already voted, so nobody should have to go looking for what it's about. the clue and its answer are still right above this
export function getVoteStatus(responder: Player, isOwn: boolean): PlayerStatusInfo {
    const info = responder.clueDecisionInfo;
    const opposite = info?.decision === TriviaClueDecision.Correct ? "wrong" : "right";

    return {
        title: `${isOwn ? "Were you" : `Was ${formatPlayerName(responder.name)}`} ${opposite}?`,
        player: responder,
        answer: info?.response
    };
}

export function getRuledStatus(responder: Player, isCorrect: boolean, clueValue: number): PlayerStatusInfo {
    return {
        title: `${formatPlayerName(responder.name)} ${isCorrect ? "got it!" : "missed it"}`,
        player: responder,
        change: isCorrect ? clueValue : -clueValue,
        tone: "neutral"
    };
}
