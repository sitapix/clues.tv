import path from "node:path";

// these clues aren't ours to give away, so this has to stay somewhere that git ignores
export const CLUE_EDITION_PATH = path.resolve(import.meta.dirname, "../../data/clue-edition.sql");
