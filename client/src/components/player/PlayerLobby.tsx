import { Box, Button, Flex, FormControl, FormErrorMessage, FormLabel, Heading, Input, Stack, Text } from "@chakra-ui/react";
import { PlayerSocket, SESSION_NAME_LENGTH } from "jparty-shared";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { isMobile } from "react-device-detect";

import PlayerBackButton from "./PlayerBackButton";
import SessionNameInput from "../common/SessionNameInput";
import { getClientID, joinSessionName } from "../../misc/client-utils";
import { emitLeaveSession } from "../../misc/leave-session";
import { isQAPlayer, qaPlayerName, qaSessionName } from "../../misc/qa-dashboard";
import { socket } from "../../misc/socket";
import { LocalStorageKey } from "../../misc/ui-constants";
import { setSettingUpSolo } from "../../session/session-store";

export const MAX_PLAYER_NAME_LENGTH = 20;
const CONNECT_TIMEOUT_MS = 8000;

const LobbyError = {
    SessionName: 0,
    PlayerName: 1,
    Timeout: 2
} as const;

type LobbyError = (typeof LobbyError)[keyof typeof LobbyError];

// also counts down how many letters they have left
export function PlayerNameLabel({ playerName }: { playerName: string }) {
    return (
        <Flex justifyContent={"space-between"}>
            <FormLabel>Your name</FormLabel>
            <Text className={"muted-text"} aria-hidden={true}>
                {MAX_PLAYER_NAME_LENGTH - playerName.length}
            </Text>
        </Flex>
    );
}

export default function PlayerLobby() {
    const [sessionName, setSessionName] = useState(joinSessionName);
    const [playerName, setPlayerName] = useState<string>(localStorage[LocalStorageKey.PlayerName] || "");
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<LobbyError | undefined>();
    // the server knows exactly what's wrong
    const [errorMessage, setErrorMessage] = useState("");
    const didQAAutoJoinRef = useRef(false);

    // anyone who scanned the QR code already told us which game they want to join
    const [showSessionName, setShowSessionName] = useState(!joinSessionName);

    const canSubmit = !!sessionName.trim() && !!playerName.trim();

    useEffect(() => {
        if (!isQAPlayer || !qaSessionName || !qaPlayerName || didQAAutoJoinRef.current || localStorage[LocalStorageKey.SessionName]) {
            return;
        }

        // auto-join the QA session
        didQAAutoJoinRef.current = true;
        socket.emit(PlayerSocket.Connect, qaSessionName, getClientID(), qaPlayerName, () => {});
    }, []);

    const emitConnect = (e: FormEvent) => {
        e.preventDefault();

        if (!canSubmit || isLoading) {
            return;
        }

        setIsLoading(true);
        setError(undefined);

        socket
            .timeout(CONNECT_TIMEOUT_MS)
            .emit(
                PlayerSocket.Connect,
                sessionName.trim(),
                getClientID(),
                playerName.trim(),
                (timeoutError: Error | null, resetSessionName: boolean, resetPlayerName: boolean, message = "") => {
                    setIsLoading(false);
                    setErrorMessage(message);

                    if (timeoutError) {
                        setError(LobbyError.Timeout);
                    } else if (resetSessionName && resetPlayerName) {
                        // success! remember their name for next time
                        localStorage.setItem(LocalStorageKey.PlayerName, playerName.trim());
                    } else if (resetSessionName) {
                        setShowSessionName(true);
                        setError(LobbyError.SessionName);
                    } else if (resetPlayerName) {
                        setError(LobbyError.PlayerName);
                    }
                }
            );
    };

    const switchToHost = () => {
        localStorage.removeItem(LocalStorageKey.IsPlayer);
        emitLeaveSession(true);
    };

    return (
        <Box>
            {!isMobile && <PlayerBackButton label={"Host a game"} onClick={switchToHost} />}

            <Heading fontSize={"3em"} className={"logo-text"}>
                jparty!
            </Heading>
            <Text>
                {showSessionName ? (
                    "Enter the game code from the host's screen"
                ) : (
                    <>
                        Joining game <b>{sessionName.toUpperCase()}</b>
                    </>
                )}
            </Text>

            <form onSubmit={emitConnect}>
                <Stack direction={"column"} gap={"1em"} marginTop={"1em"}>
                    {showSessionName && (
                        <FormControl isInvalid={error === LobbyError.SessionName}>
                            <FormLabel>Game code</FormLabel>
                            <SessionNameInput
                                value={sessionName}
                                onChange={setSessionName}
                                placeholder={`Enter ${SESSION_NAME_LENGTH}-letter code`}
                                size={"lg"}
                                autoFocus={!sessionName}
                                enterKeyHint={"next"}
                            />
                            <FormErrorMessage className={"error-text"}>{errorMessage}</FormErrorMessage>
                        </FormControl>
                    )}

                    <FormControl isInvalid={error === LobbyError.PlayerName}>
                        <PlayerNameLabel playerName={playerName} />
                        <Input
                            value={playerName}
                            onChange={e => setPlayerName(e.target.value)}
                            placeholder={"Enter your name"}
                            size={"lg"}
                            maxLength={MAX_PLAYER_NAME_LENGTH}
                            autoFocus={!showSessionName && !playerName}
                            autoCapitalize={"words"}
                            autoComplete={"off"}
                            autoCorrect={"off"}
                            spellCheck={false}
                            enterKeyHint={"go"}
                        />
                        <FormErrorMessage className={"error-text"}>{errorMessage}</FormErrorMessage>
                    </FormControl>

                    <Button type={"submit"} isDisabled={!canSubmit} isLoading={isLoading} loadingText={"Joining"} className={"primary-button"} size={"lg"}>
                        Join game
                    </Button>
                    {error === LobbyError.Timeout && (
                        <Text role={"alert"} className={"error-text"}>
                            Couldn't reach the server. Try again in a moment
                        </Text>
                    )}
                </Stack>
            </form>

            {/* anyone who scanned a QR code already knows what they're here for */}
            {!joinSessionName && (
                <Box marginTop={"2em"}>
                    <Text className={"muted-text"} marginBottom={"0.6em"}>
                        Nobody around? You don't need a big screen for this
                    </Text>
                    <Button onClick={() => setSettingUpSolo(true)} className={"secondary-button"} width={"100%"}>
                        Play solo
                    </Button>
                </Box>
            )}

            {/* the same goes for this */}
            {isMobile && !joinSessionName && (
                <Text className={"muted-text"} marginTop={"1.5em"} fontSize={"0.9em"}>
                    Playing with friends? Open <b>{window.location.host}</b> on a computer or TV to host a game
                </Text>
            )}
        </Box>
    );
}
