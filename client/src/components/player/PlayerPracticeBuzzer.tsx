import { Text } from "@chakra-ui/react";
import { PlayerSocket } from "jparty-shared";

import { socket } from "../../misc/socket";

import "../../style/components/PlayerBuzzer.css";

// something to play with in the lobby. it teaches the most important part of the game, and proves that this phone is connected
export default function PlayerPracticeBuzzer() {
    const emitPracticeBuzz = () => {
        socket.emit(PlayerSocket.PracticeBuzz);
        navigator.vibrate?.(50);
    };

    return (
        <>
            {/* a click without any detail came from a keyboard. everything else was already handled as soon as it was touched */}
            <button
                type={"button"}
                className={"buzzer practice armed board-text"}
                onPointerDown={emitPracticeBuzz}
                onClick={e => e.detail === 0 && emitPracticeBuzz()}
            >
                Buzz
            </button>
            <Text className={"muted-text"}>Try your buzzer and watch the TV</Text>
        </>
    );
}
