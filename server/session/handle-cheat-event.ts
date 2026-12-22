import { CheatSocket } from "jparty-shared";

import { getSocketGame, runSafely } from "./client-connections.js";
import type { GameFlow } from "./game-flow.js";
import type { GameSocket } from "./sockets.js";

const CHEAT_MONEY_INCREMENT = 100;

function handleAdjustMoney(socket: GameSocket, game: GameFlow, amount: number) {
    if (game.session.players[socket.id]) {
        game.adjustScore(socket.id, amount);
    }
}

const handlers: Record<CheatSocket, (socket: GameSocket, game: GameFlow) => void> = {
    [CheatSocket.AddMoney]: (socket, game) => handleAdjustMoney(socket, game, CHEAT_MONEY_INCREMENT),
    [CheatSocket.SubtractMoney]: (socket, game) => handleAdjustMoney(socket, game, -CHEAT_MONEY_INCREMENT),
    [CheatSocket.SkipToEndOfRound1]: (_, game) => game.skipToEndOfRound(0),
    [CheatSocket.SkipToRound2]: (_, game) => game.skipToRound(1),
    [CheatSocket.SkipToEndOfRound2]: (_, game) => game.skipToEndOfRound(1),
    [CheatSocket.SkipToRound3]: (_, game) => game.skipToRound(2),
    [CheatSocket.SkipCategoryNames]: (_, game) => game.skipCategoryNames(),
    [CheatSocket.SkipTimeout]: (_, game) => game.skipTimer()
};

export default function handleCheatEvent(socket: GameSocket, event: CheatSocket) {
    const game = getSocketGame(socket);
    if (game) {
        runSafely(socket, () => handlers[event](socket, game));
    }
}
