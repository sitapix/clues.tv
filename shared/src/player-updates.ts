import { Player, type SocketID } from "./session-constants";
import type { TriviaClue, TriviaClueDecisionInfo } from "./trivia-game";
import type { Serialized } from "./utils";

type FullPlayer = Serialized<Player>;
type FullInfo = Serialized<TriviaClueDecisionInfo>;

// which one of the update's clues this is about
type SmallInfo = Omit<FullInfo, "clue"> & { clue: number };

type SmallPlayer = Partial<Omit<FullPlayer, "clueDecisionInfo" | "previousClueDecisionInfo">> & {
    clueDecisionInfo?: SmallInfo | undefined;
    previousClueDecisionInfo?: SmallInfo | undefined;
};

// everyone gets one of these several times per clue, so it has to be small enough to make it through bad wifi in one piece
export interface PlayersUpdate {
    players: Record<SocketID, SmallPlayer>;
    clues: Serialized<TriviaClue>[];
}

// if one of these changes, so does what an update means. raise SOCKET_PROTOCOL_VERSION, because older tabs still have the old ones
const getDefaults = (): FullPlayer => new Player("", "");

const isSame = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

// most of a player is usually the same as when they joined, and most players just answered the same clue. so leave out whatever the other side already knows
export function packPlayers(players: Record<SocketID, FullPlayer>): PlayersUpdate {
    const defaults = getDefaults();
    const clues: PlayersUpdate["clues"] = [];

    const packInfo = (info: FullInfo | undefined): SmallInfo | undefined => {
        if (!info) {
            return undefined;
        }

        let clue = clues.findIndex(other => isSame(other, info.clue));
        if (clue === -1) {
            clue = clues.push(info.clue) - 1;
        }

        return { ...info, clue };
    };

    const packPlayer = ({ clueDecisionInfo, previousClueDecisionInfo, ...player }: FullPlayer): SmallPlayer => {
        const changes = Object.entries(player).filter(([key, value]) => !isSame(value, defaults[key as keyof FullPlayer]));
        const small: SmallPlayer = Object.fromEntries(changes);

        if (clueDecisionInfo) {
            small.clueDecisionInfo = packInfo(clueDecisionInfo);
        }
        if (previousClueDecisionInfo) {
            small.previousClueDecisionInfo = packInfo(previousClueDecisionInfo);
        }

        return small;
    };

    return { players: Object.fromEntries(Object.entries(players).map(([playerID, player]) => [playerID, packPlayer(player)])), clues };
}

export function unpackPlayers({ players, clues }: PlayersUpdate): Record<SocketID, FullPlayer> {
    const unpackInfo = (info: SmallInfo | undefined): FullInfo | undefined => {
        const clue = info && clues[info.clue];
        return clue && { ...info, clue };
    };

    const unpackPlayer = ({ clueDecisionInfo, previousClueDecisionInfo, ...player }: SmallPlayer): FullPlayer => ({
        ...getDefaults(),
        ...player,
        clueDecisionInfo: unpackInfo(clueDecisionInfo),
        previousClueDecisionInfo: unpackInfo(previousClueDecisionInfo)
    });

    return Object.fromEntries(Object.entries(players).map(([playerID, player]) => [playerID, unpackPlayer(player)]));
}
