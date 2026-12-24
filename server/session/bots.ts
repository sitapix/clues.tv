import { randomUUID } from "node:crypto";
import {
    type BotLevel,
    getRandomChoice,
    MAX_BOTS,
    type Player,
    PlayerResponseType,
    PlayerState,
    SessionState,
    SessionTimeoutType,
    type SocketID,
    type TriviaCategory,
    type TriviaClue,
    TriviaClueDecision,
    type TriviaGame
} from "clues-shared";

import { BotBrain } from "./bot-brain.js";
import type { GameFlow } from "./game-flow.js";
import { getSimilarAnswers, prepareSimilarAnswers } from "#trivia-db";
import { checkAnswer } from "../misc/answer-checker.js";
import { formatClueResponse } from "../misc/text-utils.js";

// nobody should ever wonder who the real people are
const BOT_NAMES = ["beep", "bolt", "circuit", "gizmo", "pixel", "sprocket", "static", "widget"];

// long enough for the host to finish asking, and short enough that nobody's waiting around
const CLUE_SELECTION_DELAY_MS = { min: 2000, max: 3500 };

// picking a clue puts an end to any vote about the last one, so give everyone a chance to finish it
const OPEN_VOTE_DELAY_MS = 12000;

const RESPONSE_DELAY_MS = { min: 700, max: 1900 };
const WAGER_DELAY_MS = { min: 2000, max: 4500 };

// everyone can see what they're typing. a long answer goes faster, so that it never takes forever
const TYPING_INTERVAL_MS = 80;
const MAX_TYPING_DURATION_MS = 1500;
const SUBMIT_DELAY_MS = 350;

// however short this game's response window is, don't miss it
const MAX_RESPONSE_WINDOW_PORTION = 0.4;

const LATE_GAME_PORTION = 0.25;

// timers can go off a little early, and nobody gets to respond before the window is open
const WINDOW_OPEN_PAD_MS = 20;

// a wrong guess shouldn't give away the answer to a clue that nobody's played yet, including the ones in later rounds
export function isSpoiler(game: TriviaGame, currentClue: TriviaClue, response: string) {
    return game.rounds.some(({ categories }) =>
        categories.some(({ clues }) =>
            clues.some(clue => clue !== currentClue && !clue.completed && checkAnswer(clue.question, clue.answer, response) !== TriviaClueDecision.Incorrect)
        )
    );
}

interface PendingAction {
    // what this bot is reacting to. it only gets to react to each prompt once
    key: string;
    // how long it takes to react, once it's allowed to
    delayMs: number;
    dueTimeMs: number;
    timeout: NodeJS.Timeout;
}

function getRandomDelayMs({ min, max }: { min: number; max: number }) {
    return min + Math.random() * (max - min);
}

// "(the) Beatles" and "Mars (or the red planet)" are written for a judge, and nobody would type them like that
function getTypedAnswer(answer: string) {
    const typedAnswer = formatClueResponse(answer.replace(/\([^)]*\)|\[[^\]]*\]/g, " "));
    return typedAnswer || formatClueResponse(answer);
}

// computer players. they hear about the same things that a phone does, and play by calling the same functions, so the rules are the same for everyone.
// how well they play is up to BotBrain
export class Bots {
    private brains = new WeakMap<Player, BotBrain>();
    private pendingActions = new Map<SocketID, PendingAction>();
    private preparedClue: TriviaClue | undefined;

    constructor(private game: GameFlow) {}

    private get entries() {
        return Object.entries(this.game.session.players).filter(([_, player]) => player.botLevel && player.connected);
    }

    // returns false if there's no room for another one
    add(level: BotLevel) {
        const { session } = this.game;
        const players = Object.values(session.players);

        if (session.state !== SessionState.Lobby || this.entries.length >= MAX_BOTS) {
            return false;
        }

        const name = getRandomChoice(BOT_NAMES.filter(botName => !players.some(player => player.name.toLowerCase() === botName)));
        const botID = `bot-${randomUUID()}`;

        session.connectPlayer(botID, botID, name, level);
        this.game.welcomePlayer(botID);
        return true;
    }

    close() {
        for (const botID of this.pendingActions.keys()) {
            this.cancel(botID);
        }
    }

    // ==================
    // reacting to the game
    // ==================

    // call this whenever anything changes. it's fine if nothing did
    update() {
        const { session, clue } = this.game;
        const { actionWindow } = session;

        this.prepareWrongAnswers();

        // these don't need any time to get here. do this first, because it might change when the window opens
        for (const [botID] of this.entries) {
            clue.confirmWindow(botID, actionWindow.id);
        }

        const promptedBotIDs = new Set<SocketID>();

        for (const [botID, player] of this.entries) {
            if (!session.isPaused && this.react(botID, player)) {
                promptedBotIDs.add(botID);
            }
        }

        for (const botID of this.pendingActions.keys()) {
            if (!promptedBotIDs.has(botID)) {
                this.cancel(botID);
            }
        }
    }

