import { PlayerSocket } from "clues-shared";

import BuzzerLights from "./BuzzerLights";
import { socket } from "../../misc/socket";

import "../../style/components/PlayerBuzzer.css";

// something to play with in the lobby. it teaches the most important part of the game, and proves that this phone is connected
export default function PlayerPracticeBuzzer() {
    const emitPracticeBuzz = () => {
        socket.emit(PlayerSocket.PracticeBuzz);
        navigator.vibrate?.(50);
    };

    return (
        // a click without any detail came from a keyboard. everything else was already handled as soon as it was touched
        <button type={"button"} className={"buzzer armed"} onPointerDown={emitPracticeBuzz} onClick={e => e.detail === 0 && emitPracticeBuzz()}>
            {/* so that it looks just like the real one */}
            <BuzzerLights openTimeMs={undefined} isOpen />
            Buzz
        </button>
    );
}
