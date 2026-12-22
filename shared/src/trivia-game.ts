import { TriviaClueBonus, type TriviaClueDecision, TriviaClueDifficulty } from "./trivia-game-constants";
import { TriviaGameSettings, TriviaRoundSettings } from "./trivia-game-settings";
import type { Serialized } from "./utils";

export class TriviaGame {
    constructor(
        public settings: TriviaGameSettings,
        public rounds: TriviaRound[]
    ) {}

    static clone(source: Serialized<TriviaGame>) {
        const clonedRounds = source.rounds.map(round => TriviaRound.clone(round));
        return new TriviaGame(TriviaGameSettings.clone(source.settings), clonedRounds);
    }
}

export class TriviaRound {
    constructor(
        public settings: TriviaRoundSettings,
        public categories: TriviaCategory[],
        public completed?: boolean
    ) {}

    static clone(source: Serialized<TriviaRound>) {
        const clonedCategories = source.categories.map(category => TriviaCategory.clone(category));
        return new TriviaRound(TriviaRoundSettings.clone(source.settings), clonedCategories, source.completed);
    }

    getMaxClueValue() {
        return this.settings.numClues * this.settings.clueValueStep;
    }

    // returns the position of the last uncompleted clue in this round, if and only if there is exactly one uncompleted clue remaining
    getFinalCluePosition() {
        let finalCluePosition = new TriviaCluePosition(-1, -1);

        for (const [categoryIndex, category] of this.categories.entries()) {
            for (const [clueIndex, clue] of category.clues.entries()) {
                if (clue.completed) {
                    continue;
                }

                // if we've already found a valid clue position, we must have more than one uncompleted clue
                if (finalCluePosition.validate()) {
                    return undefined;
                }

                finalCluePosition = new TriviaCluePosition(categoryIndex, clueIndex);
            }
        }

        return finalCluePosition;
    }

    setClueCompleted(categoryIndex: number, clueIndex: number) {
        const category = this.categories[categoryIndex];
        if (!category) {
            return;
        }

        category.setClueCompleted(clueIndex);
        this.completed = this.categories.every(category => category.completed);
    }
}

export class TriviaCluePosition {
    constructor(
        public categoryIndex: number,
        public clueIndex: number
    ) {}

    validate() {
        return this.categoryIndex >= 0 && this.clueIndex >= 0;
    }
}

// matches the trivia database (see server/api-requests/trivia-db-file.ts)
export interface TriviaCategorySchema {
    id: number;
    name: string;
    clues: Record<TriviaClueDifficulty, TriviaClueSchema[]>;
}

export function createCluesByDifficulty(getClues: (difficulty: TriviaClueDifficulty) => TriviaClueSchema[]): TriviaCategorySchema["clues"] {
    return {
        [TriviaClueDifficulty.Easiest]: getClues(TriviaClueDifficulty.Easiest),
        [TriviaClueDifficulty.Easy]: getClues(TriviaClueDifficulty.Easy),
        [TriviaClueDifficulty.Normal]: getClues(TriviaClueDifficulty.Normal),
        [TriviaClueDifficulty.Hard]: getClues(TriviaClueDifficulty.Hard),
        [TriviaClueDifficulty.Hardest]: getClues(TriviaClueDifficulty.Hardest)
    };
}

export class TriviaCategory {
    constructor(
        public id: number,
        public name: string,
        public clues: TriviaClue[] = [],
        public completed?: boolean
    ) {}

    static clone(source: Serialized<TriviaCategory>) {
        return new TriviaCategory(
            source.id,
            source.name,
            source.clues.map(clue => TriviaClue.clone(clue)),
            source.completed
        );
    }

    setClueCompleted(clueIndex: number) {
        const clue = this.clues[clueIndex];
        if (!clue) {
            return;
        }

        clue.completed = true;
        this.completed = this.clues.every(clue => clue.completed);
    }

    // returns true if this player responded correctly to every clue in this category
    didPlayerClear(clientID: string) {
        return !!this.completed && this.clues.every(clue => clue.correctClientIDs?.includes(clientID));
    }
}

// matches the trivia database (see server/api-requests/trivia-db-file.ts)
export interface TriviaClueSchema {
    id: number;
    category_id: number;
    question: string;
    answer: string;
    difficulty: TriviaClueDifficulty;
    year: number;
}

// matches the trivia database (see server/api-requests/trivia-db-file.ts)
export interface TriviaFinalClueSchema {
    id: number;
    category_name: string;
    question: string;
    answer: string;
    year: number;
}

export class TriviaClue {
    completed?: boolean | undefined;
    correctClientIDs?: string[];

    constructor(
        public id: number,
        public question: string,
        public answer: string,
        public value: number,
        public difficulty: TriviaClueDifficulty,
        public year: number,
        public bonus: TriviaClueBonus = TriviaClueBonus.None
    ) {}

    static fromSchema({ id, question, answer, difficulty, year }: TriviaClueSchema, clueValueStep: number, clueIndex: number) {
        return new TriviaClue(id, question, answer, clueValueStep * (clueIndex + 1), difficulty, year);
    }

    static clone(source: Serialized<TriviaClue>): TriviaClue {
        const { id, question, answer, value, difficulty, year, bonus } = source;
        return Object.assign(new TriviaClue(id, question, answer, value, difficulty, year, bonus), source);
    }

    isAllPlayClue() {
        switch (this.bonus) {
            case TriviaClueBonus.AllWager:
            case TriviaClueBonus.AllPlay: {
                return true;
            }
        }

        return false;
    }

    // only the selecting player can attempt a personal clue, even if they get it wrong
    isPersonalClue() {
        switch (this.bonus) {
            case TriviaClueBonus.Wager: {
                return true;
            }
        }

        return false;
    }

    isWagerClue() {
        switch (this.bonus) {
            case TriviaClueBonus.Wager:
            case TriviaClueBonus.AllWager: {
                return true;
            }
        }

        return false;
    }

    // remember who got this right, so we can tell when someone clears an entire category
    setCorrectResponder(clientID: string, isCorrect: boolean) {
        this.correctClientIDs = (this.correctClientIDs || []).filter(correctClientID => correctClientID !== clientID);

        if (isCorrect) {
            this.correctClientIDs.push(clientID);
        }
    }
}

export class TriviaClueDecisionInfo {
    clue: TriviaClue;
    reversalVoterIDs: string[] = [];

    constructor(
        public categoryID: number,
        public categoryName: string,
        clue: Serialized<TriviaClue>,
        public response: string,
        public decision: TriviaClueDecision,
        public clueValue: number,
        public isReversal: boolean = false
    ) {
        this.clue = TriviaClue.clone(clue);
    }

    static clone(source: Serialized<TriviaClueDecisionInfo>): TriviaClueDecisionInfo {
        const { categoryID, categoryName, clue, response, decision, clueValue, isReversal, reversalVoterIDs } = source;

        const clonedInfo = new TriviaClueDecisionInfo(categoryID, categoryName, clue, response, decision, clueValue, isReversal);
        clonedInfo.reversalVoterIDs = [...reversalVoterIDs];

        return clonedInfo;
    }
}