    // there's plenty of time for this while the clue is being read
    private prepareWrongAnswers() {
        const { session } = this.game;
        const category = session.getCurrentCategory();
        const clue = session.getCurrentClue();

        if (category && clue && clue !== this.preparedClue && this.entries.length) {
            this.preparedClue = clue;
            prepareSimilarAnswers(category.id, clue).catch(e => console.error(e));
        }
    }

    // returns whether there's anything for this bot to do
    private react(botID: SocketID, player: Player) {
        const { session, clue } = this.game;
        const { actionWindow } = session;

        const brain = this.getBrain(player);
        const category = session.getCurrentCategory();
        const currentClue = session.getCurrentClue();

        if (player.state === PlayerState.PromptClueSelection) {
            // everyone else might've only lost their connection for a second. don't finish the game without them
            if (!session.isWaitingForClueSelection || session.isReviewingAnswer || !session.getConnectedPeopleIDs().length) {
                return false;
            }

            const numCompletedClues = session.getCurrentRound()?.categories.flatMap(({ clues }) => clues.filter(({ completed }) => completed)).length;
            const appeal = session.getAppeal();
            const isVoteOpen = !!appeal && !appeal.isOverturned && appeal.numVotes > 0;

            const key = `select ${session.roundIndex} ${numCompletedClues} ${isVoteOpen}`;
            this.schedule(
                botID,
                key,
                () => (isVoteOpen ? OPEN_VOTE_DELAY_MS : getRandomDelayMs(CLUE_SELECTION_DELAY_MS)),
                undefined,
                () => this.selectClue(botID, brain)
            );
            return true;
        }

        if (!category || !currentClue) {
            return false;
        }

        const { openTimeMs, closeTimeMs } = actionWindow.times;
        const maxDelayMs = (closeTimeMs - openTimeMs) * MAX_RESPONSE_WINDOW_PORTION;
        const windowKey = `window ${actionWindow.id}`;

        if (player.state === PlayerState.PromptBuzz && session.state === SessionState.ClueTossup) {
            if (actionWindow.type !== SessionTimeoutType.BuzzWindow || !brain.getPlan(category, currentClue).willBuzz) {
                return false;
            }

            this.schedule(
                botID,
                windowKey,
                () => brain.getReactionTimeMs(currentClue),
                openTimeMs,
                reactionTimeMs => clue.buzz(botID, reactionTimeMs)
            );
            return true;
        }

        if (actionWindow.type !== SessionTimeoutType.ResponseWindow) {
            return false;
        }

        if (player.state === PlayerState.PromptClueResponse && session.state === SessionState.ClueResponse) {
            const getDelayMs = () => Math.min(getRandomDelayMs(RESPONSE_DELAY_MS), maxDelayMs) + WINDOW_OPEN_PAD_MS;
            this.schedule(botID, windowKey, getDelayMs, openTimeMs, () => this.answer(botID, player));
            return true;
        }

        if (player.state === PlayerState.PromptWager && session.state === SessionState.WagerResponse) {
            const getDelayMs = () => Math.min(getRandomDelayMs(WAGER_DELAY_MS), maxDelayMs) + WINDOW_OPEN_PAD_MS;
            const opponentScores = Object.values(session.players)
                .filter(opponent => opponent !== player && !opponent.removed)
                .map(({ score }) => score);

            this.schedule(botID, windowKey, getDelayMs, openTimeMs, () =>
                this.respond(botID, `${brain.chooseWager(player, category, currentClue, opponentScores, this.isLateInGame)}`)
            );
            return true;
        }

        return false;
    }

    // a window can move after we already know about it, but that doesn't change how fast this bot is
    private schedule(botID: SocketID, key: string, getDelayMs: () => number, openTimeMs: number | undefined, act: (delayMs: number) => unknown) {
        const pendingAction = this.pendingActions.get(botID);
        const isSamePrompt = pendingAction?.key === key;

        const delayMs = isSamePrompt ? pendingAction.delayMs : getDelayMs();
        const dueTimeMs = openTimeMs === undefined ? (isSamePrompt ? pendingAction.dueTimeMs : Date.now() + delayMs) : openTimeMs + delayMs;

        if (isSamePrompt && pendingAction.dueTimeMs === dueTimeMs) {
            return;
        }

        this.cancel(botID);

        const timeout = setTimeout(() => this.game.run(() => act(delayMs)), Math.max(dueTimeMs - Date.now(), 0));
        this.pendingActions.set(botID, { key, delayMs, dueTimeMs, timeout });
    }

