import { type RefObject, useLayoutEffect } from "react";

// the clue shows up right after the board is gone. any later than this, and it's a clue that was already on screen
const MAX_AGE_MS = 1000;

const TILE_ATTRIBUTE = "data-board-tile";

let tiles = new Map<string, DOMRect>();
let leftAt = 0;

export const getTileKey = (categoryIndex: number, clueIndex: number) => `${categoryIndex}-${clueIndex}`;

export const getTileProps = (categoryIndex: number, clueIndex: number) => ({ [TILE_ATTRIBUTE]: getTileKey(categoryIndex, clueIndex) });

// the board and the clue are never on screen at the same time. so the board has to leave behind where everything was
export function useClueOrigins(boardRef: RefObject<HTMLElement | null>) {
    useLayoutEffect(() => {
        const board = boardRef.current;

        return () => {
            const elements = [...(board?.querySelectorAll(`[${TILE_ATTRIBUTE}]`) ?? [])];
            tiles = new Map(elements.map(element => [element.getAttribute(TILE_ATTRIBUTE) ?? "", element.getBoundingClientRect()]));
            leftAt = performance.now();
        };
    }, [boardRef]);
}

// a clue grows out of the amount that someone picked, just like it does on the TV (see HostRound). anything that isn't from the board is just there
export function useGrowFromBoard(cardRef: RefObject<HTMLElement | null>, categoryIndex: number, clueIndex: number) {
    // biome-ignore lint/correctness/useExhaustiveDependencies: it only ever comes from the board once
    useLayoutEffect(() => {
        const card = cardRef.current;
        const tile = tiles.get(getTileKey(categoryIndex, clueIndex));
        const isFromBoard = performance.now() - leftAt < MAX_AGE_MS;
        tiles.clear();

        if (!card || !tile?.width || !isFromBoard) {
            return;
        }

        const rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) {
            return;
        }

        card.style.setProperty("--panel-x", `${tile.left - rect.left}px`);
        card.style.setProperty("--panel-y", `${tile.top - rect.top}px`);
        card.style.setProperty("--panel-scale-x", `${tile.width / rect.width}`);
        card.style.setProperty("--panel-scale-y", `${tile.height / rect.height}`);
        card.dataset.fromBoard = "";
    }, []);
}
