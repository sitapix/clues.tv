import { env } from "cloudflare:workers";

import { createClueDatabase } from "./clue-database.js";
import type { Env } from "./index.js";

// this is what "#trivia-db" means on a worker (see package.json). every room that's running in the same place shares it
export const {
    prepareClues,
    isUsingTestClues,
    getGameGenerationErrorMessage,
    getKnownAnswers,
    getRandomCategorySchema,
    getRandomFinalClueSchema,
    prepareSimilarAnswers,
    getSimilarAnswers
} = createClueDatabase((env as Env).CLUES);
