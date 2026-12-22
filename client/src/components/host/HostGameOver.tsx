import { Button, Flex, Heading, Text } from "@chakra-ui/react";
import { HostSocket, SessionState } from "jparty-shared";
import { useRef, useState } from "react";

import HostScoreboard from "./HostScoreboard";
import { formatPlayerName, getPlace } from "../../misc/client-utils";
import { emitLeaveSession } from "../../misc/leave-session";
import { socket } from "../../misc/socket";
import { useSession } from "../../session/session-context";

import "../../style/components/HostGameOver.css";

export default function HostGameOver() {
    const context = useSession();
    const [isConfirmingLeave, setIsConfirmingLeave] = useState(false);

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

        const [winner, ...otherWinners] = winners;
        return !winner || otherWinners.length ? "It's a tie!" : `${formatPlayerName(winner.name)} wins!`;
    };

    return (
        <Flex id={"game-over"}>
            <Heading id={"game-over-title"} className={"title-text"}>
                {getTitle()}
            </Heading>

            <HostScoreboard sessionPlayers={finalSessionPlayersRef.current} />

            <Flex id={"game-over-buttons"}>
                {isConfirmingLeave ? (
                    <>
                        <Text fontSize={"1.25em"}>Everyone will have to join again. Leave anyway?</Text>
                        <Button onClick={() => setIsConfirmingLeave(false)} className={"play-again-button"} size={"lg"}>
                            Stay
                        </Button>
                        <Button onClick={() => emitLeaveSession(false)} className={"leave-button"} size={"lg"}>
                            Leave
                        </Button>
                    </>
                ) : (
                    <>
                        {!context.isSpectator && (
                            <Button onClick={() => socket.emit(HostSocket.PlayAgain)} className={"play-again-button"} size={"lg"}>
                                Play again
                            </Button>
                        )}
                        {/* nobody else notices if a spectator leaves */}
                        <Button
                            onClick={() => (context.isSpectator ? emitLeaveSession(false) : setIsConfirmingLeave(true))}
                            className={"leave-button"}
                            size={"lg"}
                        >
                            Leave
                        </Button>
                    </>
                )}
            </Flex>
        </Flex>
    );
}
