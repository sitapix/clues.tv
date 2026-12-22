
import { Box, Button, Heading, Stack, Text } from "@chakra-ui/react";
import { getSortedSessionPlayerIDs, Player, PlayerSocket, PlayerState, SessionState } from "jparty-shared";
import { useContext, useEffect, useState } from "react";

import { buzzerUnmountTimeMs } from "./PlayerBuzzer";
import PlayerScoreboard from "./PlayerScoreboard";
import { LayoutContext } from "../common/Layout";
import { formatPlayerName } from "../../misc/client-utils";
import { socket } from "../../misc/socket";

interface PlayerIdleProps {
    player: Player,
    setIsEditingSignature: Function,
    promptStartGame?: boolean
}

export default function PlayerIdle({ player, setIsEditingSignature, promptStartGame }: PlayerIdleProps) {
    const context = useContext(LayoutContext);
    const [isLoading, setIsLoading] = useState(false);

    const isLobby = context.sessionState === SessionState.Lobby;

    const handleEditSignature = () => {
        // prevent an accidental tap if a player was spamming the buzzer and gets switched to the idle screen
        if (Date.now() - buzzerUnmountTimeMs < 1000) {
            return;
        }

        setIsEditingSignature(true);
    }

    useEffect(() => {
        // turn off the loading animation on state change in case the callback in emitStartGame doesn't work for some reason
        setIsLoading(false);
    }, [context.sessionState]);

    const emitStartGame = () => {
        setIsLoading(true);

        socket.emit(PlayerSocket.StartGame, () => {
            setIsLoading(false);
        });
    }

    // a player who isn't being asked to do anything should still be able to tell what's going on
    const getStatus = () => {
        const players = Object.values(context.sessionPlayers);
        const spotlightResponder = context.sessionPlayers[context.spotlightResponderID];
        const isSpotlight = context.spotlightResponderID === socket.id;

        switch (context.sessionState) {
            case SessionState.Lobby:
                return promptStartGame ? "Everyone here? You can start whenever you're ready" : "You're in! Waiting for the game to start";
            case SessionState.ReadingCategoryNames:
                return "Watch the big screen! Here come the categories";
            case SessionState.PromptClueSelection:
                {
                    const clueSelector = players.find(player => player.state === PlayerState.PromptClueSelection);

                    if (player.state === PlayerState.PromptClueSelection) {
                        return "It's your turn to pick a clue";
                    }

                    return clueSelector ? `${formatPlayerName(clueSelector.name)} is picking the next clue` : "The next clue is being picked";
                }
            case SessionState.ReadingClueSelection:
            case SessionState.ReadingClue:
                return "Read the clue on the big screen";
            case SessionState.ClueTossup:
                {
                    if (player.state === PlayerState.PromptBuzz) {
                        return "The buzzers are open!";
                    }

                    // everyone's buzzer closes for a moment while the server figures out who was first
                    const currentClue = context.triviaRound?.categories[context.categoryIndex]?.clues[context.clueIndex];
                    const alreadyResponded = !!currentClue && (player.clueDecisionInfo?.clue.id === currentClue.id);

                    return alreadyResponded ? "You already had your chance at this one" : "Who was first?";
                }
            case SessionState.WagerResponse:
            case SessionState.ClueResponse:
                {
                    const verb = (context.sessionState === SessionState.WagerResponse) ? "wagering" : "answering";

                    if ((player.state === PlayerState.PromptClueResponse) || (player.state === PlayerState.PromptWager)) {
                        return "The clock is ticking!";
                    }

                    if (player.submitted) {
                        return "Got it! Waiting for everyone else";
                    }

                    return (spotlightResponder && !isSpotlight) ? `${formatPlayerName(spotlightResponder.name)} is ${verb}` : `Waiting for others to finish ${verb}`;
                }
            case SessionState.WaitingForClueDecision:
                return "Checking the answer...";
            case SessionState.ReadingClueDecision:
                return "Check the big screen for the verdict";
            case SessionState.GameOver:
                {
                    const place = getSortedSessionPlayerIDs(context.sessionPlayers).indexOf(socket.id || "") + 1;
                    return (place === 1) ? "Game over. You won!" : `Game over! You finished #${place} of ${players.length}`;
                }
            default:
                return "";
        }
    }

    return (
        <Box className={"mobile-box"} padding={"1em"} marginLeft={"auto"} marginRight={"auto"}>
            <Heading fontSize={"3em"} className={"logo-text"}>jparty!</Heading>

            <Text role={"status"} fontSize={"1.1em"} fontWeight={"bold"} lineHeight={"1.3"}>{getStatus()}</Text>

            {isLobby && (
                <Stack direction={"column"} marginTop={"1em"} marginBottom={"1em"} gap={"0.5em"}>
                    {promptStartGame &&
                        <Button onClick={emitStartGame} isLoading={isLoading} loadingText={"Starting"} colorScheme={"blue"} size={"lg"}>Start game</Button>}

                    <Button onClick={handleEditSignature} variant={"outline"} colorScheme={"blue"}>
                        {player.signatureImageBase64 ? "Edit your signature" : "Draw your signature"}
                    </Button>
                </Stack>
            )}

            <PlayerScoreboard />
        </Box>
    );
}
