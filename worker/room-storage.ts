import {
    isEnumValue,
    MAX_SIGNATURE_IMAGE_LENGTH,
    MAX_SIGNATURE_PATHS,
    PlayerResponseType,
    type Serialized,
    SessionState,
    type SignaturePath,
    TriviaClueDecision,
    type TriviaGame
} from "clues-shared";

import { type Checkpoint, CHECKPOINT_VERSION } from "../server/session/checkpoint.js";

export const StorageKey = {
    Checkpoint: "checkpoint",
    Board: "board",
    Signature: "signature:",
    ExpiresAt: "expiresAt"
} as const;

interface Reader {
    get(key: string): unknown;
    list(options: { limit: number }): Iterable<unknown>;
}

export class InvalidSave extends Error {}

function parseRecord<T>(value: unknown): T {
    if (typeof value === "string") {
        try {
            const record = JSON.parse(value);
            if (record && typeof record === "object" && !Array.isArray(record)) {
                return record;
            }
        } catch {
            // a parser error can include part of a clue or someone's response
        }
    }
    throw new InvalidSave("invalid record");
}

function readSignature(value: unknown) {
    try {
        const { signatureImageBase64, signatureCanvasPath } = parseRecord<{ signatureImageBase64: string; signatureCanvasPath: SignaturePath[] }>(value);
        if (
            typeof signatureImageBase64 === "string" &&
            (!signatureImageBase64 || signatureImageBase64.startsWith("data:image/")) &&
            signatureImageBase64.length <= MAX_SIGNATURE_IMAGE_LENGTH &&
            Array.isArray(signatureCanvasPath) &&
            signatureCanvasPath.length <= MAX_SIGNATURE_PATHS &&
            signatureCanvasPath.every(
                path =>
                    Array.isArray(path.paths) &&
                    path.paths.every(point => Number.isFinite(point.x) && Number.isFinite(point.y)) &&
                    Number.isFinite(path.strokeWidth) &&
                    typeof path.strokeColor === "string" &&
                    typeof path.drawMode === "boolean"
            )
        ) {
            return { signatureImageBase64, signatureCanvasPath };
        }
    } catch {
        // a damaged drawing shouldn't cost everyone the game. the storage read itself still has to succeed
    }
    return undefined;
}

