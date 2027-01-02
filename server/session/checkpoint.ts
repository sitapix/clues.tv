import {
    type BotLevel,
    Host,
    PauseReason,
    Player,
    type PlayerResponses,
    type Serialized,
    SessionState,
    type SocketID,
    TriviaClueBonus,
    type TriviaClueDecision,
    TriviaClueDecisionInfo,
    TriviaGame,
    TriviaGameSettings,
    type TriviaGameSettingsPreset,
    type VoiceType
} from "clues-shared";

import type { Audience } from "./audience.js";
import { GameFlow } from "./game-flow.js";
import { getRuling, restoreRuling } from "./rulings.js";
import { Session } from "./session.js";

// a game is played entirely in memory, and a checkpoint is what's left of it if the server restarts. there's one for each clue.
//
// a clue that's still being played doesn't count: it's as if nobody ever picked it, so whoever did gets to pick again. that way we never have to save
// what everyone's in the middle of doing. socket IDs don't survive a restart either, so everyone goes by their client ID

export const CHECKPOINT_VERSION = 3;

interface SavedCell {
    roundIndex: number;
    categoryIndex: number;
    clueIndex: number;
}

interface PlayedCell extends SavedCell {
    correctClientIDs: string[];
}

interface SavedRuling {
    info: Serialized<TriviaClueDecisionInfo>;
    cell: SavedCell;
    stake: number;
    scoreChange: number;
}

interface SavedPlayer {
    clientID: string;
    name: string;
    botLevel: BotLevel | undefined;
    score: number;
    tossupWeight: number;
    removed: boolean;
    queuedForDeletion: boolean;
    responses: PlayerResponses | undefined;
    ruling: SavedRuling | undefined;
    previousRuling: SavedRuling | undefined;
}

export interface Checkpoint {
    version: number;
    name: string;
    state: typeof SessionState.Lobby | typeof SessionState.PromptClueSelection | typeof SessionState.GameOver;
    gameOverTimeMs: number;
    isSolo: boolean;
    isPhonesOnly: boolean;
    isPaused: boolean;
    creatorClientID: string;
    hostClientIDs: string[];
    removedClientIDs: string[];
    players: SavedPlayer[];
    voiceType: VoiceType;
    voiceSpeed: number;
    preset: TriviaGameSettingsPreset;
    settings: Serialized<TriviaGameSettings>;
    playedCategoryIDs: number[];
    gameStarterClientID: string | undefined;
    clueSelectorClientID: string | undefined;
    previousClueSelectorClientID: string;
    // did we already decide whose turn it is?
    isSelecting: boolean;
    isQuiet: boolean;
    roundIndex: number;
    categoryIndex: number;
    clueIndex: number;
    wagerBonusCount: number;
    playedCells: PlayedCell[];
    pendingRulings: { clientID: string; decision: TriviaClueDecision }[];
}

// the board never changes once it's been rolled, and it's by far the biggest part of a game. so it's saved separately
export function getBoard({ session }: GameFlow): TriviaGame | undefined {
    return session.triviaGame ?? session.preparation.rolledGame;
}

function getCells(game: TriviaGame | undefined) {
    return (game?.rounds ?? []).flatMap((round, roundIndex) =>
        round.categories.flatMap((category, categoryIndex) =>
            category.clues.map((clue, clueIndex) => ({ clue, cell: { roundIndex, categoryIndex, clueIndex } }))
        )
    );
}

const getClue = (game: TriviaGame | undefined, { roundIndex, categoryIndex, clueIndex }: SavedCell) =>
    game?.rounds[roundIndex]?.categories[categoryIndex]?.clues[clueIndex];

