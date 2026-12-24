import { Button, Flex, Heading, Select, Tabs, TabList, TabPanel, TabPanels, Tab, useDisclosure } from "@chakra-ui/react";
import { getEnumName, getEnumValues, isEnumValue, PlayerState } from "clues-shared";
import { useState } from "react";

import PlayerSettings from "./PlayerSettings";
import PlayerSheet from "./PlayerSheet";
import SoloSoundSettings from "./SoloSoundSettings";
import FitScreen from "../common/FitScreen";
import MenuPanel_Credits from "../common/MenuPanel_Credits";
import MenuPanel_Debug from "../common/MenuPanel_Debug";
import MenuPanel_Help from "../common/MenuPanel_Help";
import { useBackButton } from "../../misc/back-button";
import { DebugCommand, handleDebugCommand } from "../../misc/debug-command";
import { emitLeaveSession } from "../../misc/leave-session";
import { Layer } from "../../misc/ui-constants";
import { useSession } from "../../session/session-context";

export default function PlayerMenu() {
    const context = useSession();
    const { isOpen, onOpen, onClose } = useDisclosure();
    const [tabIndex, setTabIndex] = useState(0);
    const [isAskingToLeave, setIsAskingToLeave] = useState(false);

    // whichever phone makes the noise. there's already music while they're setting up a solo game
    const hasSound = context.isPhoneHost || context.isSettingUpSolo;

    // a game is easy to leave by accident, and everyone else would have to wait. so make sure that they meant it
    useBackButton(context.isPlayer && !!context.sessionName, () => setIsAskingToLeave(true), true);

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

    const zIndex = context.debugMode ? Layer.Fixed : Layer.Middle;

    return (
        <>
            <Button onClick={onOpen} zIndex={zIndex} className={"menu-button"} width={"4.25rem"}>
                Menu
            </Button>

            {/* this is empty until the menu opens, so it shouldn't take up any space next to the button */}
            <Tabs index={tabIndex} onChange={setTabIndex} variant={"unstyled"} isLazy position={"absolute"}>
                <PlayerSheet
                    label={"Menu"}
                    isOpen={isOpen}
                    onClose={onClose}
                    header={
                        <TabList className={"player-sheet-tabs"}>
                            <Tab>Settings</Tab>
                            {hasSound && <Tab>Sound</Tab>}
                            <Tab>Help</Tab>
                            <Tab>Credits</Tab>
                            {context.debugMode && <Tab>Debug</Tab>}
                        </TabList>
                    }
                >
                    <TabPanels className={"player-sheet-body"}>
                        <TabPanel>
                            <FitScreen>
                                <PlayerSettings />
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
                            <MenuPanel_Help />
                        </TabPanel>
                        <TabPanel>
                            <FitScreen>
                                <MenuPanel_Credits />
                            </FitScreen>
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
                </PlayerSheet>
            </Tabs>

            <PlayerSheet
                label={"Leave this game?"}
                isOpen={isAskingToLeave}
                onClose={() => setIsAskingToLeave(false)}
                header={
                    <Heading as={"h2"} className={"title-text"} fontSize={"1.4em"}>
                        Leave this game?
                    </Heading>
                }
            >
                <Flex className={"player-sheet-body"} direction={"column"} gap={"0.75em"} paddingTop={"1em"}>
                    <Button onClick={() => setIsAskingToLeave(false)} className={"primary-button"} size={"lg"} flexShrink={0}>
                        Keep playing
                    </Button>
                    <Button onClick={() => emitLeaveSession(!context.isSolo)} className={"danger-button"} size={"lg"} flexShrink={0}>
                        Leave game
                    </Button>
                </Flex>
            </PlayerSheet>
        </>
    );
}
