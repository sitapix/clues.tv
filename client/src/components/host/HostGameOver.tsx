import { Button, Flex, Heading } from "@chakra-ui/react";
import { AudioType, HostSocket, SessionState } from "jparty-shared";
import { useContext, useRef } from "react";

import HostScoreboard from "./HostScoreboard";
import { LayoutContext } from "../common/Layout";
import { emitLeaveSession } from "../common/MenuPanel_Settings";
import { stopAudio } from "../../misc/audio";
import { formatPlayerName, getPlace } from "../../misc/client-utils";
import { socket } from "../../misc/socket";

import "../../style/components/HostGameOver.css";

export default function HostGameOver() {
    const context = useContext(LayoutContext);

    // everyone's score resets as soon as the next game is on its way
    const finalSessionPlayersRef = useRef(context.sessionPlayers);
    if (context.sessionState === SessionState.GameOver) {
        finalSessionPlayersRef.current = context.sessionPlayers;
    }

    const players = Object.values(finalSessionPlayersRef.current);
    const scores = players.map(player => player.score);
    const winners = players.filter(player => getPlace(player.score, scores) === 1);

    const getTitle = () => {
        if (players.length <= 1) {
            return "Game over!";
        }

        return (winners.length > 1) ? "It's a tie!" : `${formatPlayerName(winners[0].name)} wins!`;
    }

    const emitPlayAgain = () => {
        socket.emit(HostSocket.PlayAgain);
        stopAudio(AudioType.LongApplause);
    }

    return (
        <Flex id={"game-over"}>
            <Heading id={"game-over-title"} className={"title-text"}>{getTitle()}</Heading>

            <HostScoreboard sessionPlayers={finalSessionPlayersRef.current} />

            <Flex id={"game-over-buttons"}>
                {!context.isSpectator && <Button onClick={emitPlayAgain} className={"play-again-button"} size={"lg"}>Play again</Button>}
                <Button onClick={() => emitLeaveSession(false)} className={"leave-button"} size={"lg"}>Leave</Button>
            </Flex>
        </Flex>
    );
}