export function createCheckpoint(game: GameFlow): Checkpoint {
    const { session, clue: clueFlow } = game;
    const { triviaGame, preparation, players, hosts } = session;

    const liveClue = session.isClueLive ? session.getCurrentClue() : undefined;
    const cells = getCells(triviaGame);
    const getClientID = (socketID: SocketID) => players[socketID]?.clientID;

    const saveRuling = (info: TriviaClueDecisionInfo | undefined): SavedRuling | undefined => {
        const ruling = info && getRuling(info);
        const cell = cells.find(({ clue }) => clue === ruling?.clue)?.cell;

        if (!ruling || !cell) {
            return undefined;
        }

        const reversalVoterIDs = info.reversalVoterIDs.map(getClientID).filter(clientID => clientID !== undefined);
        return { info: { ...TriviaClueDecisionInfo.clone(info), reversalVoterIDs }, cell, stake: ruling.stake, scoreChange: ruling.scoreChange };
    };

    const savePlayer = (player: Player): SavedPlayer => {
        const ruling = player.clueDecisionInfo && getRuling(player.clueDecisionInfo);
        const isLiveRuling = !!liveClue && ruling?.clue === liveClue;

        return {
            clientID: player.clientID,
            name: player.name,
            botLevel: player.botLevel,
            score: player.score - (isLiveRuling ? ruling.scoreChange : 0),
            tossupWeight: player.tossupWeight,
            removed: player.removed,
            queuedForDeletion: player.queuedForDeletion,
            // these only matter if they still have to be ruled on. a ruling already knows what it was about
            responses: clueFlow.pendingRulings.some(({ responder }) => responder === player) ? { ...player.responses } : undefined,
            ruling: isLiveRuling ? undefined : saveRuling(player.clueDecisionInfo),
            previousRuling: saveRuling(player.previousClueDecisionInfo)
        };
    };

    return {
        version: CHECKPOINT_VERSION,
        name: session.name,
        state: session.isGameInProgress
            ? SessionState.PromptClueSelection
            : session.state === SessionState.GameOver
              ? SessionState.GameOver
              : SessionState.Lobby,
        gameOverTimeMs: session.gameOverTimeMs,
        isSolo: session.isSolo,
        isPhonesOnly: session.isPhonesOnly,
        isPaused: session.pauseReasons.has(PauseReason.Manual),
        creatorClientID: hosts[session.creatorSocketID]?.clientID ?? "",
        hostClientIDs: Object.values(hosts).map(host => host.clientID),
        removedClientIDs: [...session.removedClientIDs],
        players: Object.values(players).map(savePlayer),
        voiceType: session.voiceType,
        voiceSpeed: session.voiceSpeed,
        preset: preparation.preset,
        settings: TriviaGameSettings.clone(preparation.settings),
        playedCategoryIDs: preparation.playedCategories,
        gameStarterClientID: getClientID(session.gameStarterID),
        clueSelectorClientID: getClientID(session.clueSelectorID),
        previousClueSelectorClientID: session.previousClueSelectorClientID,
        isSelecting: game.isSelecting,
        isQuiet: game.isWaitingQuietly,
        roundIndex: session.roundIndex,
        categoryIndex: session.categoryIndex,
        clueIndex: session.clueIndex,
        wagerBonusCount: session.wagerBonusCount - (liveClue?.bonus === TriviaClueBonus.Wager ? 1 : 0),
        playedCells: cells
            .filter(({ clue }) => clue.completed && clue !== liveClue)
            .map(({ clue, cell }) => ({ ...cell, correctClientIDs: [...(clue.correctClientIDs ?? [])] })),
        pendingRulings: clueFlow.pendingRulings.map(({ responder, decision }) => ({ clientID: responder.clientID, decision }))
    };
}

function restorePlayedCells(game: TriviaGame, playedCells: PlayedCell[]) {
    // the board might've been saved after some of it was played
    for (const round of game.rounds) {
        round.completed = false;

        for (const category of round.categories) {
            category.completed = false;
            category.clues.forEach(clue => {
                clue.completed = false;
                delete clue.correctClientIDs;
            });
        }
    }

    for (const cell of playedCells) {
        game.rounds[cell.roundIndex]?.setClueCompleted(cell.categoryIndex, cell.clueIndex);

        const clue = getClue(game, cell);
        if (!clue || !Array.isArray(cell.correctClientIDs)) {
            throw new Error("invalid played cell");
        }
        clue.correctClientIDs = [...cell.correctClientIDs];
    }
}

// a browser can be the big screen in one tab and a player in another
export function seatKey(clientID: string, isHost: boolean) {
    return (isHost ? "host:" : "player:") + clientID;
}

