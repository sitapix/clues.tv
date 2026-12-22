
import { CheatSocket } from "jparty-shared";
import { Socket } from "socket.io";

import { getSocketGame, runSafely } from "./client-connections.js";
import { GameFlow } from "./game-flow.js";

const CHEAT_MONEY_INCREMENT = 100;

function handleAdjustMoney(socket: Socket, game: GameFlow, amount: number) {
    if (game.session.players[socket.id]) {
        game.adjustScore(socket.id, amount);
    }
}

const handlers: Record<CheatSocket, (socket: Socket, game: GameFlow) => void> = {
    [CheatSocket.AddMoney]: (socket, game) => handleAdjustMoney(socket, game, CHEAT_MONEY_INCREMENT),
    [CheatSocket.SubtractMoney]: (socket, game) => handleAdjustMoney(socket, game, -CHEAT_MONEY_INCREMENT),
    [CheatSocket.SkipToEndOfRound1]: (_, game) => game.skipToEndOfRound(0),
    [CheatSocket.SkipToRound2]: (_, game) => game.skipToRound(1),
    [CheatSocket.SkipToEndOfRound2]: (_, game) => game.skipToEndOfRound(1),
    [CheatSocket.SkipToRound3]: (_, game) => game.skipToRound(2),
    [CheatSocket.SkipCategoryNames]: (_, game) => game.skipCategoryNames(),
    [CheatSocket.SkipTimeout]: (_, game) => game.skipTimer()
}

export default function handleCheatEvent(socket: Socket, event: CheatSocket) {
    const game = getSocketGame(socket);
    if (game) {
        runSafely(socket, () => handlers[event](socket, game));
    }
}
