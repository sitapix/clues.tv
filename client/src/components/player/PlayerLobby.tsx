import { Box, Button, Flex, FormControl, FormErrorMessage, FormLabel, Heading, Input, Stack, Text } from "@chakra-ui/react";
import { clampVoiceSpeed, HostSocket, isSessionNameComplete, PlayerSocket, SESSION_NAME_LENGTH } from "clues-shared";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { isMobile, isTablet } from "react-device-detect";

import PlayerBackButton from "./PlayerBackButton";
import SessionNameInput from "../common/SessionNameInput";
import { useBackButton } from "../../misc/back-button";
import { getClientID } from "../../misc/client-utils";
import { isQAPlayer, qaPlayerName, qaSessionName } from "../../misc/qa-dashboard";
import { NO_AUTOFILL } from "../../misc/no-autofill";
import { socket } from "../../misc/socket";
import { focusField, useFocusOnMount } from "../../misc/still-page";
import { LocalStorageKey } from "../../misc/ui-constants";
import { useSession } from "../../session/session-context";
import { cancelHosting, goHome, sendSavedSignature, setSettingUpSolo, startHosting } from "../../session/session-store";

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
    const { joinCode } = useSession();
    const [sessionName, setSessionName] = useState(joinCode);
    const [playerName, setPlayerName] = useState<string>(localStorage[LocalStorageKey.PlayerName] || "");
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<LobbyError | undefined>();
    // the server knows exactly what's wrong
    const [errorMessage, setErrorMessage] = useState("");
    const didQAAutoJoinRef = useRef(false);
    const sessionNameRef = useRef<HTMLInputElement>(null);
    const playerNameRef = useRef<HTMLInputElement>(null);
    const didSubmitRef = useRef(false);

    // anyone who scanned the QR code already told us which game they want to join
    const [showSessionName, setShowSessionName] = useState(!joinCode);

    // starting a game of their own only takes a name
    const [isCreating, setIsCreating] = useState(false);

    // a tablet is large enough for everyone to look at
    const [isHosting, setIsHosting] = useState(false);
    const [didHostingFail, setDidHostingFail] = useState(false);

    // this page goes away as soon as there's a lobby to show instead
    useEffect(() => {
        if (!isHosting) {
            return;
        }

        const timeout = setTimeout(() => {
            cancelHosting();
            setIsHosting(false);
            setDidHostingFail(true);
        }, CONNECT_TIMEOUT_MS);

        return () => clearTimeout(timeout);
    }, [isHosting]);

    const host = () => {
        setIsHosting(true);
        setDidHostingFail(false);
        startHosting();
    };

    useFocusOnMount(playerNameRef, !showSessionName && !playerName);

    const canSubmit = (isCreating || isSessionNameComplete(sessionName)) && !!playerName.trim();

    // anyone who scanned a QR code already knows what they're here for
    const showChoices = !joinCode && !isCreating;

    useEffect(() => {
        if (!isQAPlayer || !qaSessionName || !qaPlayerName || didQAAutoJoinRef.current || localStorage[LocalStorageKey.SessionName]) {
            return;
        }

        // auto-join the QA session
        didQAAutoJoinRef.current = true;
        socket.emit(PlayerSocket.Connect, qaSessionName, getClientID(), qaPlayerName, () => {});
    }, []);

    // it's easier to fix a typo now than after typing in a name too
    useEffect(() => {
        if (!showSessionName || isCreating || !isSessionNameComplete(sessionName)) {
            return;
        }

        let isStale = false;

        socket.timeout(CONNECT_TIMEOUT_MS).emit(HostSocket.CheckSessionName, sessionName, (timeoutError: Error | null, exists: boolean) => {
            // if we can't find out, joining will
            if (isStale || timeoutError || exists || didSubmitRef.current) {
                return;
            }

            setErrorMessage(`Couldn't find a game with the code "${sessionName.toUpperCase()}". Check the host's screen and try again`);
            setError(LobbyError.SessionName);
        });

        return () => {
            isStale = true;
        };
    }, [sessionName, showSessionName, isCreating]);

    // take them right to what they need to fix. it could already be focused, which wouldn't select it again.
    // if we only just noticed while they were typing their name, moving them would put the rest of it in the wrong place
    useEffect(() => {
        if (error === LobbyError.SessionName && (didSubmitRef.current || document.activeElement !== playerNameRef.current)) {
            focusField(sessionNameRef.current);
            sessionNameRef.current?.select();
        }
    }, [error]);

    const emitCreatePhoneGame = () => {
        const voiceSpeed = clampVoiceSpeed(parseFloat(localStorage[LocalStorageKey.SoloVoiceSpeed]));

        socket
            .timeout(CONNECT_TIMEOUT_MS)
            .emit(HostSocket.CreatePhoneGame, getClientID(), playerName.trim(), voiceSpeed, (timeoutError: Error | null, success: boolean, message = "") => {
                setIsLoading(false);
                setErrorMessage(message);

                if (timeoutError) {
                    setError(LobbyError.Timeout);
                } else if (success) {
                    sendSavedSignature();
                    localStorage.setItem(LocalStorageKey.PlayerName, playerName.trim());
                } else {
                    setError(LobbyError.PlayerName);
                }
            });
    };

    const updateIsCreating = (newIsCreating: boolean) => {
        setIsCreating(newIsCreating);
        setError(undefined);
    };

    const goBack = () => {
        if (!isLoading) {
            updateIsCreating(false);
        }
    };

    // a phone doesn't have a home page to go back to. this is where it starts
    const canGoHome = !isMobile && !isQAPlayer;

    useBackButton(canGoHome, () => !isLoading && goHome(), true);
    useBackButton(isCreating, goBack);

    // an error is only about what they typed last time
    const updateSessionName = (newSessionName: string) => {
        didSubmitRef.current = false;
        setSessionName(newSessionName);
        setError(undefined);
    };

    const updatePlayerName = (newPlayerName: string) => {
        setPlayerName(newPlayerName);

        // there could still be something wrong with the code
        if (error !== LobbyError.SessionName) {
            setError(undefined);
        }
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();

        if (!canSubmit || isLoading || isHosting) {
            return;
        }

        didSubmitRef.current = true;
        setIsLoading(true);
        setError(undefined);

        if (isCreating) {
            emitCreatePhoneGame();
            return;
        }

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
                        sendSavedSignature();
                    } else if (resetSessionName) {
                        setShowSessionName(true);
                        setError(LobbyError.SessionName);
                    } else if (resetPlayerName) {
                        setError(LobbyError.PlayerName);
                    }
                }
            );
    };

    return (
        <Box className={showChoices ? "join-screen" : ""}>
            {isCreating ? (
                <PlayerBackButton label={"Back"} isDisabled={isLoading} onClick={goBack} />
            ) : (
                canGoHome && <PlayerBackButton label={"Back"} isDisabled={isLoading} onClick={goHome} />
            )}

            <Heading fontSize={"var(--text-huge)"} className={"logo-text"}>
                Clues!
            </Heading>
            <Text className={"join-hint"}>
                {isCreating ? (
                    "Everyone plays on their own phone. You'll get a code to share"
                ) : showSessionName ? (
                    "Enter the game code from the host's screen"
                ) : (
                    <>
                        Joining game <b>{sessionName.toUpperCase()}</b>
                    </>
                )}
            </Text>

            <form onSubmit={handleSubmit}>
                <Stack direction={"column"} gap={"var(--space-apart)"} marginTop={"var(--space-apart)"}>
                    {showSessionName && !isCreating && (
                        <FormControl isInvalid={error === LobbyError.SessionName}>
                            <FormLabel>Game code</FormLabel>
                            <SessionNameInput
                                value={sessionName}
                                onChange={updateSessionName}
                                inputRef={sessionNameRef}
                                placeholder={`Enter ${SESSION_NAME_LENGTH}-letter code`}
                                autoFocus={!sessionName}
                                enterKeyHint={"next"}
                            />
                            <FormErrorMessage className={"error-text"}>{errorMessage}</FormErrorMessage>
                        </FormControl>
                    )}

                    <FormControl isInvalid={error === LobbyError.PlayerName}>
                        <PlayerNameLabel playerName={playerName} />
                        <Input
                            ref={playerNameRef}
                            value={playerName}
                            onChange={e => updatePlayerName(e.target.value)}
                            placeholder={"Enter your name"}
                            maxLength={MAX_PLAYER_NAME_LENGTH}
                            autoCapitalize={"words"}
                            {...NO_AUTOFILL}
                            autoCorrect={"off"}
                            spellCheck={false}
                            enterKeyHint={"go"}
                        />
                        <FormErrorMessage className={"error-text"}>{errorMessage}</FormErrorMessage>
                    </FormControl>

                    <Button
                        type={"submit"}
                        isDisabled={!canSubmit}
                        isLoading={isLoading}
                        loadingText={isCreating ? "Getting ready" : "Joining"}
                        className={"primary-button"}
                    >
                        {isCreating ? "Get a code" : "Join game"}
                    </Button>
                    {error === LobbyError.Timeout && (
                        <Text role={"alert"} className={"error-text"}>
                            Couldn't reach the server. Try again in a moment
                        </Text>
                    )}
                </Stack>
            </form>

            {showChoices && <Text className={"or-line"}>or</Text>}

            {showChoices && (
                <Box>
                    <Button onClick={() => updateIsCreating(true)} isDisabled={isHosting} className={"secondary-button"} width={"100%"}>
                        Start a game with friends
                    </Button>
                    <Text className={"or-line"}>or</Text>
                    <Button onClick={() => setSettingUpSolo(true)} isDisabled={isHosting} className={"secondary-button"} width={"100%"}>
                        Play solo
                    </Button>
                    {isTablet && (
                        <>
                            <Text className={"or-line"}>or</Text>
                            <Button onClick={host} isLoading={isHosting} loadingText={"Getting a code"} className={"secondary-button"} width={"100%"}>
                                Use this as the big screen
                            </Button>
                            {didHostingFail && (
                                <Text role={"alert"} marginTop={"var(--space-together)"} className={"error-text"}>
                                    Couldn't reach the server. Try again in a moment
                                </Text>
                            )}
                        </>
                    )}
                    {isMobile && !isTablet && (
                        <Text className={"muted-text join-tv-hint"}>
                            Have a TV? Open <b>{window.location.host}</b> on it to play on the big screen
                        </Text>
                    )}
                </Box>
            )}
        </Box>
    );
}
