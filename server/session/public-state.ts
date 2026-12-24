import { createHash } from "node:crypto";
import {
    FinalRevealStage,
    type Player,
    type PlayerResponses,
    PlayerResponseType,
    PlayerState,
    type Serialized,
    SessionState,
    type SocketID,
    TriviaClueBonus,
    type TriviaClueDecisionInfo,
    TriviaRound
} from "jparty-shared";

import type { Session } from "./session.js";

// clients only need part of what the server knows, and anything that we send to a client can be seen by whoever is using it.
// this is where we decide what they're allowed to see

const publicClientIDs = new Map<string, string>();

// a client ID is how a client proves who they are when they reconnect, so nobody else should ever see it. a hash still works as a unique label
function getPublicClientID(clientID: string) {
    let publicClientID = publicClientIDs.get(clientID);

    if (!publicClientID) {
        // these are cheap to recreate, just don't let them pile up forever
        if (publicClientIDs.size > 10000) {
            publicClientIDs.clear();
        }

        publicClientID = createHash("sha256").update(clientID).digest("hex").slice(0, 16);
        publicClientIDs.set(clientID, publicClientID);
    }

    return publicClientID;
}

// when everyone is responding at once, their responses are a secret until the decisions are revealed
export function shouldHideResponses(session: Session) {
    // the final clue is revealed one player at a time
    if (session.getCurrentClue()?.bonus === TriviaClueBonus.AllWager) {
        return session.state <= SessionState.ReadingClueDecision;
    }

    return !!session.getCurrentClue()?.isAllPlayClue() && session.state < SessionState.ReadingClueDecision;
}

function getPublicResponses(player: Player): PlayerResponses {
    return {
        [PlayerResponseType.Clue]: player.finalRevealStage >= FinalRevealStage.Response ? player.responses[PlayerResponseType.Clue] : "",
        [PlayerResponseType.Wager]: player.finalRevealStage >= FinalRevealStage.Wager ? player.responses[PlayerResponseType.Wager] : 0
    };
}

// this player already responded, but there might be other players who haven't yet. so this describes the clue without giving away its answer,
// or the client IDs of whoever got it right
function getPublicClueDecisionInfo(info: TriviaClueDecisionInfo): Serialized<TriviaClueDecisionInfo> {
    const { id, question, value, difficulty, year, bonus, completed } = info.clue;
    return { ...info, clue: { id, question, answer: "", value, difficulty, year, bonus, completed } };
}

// optionally specify a viewer, who's allowed to see their own response
export function getPublicPlayers(session: Session, viewerID?: SocketID) {
    const publicPlayers: Record<SocketID, Serialized<Player>> = {};

    const hideResponses = shouldHideResponses(session);

    for (const [playerID, player] of Object.entries(session.players)) {
        const hideResponse = hideResponses && playerID !== viewerID;

        publicPlayers[playerID] = {
            ...player,
            clientID: getPublicClientID(player.clientID),
            signatureImageBase64: "",
            signatureCanvasPath: [],
            responses: hideResponse ? getPublicResponses(player) : player.responses,
            clueDecisionInfo: player.clueDecisionInfo && getPublicClueDecisionInfo(player.clueDecisionInfo),
            previousClueDecisionInfo: player.previousClueDecisionInfo && getPublicClueDecisionInfo(player.previousClueDecisionInfo),

            // wager limits are only relevant to the player who's wagering
            maxWager: player.state === PlayerState.PromptWager ? player.maxWager : 0
        };
    }

    return publicPlayers;
}

// the only clue that anyone needs the details of is the one that's being played right now. for a wager, that's not until the wagers are in
function areClueDetailsVisible(state: SessionState) {
    return state >= SessionState.ReadingClue && state !== SessionState.WagerResponse && state !== SessionState.GameOver;
}

export function getPublicRound(session: Session, isHost: boolean) {
    const round = session.getCurrentRound();
    if (!round) {
        return undefined;
    }

    const publicRound = TriviaRound.clone(round);
    const currentClueID = session.getCurrentClue()?.id;

    for (const category of publicRound.categories) {
        for (const clue of category.clues) {
            const isCurrentClue = clue.completed && clue.id === currentClueID;
            const showDetails = isCurrentClue && areClueDetailsVisible(session.state);

            delete clue.correctClientIDs;

            if (!clue.completed) {
                clue.bonus = TriviaClueBonus.None;
            }

            if (!showDetails) {
                clue.question = "";
            }

            // the host displays the correct answer. players never need it, unless their phone is all there is. in that case, it isn't sent until
            // everyone gets to see it
            if (!showDetails || !isHost || (!session.hasBigScreen && !session.isAnswerRevealed)) {
                clue.answer = "";
            }
        }
    }

    return publicRound;
}