    private cancel(botID: SocketID) {
        clearTimeout(this.pendingActions.get(botID)?.timeout);
        this.pendingActions.delete(botID);
    }

    // ==================
    // what bots do
    // ==================

    // there's hardly anything left to play for before the final round
    private get isLateInGame() {
        const { session } = this.game;
        const clues = session.getCurrentRound()?.categories.flatMap(category => category.clues) ?? [];
        const numRemainingClues = clues.filter(clue => !clue.completed).length;

        return session.roundIndex >= (session.triviaGame?.rounds.length ?? 0) - 2 && numRemainingClues <= clues.length * LATE_GAME_PORTION;
    }

    private getBrain(player: Player) {
        let brain = this.brains.get(player);

        if (!brain && player.botLevel) {
            brain = new BotBrain(player.botLevel);
            this.brains.set(player, brain);
        }

        if (!brain) {
            throw new Error(`${player.name} isn't a bot`);
        }

        return brain;
    }

    private selectClue(botID: SocketID, brain: BotBrain) {
        const { session } = this.game;
        const round = session.getCurrentRound();
        const position = round && brain.chooseClue(round, session.categoryIndex);

        if (position) {
            this.game.selectClue(botID, position.categoryIndex, position.clueIndex);
        }
    }

    private respond(botID: SocketID, response: string) {
        this.game.clue.updateResponse(botID, response);
        this.game.clue.submitResponse(botID);
    }

    private answer(botID: SocketID, player: Player) {
        const { session } = this.game;
        const response = this.chooseResponse(player);

        // nobody gets to see this one until later
        if (session.spotlightResponderID !== botID) {
            this.respond(botID, response);
            return;
        }

        const { openTimeMs, closeTimeMs } = session.actionWindow.times;
        const typingDurationMs = Math.min(response.length * TYPING_INTERVAL_MS, MAX_TYPING_DURATION_MS, (closeTimeMs - openTimeMs) * 0.3);

        this.type(botID, response, 1, typingDurationMs / Math.max(response.length, 1));
    }

    // one letter at a time
    private type(botID: SocketID, response: string, numLetters: number, intervalMs: number) {
        // this counts as part of the same action, so it gets canceled along with it
        const pendingAction = this.pendingActions.get(botID);
        if (!pendingAction) {
            return;
        }

        const isDone = numLetters >= response.length;
        const next = () => (isDone ? this.respond(botID, response) : this.type(botID, response, numLetters + 1, intervalMs));

        pendingAction.timeout = setTimeout(() => this.game.run(next), isDone ? SUBMIT_DELAY_MS : intervalMs);
        this.game.clue.updateResponse(botID, response.slice(0, numLetters));
    }

    private chooseResponse(player: Player) {
        const { session } = this.game;
        const category = session.getCurrentCategory();
        const clue = session.getCurrentClue();

        if (!category || !clue) {
            return "";
        }

        // they might've already started typing before the game was paused
        const plan = this.getBrain(player).getPlan(category, clue);
        plan.response ??= plan.isCorrect ? getTypedAnswer(clue.answer) : this.chooseWrongAnswer(category, clue);

        return plan.response;
    }

    // something that makes sense. if there's nothing that does, they don't say anything
    private chooseWrongAnswer(category: TriviaCategory, clue: TriviaClue) {
        const { session } = this.game;

        // someone else might've already tried it
        const previousResponses = Object.values(session.players).map(({ clueDecisionInfo }) => clueDecisionInfo?.response.toLowerCase());
        const isWrong = (answer: string) =>
            checkAnswer(clue.question, clue.answer, answer) === TriviaClueDecision.Incorrect &&
            !previousResponses.includes(answer.toLowerCase()) &&
            !(session.triviaGame && isSpoiler(session.triviaGame, clue, answer));

        const wrongAnswers = getSimilarAnswers(clue.question, category.name, answer => isWrong(getTypedAnswer(answer))).map(getTypedAnswer);
        return wrongAnswers.length ? getRandomChoice(wrongAnswers) : "";
    }

    // a bot already knows whether it's right, so there's no need to ask (or pay) anyone else. undefined if this isn't a bot
    judge(responder: Player) {
        const { session } = this.game;
        const category = session.getCurrentCategory();
        const clue = session.getCurrentClue();

        if (!responder.botLevel || !category || !clue) {
            return undefined;
        }

        // they might've run out of time before they were done typing
        const { isCorrect: knowsAnswer, response } = this.getBrain(responder).getPlan(category, clue);
        const isCorrect = knowsAnswer && !!response && responder.responses[PlayerResponseType.Clue] === formatClueResponse(response);
        return isCorrect ? TriviaClueDecision.Correct : TriviaClueDecision.Incorrect;
    }
}