// connectedClients is everyone whose connection outlived the game: the server is allowed to forget about a game while nothing's happening in it
export function restoreGame(
    checkpoint: Checkpoint,
    savedBoard: Serialized<TriviaGame> | undefined,
    connectedClients: ReadonlyMap<string, SocketID>,
    audience: Audience,
    beforeResume?: (game: GameFlow) => void
) {
    if (checkpoint.version !== CHECKPOINT_VERSION) {
        throw new Error(`can't read a checkpoint with version ${checkpoint.version}`);
    }

    // anyone who isn't here still needs an ID of their own until they are
    const socketIDs = new Map<string, SocketID>();
    const getSocketID = (clientID: string, isHost = false) => {
        // solo and phones-only players deliberately share a connection with their host
        const key = seatKey(clientID, isHost && !checkpoint.isSolo && !checkpoint.isPhonesOnly);
        const socketID = socketIDs.get(key) ?? connectedClients.get(key) ?? `disconnected-${socketIDs.size}`;
        socketIDs.set(key, socketID);
        return socketID;
    };

    const board = savedBoard && TriviaGame.clone(savedBoard);
    if (board) {
        restorePlayedCells(board, checkpoint.playedCells);
    }

    const session = new Session(checkpoint.name, getSocketID(checkpoint.creatorClientID, true), checkpoint.creatorClientID);

    // the creator can leave a phones-only game while everyone else is offline. the first one back takes over
    if (!checkpoint.creatorClientID) {
        delete session.hosts[session.creatorSocketID];
    }
    for (const clientID of checkpoint.hostClientIDs) {
        const host = new Host(clientID);
        host.connected = connectedClients.has(seatKey(clientID, !checkpoint.isSolo && !checkpoint.isPhonesOnly));
        session.hosts[getSocketID(clientID, true)] = host;
    }

    const restoreInfo = (saved: SavedRuling | undefined) => {
        const clue = saved && getClue(board, saved.cell);
        if (!saved) {
            return undefined;
        }
        if (!clue || !Number.isFinite(saved.scoreChange) || !Number.isFinite(saved.stake)) {
            throw new Error("invalid saved ruling");
        }

        const info = TriviaClueDecisionInfo.clone(saved.info);
        info.reversalVoterIDs = info.reversalVoterIDs.map(id => getSocketID(id));
        restoreRuling(info, { clue, stake: saved.stake, scoreChange: saved.scoreChange });
        return info;
    };

    for (const { ruling, previousRuling, responses, ...saved } of checkpoint.players) {
        const player = Object.assign(new Player(saved.clientID, saved.name, saved.botLevel), saved, responses && { responses: { ...responses } });
        player.connected = !player.removed && (!!player.botLevel || connectedClients.has(seatKey(player.clientID, false)));
        player.clueDecisionInfo = restoreInfo(ruling);
        player.previousClueDecisionInfo = restoreInfo(previousRuling);
        session.players[getSocketID(player.clientID)] = player;
    }

    checkpoint.removedClientIDs.forEach(clientID => session.removedClientIDs.add(clientID));

    session.state = checkpoint.state;
    session.gameOverTimeMs = checkpoint.gameOverTimeMs;
    session.isSolo = checkpoint.isSolo;
    session.isPhonesOnly = checkpoint.isPhonesOnly;
    session.voiceType = checkpoint.voiceType;
    session.voiceSpeed = checkpoint.voiceSpeed;
    session.gameStarterID = checkpoint.gameStarterClientID ? getSocketID(checkpoint.gameStarterClientID) : "";
    session.clueSelectorID = checkpoint.clueSelectorClientID ? getSocketID(checkpoint.clueSelectorClientID) : "";
    session.previousClueSelectorClientID = checkpoint.previousClueSelectorClientID;
    session.roundIndex = checkpoint.roundIndex;
    session.categoryIndex = checkpoint.categoryIndex;
    session.clueIndex = checkpoint.clueIndex;
    session.wagerBonusCount = checkpoint.wagerBonusCount;

    const isLobby = checkpoint.state === SessionState.Lobby;
    session.preparation.restore(checkpoint.preset, TriviaGameSettings.clone(checkpoint.settings), checkpoint.playedCategoryIDs, isLobby ? board : undefined);
    session.triviaGame = isLobby ? undefined : board;
    session.promptGameStarter();

    const game = new GameFlow(session, audience);

    // a roster change can save again before the big screen comes back
    game.clue.pendingRulings = checkpoint.pendingRulings.map(({ clientID, decision }) => {
        const responder = session.players[getSocketID(clientID)];
        if (!responder) {
            throw new Error("missing responder");
        }
        return { responder, decision };
    });

    beforeResume?.(game);
    if (session.isGameInProgress) {
        game.restart({
            clueSelectorID: checkpoint.isSelecting ? session.clueSelectorID : undefined,
            isQuiet: checkpoint.isQuiet,
            isPaused: checkpoint.isPaused
        });
    }

    // everyone lost their connection at once. whoever's quickest to get it back shouldn't become the host because of that
    if (session.isPhonesOnly && checkpoint.creatorClientID && !session.isCreatorConnected) {
        game.startHandOver();
    }

    return game;
}
