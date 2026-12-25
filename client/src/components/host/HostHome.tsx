import { Box, Button, Flex, Heading, Text } from "@chakra-ui/react";
import { HostSocket, isSessionNameComplete, SESSION_NAME_LENGTH } from "clues-shared";
import { type FormEvent, useEffect, useState } from "react";

import SessionNameInput from "../common/SessionNameInput";
import { getClientID } from "../../misc/client-utils";
import { socket } from "../../misc/socket";
import { cancelHosting, setSettingUpSolo, startHosting, startJoining } from "../../session/session-store";

import "../../style/components/HostHome.css";

const REQUEST_TIMEOUT_MS = 8000;
const TIMEOUT_MESSAGE = "Couldn't reach the server. Try again in a moment";

const HomeRequest = {
    Host: 0,
    Join: 1,
    Watch: 2
} as const;

type HomeRequest = (typeof HomeRequest)[keyof typeof HomeRequest];

// the first thing that anyone sees on a computer or a TV. plenty of people only want to look around, so nothing here needs the server until they pick something
export default function HostHome() {
    const [code, setCode] = useState("");
    const [request, setRequest] = useState<HomeRequest | undefined>();
    const [hostError, setHostError] = useState("");
    const [codeError, setCodeError] = useState("");

    const isBusy = request !== undefined;
    const isHosting = request === HomeRequest.Host;

    // this page goes away as soon as there's a lobby to show instead
    useEffect(() => {
        if (!isHosting) {
            return;
        }

        const timeout = setTimeout(() => {
            cancelHosting();
            setRequest(undefined);
            setHostError(TIMEOUT_MESSAGE);
        }, REQUEST_TIMEOUT_MS);

        return () => clearTimeout(timeout);
    }, [isHosting]);

    const host = () => {
        setRequest(HomeRequest.Host);
        setHostError("");
        setCodeError("");
        startHosting();
    };

    const updateCode = (newCode: string) => {
        setCode(newCode);
        setCodeError("");
    };

    const startCodeRequest = (newRequest: HomeRequest) => {
        setRequest(newRequest);
        setHostError("");
        setCodeError("");
    };

    const join = (e: FormEvent) => {
        e.preventDefault();

        const sessionName = code.trim();
        if (!isSessionNameComplete(sessionName) || isBusy) {
            return;
        }

        startCodeRequest(HomeRequest.Join);

        // it's easier to fix a typo here than after typing in a name too
        socket.timeout(REQUEST_TIMEOUT_MS).emit(HostSocket.CheckSessionName, sessionName, (timeoutError: Error | null, exists: boolean) => {
            setRequest(undefined);

            if (timeoutError) {
                setCodeError(TIMEOUT_MESSAGE);
            } else if (exists) {
                startJoining(sessionName);
            } else {
                setCodeError(`Couldn't find a game with the code "${sessionName.toUpperCase()}"`);
            }
        });
    };

    const watch = () => {
        startCodeRequest(HomeRequest.Watch);

        socket
            .timeout(REQUEST_TIMEOUT_MS)
            .emit(HostSocket.AttemptSpectate, code.trim(), getClientID(), (timeoutError: Error | null, success: boolean, errorMessage = "") => {
                if (timeoutError) {
                    cancelHosting();
                }

                // if it worked, that game is on its way
                if (timeoutError || !success) {
                    setRequest(undefined);
                    setCodeError(timeoutError ? TIMEOUT_MESSAGE : errorMessage);
                }
            });
    };

    return (
        <Box id={"host-home"} className={"host-panel"}>
            <Box id={"home-header"}>
                <Heading className={"logo-text"}>Clues!</Heading>
                <Text className={"title-text"} fontSize={"1.6em"}>
                    A free couch co-op trivia game
                </Text>
            </Box>

            <Flex id={"home-choices"}>
                <Flex className={"home-box"}>
                    <Heading className={"title-text"} fontSize={"2.25em"}>
                        Start a game
                    </Heading>
                    <Text className={"muted-text"}>The board goes on this screen, and everyone plays on their own phone</Text>

                    <Flex className={"home-actions"}>
                        <Button
                            onClick={host}
                            isDisabled={isBusy && !isHosting}
                            isLoading={isHosting}
                            loadingText={"Getting a code"}
                            className={"primary-button"}
                            size={"lg"}
                        >
                            Host a game
                        </Button>
                        <Button onClick={() => setSettingUpSolo(true)} isDisabled={isBusy} className={"secondary-button"} size={"lg"}>
                            Play solo on this computer
                        </Button>
                    </Flex>

                    {hostError && (
                        <Text role={"alert"} className={"home-error"}>
                            {hostError}
                        </Text>
                    )}
                </Flex>

                <form className={"home-box"} onSubmit={join}>
                    <Heading className={"title-text"} fontSize={"2.25em"}>
                        Have a code?
                    </Heading>
                    <Text className={"muted-text"}>Join to play on this computer, or watch to see the board here too</Text>

                    <Flex className={"home-actions"}>
                        <SessionNameInput
                            aria-label={"Game code"}
                            placeholder={`${SESSION_NAME_LENGTH}-letter code`}
                            value={code}
                            onChange={updateCode}
                            isInvalid={!!codeError}
                            enterKeyHint={"go"}
                            size={"lg"}
                        />
                        <Flex gap={"0.75em"}>
                            <Button
                                type={"submit"}
                                isDisabled={!isSessionNameComplete(code) || (isBusy && request !== HomeRequest.Join)}
                                isLoading={request === HomeRequest.Join}
                                className={"primary-button"}
                                size={"lg"}
                                flex={1}
                            >
                                Join
                            </Button>
                            <Button
                                onClick={watch}
                                isDisabled={!isSessionNameComplete(code) || (isBusy && request !== HomeRequest.Watch)}
                                isLoading={request === HomeRequest.Watch}
                                className={"secondary-button"}
                                size={"lg"}
                                flex={1}
                            >
                                Watch
                            </Button>
                        </Flex>
                    </Flex>

                    {codeError && (
                        <Text role={"alert"} className={"home-error"}>
                            {codeError}
                        </Text>
                    )}
                </form>
            </Flex>
        </Box>
    );
}