function validateCheckpoint(name: string, checkpoint: Checkpoint, board: Serialized<TriviaGame> | undefined) {
    if (checkpoint?.version !== CHECKPOINT_VERSION) {
        throw new InvalidSave("unsupported checkpoint");
    }

    const { state, players, hostClientIDs, pendingRulings } = checkpoint;
    if (
        checkpoint.name !== name ||
        (state !== SessionState.Lobby && state !== SessionState.PromptClueSelection && state !== SessionState.GameOver) ||
        !Array.isArray(hostClientIDs) ||
        !hostClientIDs.every(id => typeof id === "string" && id.length > 0) ||
        (!hostClientIDs.includes(checkpoint.creatorClientID) && !(checkpoint.isPhonesOnly && checkpoint.creatorClientID === "")) ||
        !Number.isSafeInteger(checkpoint.roundIndex) ||
        !Number.isSafeInteger(checkpoint.categoryIndex) ||
        !Number.isSafeInteger(checkpoint.clueIndex) ||
        !Number.isSafeInteger(checkpoint.wagerBonusCount) ||
        !Number.isFinite(checkpoint.gameOverTimeMs) ||
        !Array.isArray(checkpoint.settings?.roundSettings) ||
        !Array.isArray(players) ||
        !Array.isArray(pendingRulings) ||
        !Array.isArray(checkpoint.playedCells) ||
        !Array.isArray(checkpoint.removedClientIDs) ||
        !Array.isArray(checkpoint.playedCategoryIDs) ||
        typeof checkpoint.isSelecting !== "boolean" ||
        typeof checkpoint.isQuiet !== "boolean" ||
        typeof checkpoint.isPaused !== "boolean" ||
        typeof checkpoint.isSolo !== "boolean" ||
        typeof checkpoint.isPhonesOnly !== "boolean"
    ) {
        throw new InvalidSave("invalid checkpoint");
    }

    const ids = new Set<string>();
    for (const player of players) {
        if (
            !player.clientID ||
            typeof player.clientID !== "string" ||
            ids.has(player.clientID) ||
            typeof player.name !== "string" ||
            typeof player.removed !== "boolean" ||
            typeof player.queuedForDeletion !== "boolean" ||
            !Number.isFinite(player.score) ||
            !Number.isFinite(player.tossupWeight)
        ) {
            throw new InvalidSave("invalid player");
        }
        ids.add(player.clientID);
    }

    if (checkpoint.clueSelectorClientID && !ids.has(checkpoint.clueSelectorClientID)) {
        throw new InvalidSave("unknown selector");
    }

    const pending = new Set<string>();
    for (const { clientID, decision } of pendingRulings) {
        const responses = players.find(player => player.clientID === clientID)?.responses;
        if (
            !isEnumValue(TriviaClueDecision, decision) ||
            pending.has(clientID) ||
            typeof responses?.[PlayerResponseType.Clue] !== "string" ||
            !Number.isFinite(responses[PlayerResponseType.Wager])
        ) {
            throw new InvalidSave("invalid pending ruling");
        }
        pending.add(clientID);
    }

    if (!board) {
        if (state !== SessionState.Lobby || checkpoint.playedCells.length || pending.size) {
            throw new InvalidSave("missing board");
        }
        return;
    }

    if (
        !board.rounds[checkpoint.roundIndex] ||
        (pending.size > 0 && !board.rounds[checkpoint.roundIndex]?.categories[checkpoint.categoryIndex]?.clues[checkpoint.clueIndex]) ||
        board.rounds.length !== board.settings.roundSettings.length ||
        board.rounds.some(
            round =>
                round.categories.length !== round.settings.numCategories ||
                round.categories.some(
                    category =>
                        category.clues.length !== round.settings.numClues ||
                        category.clues.some(clue => typeof clue.question !== "string" || typeof clue.answer !== "string")
                )
        )
    ) {
        throw new InvalidSave("incomplete board");
    }
}

export function readRoom(kv: Reader, name: string) {
    const text = kv.get(StorageKey.Checkpoint);
    if (text === undefined) {
        // a leftover board or signature isn't proof that the code is free
        if ([...kv.list({ limit: 1 })].length) {
            throw new InvalidSave("orphaned records");
        }
        return undefined;
    }

    if (typeof text !== "string") {
        throw new InvalidSave("invalid checkpoint");
    }
    const checkpoint = parseRecord<Checkpoint>(text);
    const savedBoard = kv.get(StorageKey.Board);
    const board = savedBoard === undefined ? undefined : parseRecord<Serialized<TriviaGame>>(savedBoard);
    try {
        validateCheckpoint(name, checkpoint, board);
    } catch (error) {
        // malformed nested fields can throw before the rest of their record can be checked
        throw error instanceof InvalidSave ? error : new InvalidSave("invalid checkpoint or board");
    }

    const expiresAt = kv.get(StorageKey.ExpiresAt);
    if (expiresAt !== undefined && (typeof expiresAt !== "number" || !Number.isSafeInteger(expiresAt) || expiresAt <= 0)) {
        throw new InvalidSave("invalid expiry");
    }

    const signatures = new Map<string, NonNullable<ReturnType<typeof readSignature>>>();
    for (const { clientID } of checkpoint.players) {
        const value = kv.get(StorageKey.Signature + clientID);
        const signature = value === undefined ? undefined : readSignature(value);
        if (signature) {
            signatures.set(clientID, signature);
        }
    }
    return { checkpoint, text, board, signatures, expiresAt };
}
