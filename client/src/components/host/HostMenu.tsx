import { Box, Button, Flex, Heading, Tab, TabList, TabPanel, TabPanels, Tabs, Text } from "@chakra-ui/react";
import { HostSocket, isEnumValue, SessionState } from "clues-shared";
import { useState } from "react";
import { GoGear, GoScreenFull, GoX } from "react-icons/go";

import { OptionalPanel } from "../common/ErrorBoundary";
import MenuWindow from "../common/MenuWindow";
import { useBackButton } from "../../misc/back-button";
import { useFullscreen } from "../../misc/fullscreen";
import { lazyPart } from "../../misc/lazy-part";
import { emitLeaveSession } from "../../misc/leave-session";
import { socket } from "../../misc/socket";
import { Layer } from "../../misc/ui-constants";
import { useSession } from "../../session/session-context";

import "../../style/components/HostMenu.css";

const GameSettings = lazyPart(() => import("./GameSettings"));
const HostDisplaySettings = lazyPart(() => import("./HostDisplaySettings"));
const HostPlayers = lazyPart(() => import("./HostPlayers"));
const HostSoundSettings = lazyPart(() => import("./HostSoundSettings"));
const MenuPanel_Credits = lazyPart(() => import("../common/MenuPanel_Credits"));
const MenuPanel_Debug = lazyPart(() => import("../common/MenuPanel_Debug"), { preload: false });
const MenuPanel_Help = lazyPart(() => import("../common/MenuPanel_Help"));

// in the same order as they appear in the menu
export const HostMenuSection = {
    Players: 0,
    Sound: 1,
    Display: 2,
    CustomGame: 3,
    Help: 4,
    Credits: 5,
    Debug: 6
} as const;

export type HostMenuSection = (typeof HostMenuSection)[keyof typeof HostMenuSection];

interface HostMenuProps {
    // the menu is closed when there isn't one
    section: HostMenuSection | undefined;
    setSection: (section: HostMenuSection | undefined) => void;
}

export default function HostMenu({ section, setSection }: HostMenuProps) {
    const context = useSession();
    const { canUseFullscreen, isFullscreen, toggleFullscreen } = useFullscreen();
    const [isConfirmingLeave, setIsConfirmingLeave] = useState(false);

    const handleClose = () => {
        setSection(undefined);
        setIsConfirmingLeave(false);
    };

    const isLobby = context.sessionState === SessionState.Lobby;
    const isInGame = !isLobby && context.sessionState !== SessionState.GameOver;

    // the server is in charge of these settings, and there's nothing to change without a game
    const needsGame = { isDisabled: context.isAtHome, hidden: context.isAtHome };

    const askToLeave = () => {
        setSection(HostMenuSection.Players);
        setIsConfirmingLeave(true);
    };

    // there's nothing to lose in the lobby yet
    useBackButton(isInGame, askToLeave, true);
    useBackButton(section !== undefined, handleClose);

    const emitPause = () => {
        socket.emit(HostSocket.UpdatePaused, true);
        handleClose();
    };

    return (
        <>
            {/* the menu should always be within reach without getting in the way. the top of the screen belongs to the board while a game is in progress */}
            <Flex id={"host-buttons"} className={isLobby ? "in-lobby" : ""} zIndex={context.debugMode && section === undefined ? Layer.Debug : Layer.Middle}>
                {isLobby && canUseFullscreen && !isFullscreen && (
                    <Button onClick={toggleFullscreen} leftIcon={<GoScreenFull size={"1.2em"} />}>
                        <span>Fullscreen</span>
                    </Button>
                )}

                <Button
                    onClick={() => setSection(isInGame ? HostMenuSection.Players : context.isAtHome ? HostMenuSection.Display : HostMenuSection.Sound)}
                    leftIcon={<GoGear size={"1.2em"} />}
                >
                    <span>Menu</span>
                </Button>
            </Flex>

            <MenuWindow label={"Menu"} className={"host-panel host-menu"} isOpen={section !== undefined} onClose={handleClose}>
                <Tabs
                    orientation={"vertical"}
                    variant={"unstyled"}
                    isLazy
                    index={section ?? HostMenuSection.Sound}
                    onChange={index => isEnumValue(HostMenuSection, index) && setSection(index)}
                >
                    <Flex id={"host-menu-sidebar"}>
                        <Heading className={"title-text"} fontSize={"1.6em"}>
                            Menu
                        </Heading>

                        <TabList>
                            <Tab {...needsGame}>Players</Tab>
                            <Tab {...needsGame}>Sound</Tab>
                            <Tab>Display</Tab>
                            <Tab {...needsGame}>Custom game</Tab>
                            <Tab>Help</Tab>
                            <Tab>Credits</Tab>
                            {context.debugMode && <Tab>Debug</Tab>}
                        </TabList>

                        {/* as far away from everything else as possible */}
                        {context.sessionName && (
                            <Box id={"host-menu-leave"}>
                                {isInGame && !context.isSpectator && !isConfirmingLeave && (
                                    <Button onClick={emitPause} className={"primary-button"} size={"sm"} width={"100%"} marginBottom={"1.25em"}>
                                        Pause game
                                    </Button>
                                )}

                                {isConfirmingLeave ? (
                                    <>
                                        <Text marginBottom={"0.6em"}>{context.isSpectator ? "Stop watching?" : "End this game for everyone?"}</Text>
                                        <Flex gap={"0.5em"}>
                                            <Button onClick={() => setIsConfirmingLeave(false)} className={"secondary-button"} size={"sm"} flex={1}>
                                                Stay
                                            </Button>
                                            <Button onClick={() => emitLeaveSession(false)} className={"danger-button"} size={"sm"} flex={1}>
                                                Leave
                                            </Button>
                                        </Flex>
                                    </>
                                ) : (
                                    <>
                                        <Text className={"muted-text"} marginBottom={"0.6em"}>
                                            Game <b>{context.sessionName.toUpperCase()}</b>
                                        </Text>
                                        <Button onClick={() => setIsConfirmingLeave(true)} className={"secondary-button"} size={"sm"} width={"100%"}>
                                            Leave game
                                        </Button>
                                    </>
                                )}
                            </Box>
                        )}
                    </Flex>

                    <OptionalPanel key={section}>
                        <TabPanels>
                            <TabPanel>
                                <HostPlayers />
                            </TabPanel>
                            <TabPanel>
                                <HostSoundSettings />
                            </TabPanel>
                            <TabPanel>
                                <HostDisplaySettings />
                            </TabPanel>
                            <TabPanel>
                                <GameSettings onCloseHostMenu={handleClose} />
                            </TabPanel>
                            <TabPanel>
                                <MenuPanel_Help />
                            </TabPanel>
                            <TabPanel>
                                <MenuPanel_Credits />
                            </TabPanel>
                            {context.debugMode && (
                                <TabPanel className={"debug-panel"}>
                                    <Tabs>
                                        <TabPanels>
                                            <MenuPanel_Debug />
                                        </TabPanels>
                                    </Tabs>
                                </TabPanel>
                            )}
                        </TabPanels>
                    </OptionalPanel>
                </Tabs>

                <button type={"button"} id={"host-menu-close"} aria-label={"Close menu"} onClick={handleClose}>
                    <GoX size={"1.6em"} />
                </button>
            </MenuWindow>
        </>
    );
}
