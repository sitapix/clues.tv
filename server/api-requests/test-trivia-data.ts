import { createCluesByDifficulty, type TriviaCategorySchema, type TriviaFinalClueSchema } from "jparty-shared";

const NUM_TEST_CLUES_PER_DIFFICULTY = 10;

let nextTestCategoryID = 0;
let nextTestClueID = 0;
let nextTestFinalClueID = 0;

export function getTestCategorySchema(): TriviaCategorySchema {
    const categoryID = nextTestCategoryID++;

    const clues = createCluesByDifficulty(difficulty =>
        Array.from({ length: NUM_TEST_CLUES_PER_DIFFICULTY }, () => {
            const clueID = nextTestClueID++;

            return {
                id: clueID,
                category_id: categoryID,
                question: `this is test clue #${clueID} at difficulty ${difficulty}. its correct answer is "answer ${clueID}"`,
                answer: `answer ${clueID}`,
                difficulty: difficulty,
                year: new Date().getFullYear()
            };
        })
    );

    return {
        id: categoryID,
        name: `test category #${categoryID}`,
        clues: clues
    };
}

export function getTestFinalClueSchema(): TriviaFinalClueSchema {
    const finalClueID = nextTestFinalClueID++;

    return {
        id: finalClueID,
        category_name: `test final category #${finalClueID}`,
        question: `this is test final clue #${finalClueID}. its correct answer is "final answer ${finalClueID}"`,
        answer: `final answer ${finalClueID}`,
        year: new Date().getFullYear()
    };
}
