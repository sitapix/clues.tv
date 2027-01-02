import { Box, Button, Flex, Heading, Select, Tabs, TabList, TabPanel, TabPanels, Tab, Text, useDisclosure } from "@chakra-ui/react";
import { getEnumName, getEnumValues, isEnumValue, PlayerState } from "clues-shared";
import { useState } from "react";
import { PiListBold, PiSignOutBold } from "react-icons/pi";

import PlayerSheet from "./PlayerSheet";
import { OptionalPanel } from "../common/ErrorBoundary";
import FitScreen from "../common/FitScreen";
import { useBackButton } from "../../misc/back-button";
import { DebugCommand, handleDebugCommand } from "../../misc/debug-command";
import { lazyPart } from "../../misc/lazy-part";
import { emitLeaveSession } from "../../misc/leave-session";
import { Layer } from "../../misc/ui-constants";
import { useSession } from "../../session/session-context";

const PlayerSettings = lazyPart(() => import("./PlayerSettings"));
const SoloSoundSettings = lazyPart(() => import("./SoloSoundSettings"));
const MenuPanel_Help = lazyPart(() => import("../common/MenuPanel_Help"));
const MenuPanel_Debug = lazyPart(() => import("../common/MenuPanel_Debug"), { preload: false });

interface PlayerMenuProps {
    onEditSignature: () => void;
    // what everyone's waiting for us to do, if there's anything
    turnLabel: string | undefined;
}

export default function PlayerMenu({ onEditSignature, turnLabel }: PlayerMenuProps) {
    const context = useSession();
    const { isOpen, onOpen, onClose } = useDisclosure();
    const [tabIndex, setTabIndex] = useState(0);
    const [isAskingToLeave, setIsAskingToLeave] = useState(false);

    // whichever phone makes the noise. there's already music while they're setting up a solo game
    const hasSound = context.isPhoneHost || context.isSettingUpSolo;
    const gameCode = (
        <>
            You're in game <b>{context.sessionName.toUpperCase()}</b>
        </>
    );
    const gameInfo = context.isSolo ? "You're playing solo" : gameCode;

    // a game is easy to leave by accident, and everyone else would have to wait. so make sure that they meant it
    const askToLeave = () => setIsAskingToLeave(true);
    const stay = () => setIsAskingToLeave(false);
    useBackButton(context.isPlayer && !!context.sessionName, askToLeave, true);

    // whatever interrupts them needs to be right there when they're done, instead of behind a menu
    const editSignature = () => {
        onClose();
        onEditSignature();
    };

    const debugPlayerStateSelect = (
        <Select
            value={context.sessionPlayers.socket1?.state}
            _hover={{ opacity: 1 }}
            onChange={e => {
                const state = parseInt(e.target.value, 10);
                if (isEnumValue(PlayerState, state)) {
                    handleDebugCommand(DebugCommand.UpdatePlayerState, state);
                }
            }}
        >
            {getEnumValues(PlayerState).map(state => (
                <option key={state} value={state}>
                    {getEnumName(PlayerState, state)}
                </option>
            ))}
        </Select>
    );

    const zIndex = context.debugMode ? Layer.Debug : Layer.Middle;

    return (
        <>
            <Button onClick={onOpen} zIndex={zIndex} className={"menu-button"} aria-label={"Menu"}>
                <PiListBold />
            </Button>

            {/* this is empty until the menu opens, so it shouldn't take up any space next to the button */}
            <Tabs index={tabIndex} onChange={setTabIndex} variant={"unstyled"} isLazy position={"absolute"}>
                <PlayerSheet
                    label={"Menu"}
                    isOpen={isOpen && !isAskingToLeave}
                    onClose={onClose}
                    header={
                        <TabList className={"player-sheet-tabs"}>
                            <Tab>Settings</Tab>
                            {hasSound && <Tab>Sound</Tab>}
                            <Tab>Help</Tab>
                            {context.debugMode && <Tab>Debug</Tab>}
                        </TabList>
                    }
                >
                    <OptionalPanel key={tabIndex} fallback={<Box className={"player-sheet-body"} />}>
                        <TabPanels className={"player-sheet-body"}>
                            <TabPanel>
                                <FitScreen>
                                    <PlayerSettings onEditSignature={editSignature} />
                                </FitScreen>
                            </TabPanel>
                            {hasSound && (
                                <TabPanel>
                                    <FitScreen>
                                        <SoloSoundSettings />
                                    </FitScreen>
                                </TabPanel>
                            )}
                            {/* there's too much to read here to shrink it, so this one scrolls */}
                            <TabPanel>
                                <MenuPanel_Help hasCredits />
                            </TabPanel>

                            {/* no player will ever see this one, so it's allowed to scroll */}
                            {context.debugMode && (
                                <TabPanel className={"debug-panel"}>
                                    <Tabs>
                                        <TabPanels>
                                            <MenuPanel_Debug customDebugElement={debugPlayerStateSelect} />
                                        </TabPanels>
                                    </Tabs>
                                </TabPanel>
                            )}
                        </TabPanels>
                    </OptionalPanel>

                    {/* keep the way back in reach even when the settings have to scroll */}
                    {context.sessionName && (
                        <Flex className={"player-menu-actions"}>
                            <Text role={"status"} className={turnLabel ? "gold-text" : "muted-text"}>
                                {turnLabel ?? (tabIndex === 0 && gameInfo)}
                            </Text>
                            <Button onClick={onClose} className={"primary-button"}>
                                Back to game
                            </Button>
                            {tabIndex === 0 && (
                                <Button onClick={askToLeave} aria-haspopup={"dialog"} className={"secondary-button leave-game"}>
                                    <PiSignOutBold aria-hidden />
                                    Leave game
                                </Button>
                            )}
                        </Flex>
                    )}
                </PlayerSheet>
            </Tabs>

            {/* the final tap is away from the first one, so a double tap can't leave the game */}
            <PlayerSheet label={"Leave this game?"} isOpen={isAskingToLeave} onClose={stay} header={null}>
                <Flex className={"player-sheet-body"} alignItems={"center"}>
                    <Box className={"leave-confirmation"}>
                        <Heading as={"h2"} className={"title-text"} fontSize={"var(--text-title)"}>
                            Leave this game?
                        </Heading>
                        <Text className={"muted-text"}>{context.isSolo ? "This ends your solo game" : gameCode}</Text>
                        <Flex gap={"var(--space-together)"}>
                            <Button onClick={stay} className={"primary-button"} flex={1}>
                                Stay
                            </Button>
                            <Button onClick={() => emitLeaveSession(!context.isSolo)} className={"danger-button"} flex={1}>
                                Leave game
                            </Button>
                        </Flex>
                    </Box>
                </Flex>
            </PlayerSheet>
        </>
    );
}
