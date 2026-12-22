import { Box, Button, Flex, Heading, Modal, ModalContent, ModalOverlay, Tab, TabList, TabPanel, TabPanels, Tabs, Text } from "@chakra-ui/react";
import { DEFAULT_VOICE_SPEED, HostServerSocket, SessionState, VoiceType } from "jparty-shared";
import { useContext, useEffect, useState } from "react";
import { GoGear, GoX } from "react-icons/go";

import GameSettings from "./GameSettings";
import HostDisplaySettings from "./HostDisplaySettings";
import HostSoundSettings from "./HostSoundSettings";
import { LayoutContext } from "../common/Layout";
import MenuPanel_Credits from "../common/MenuPanel_Credits";
import MenuPanel_Debug from "../common/MenuPanel_Debug";
import MenuPanel_Feedback from "../common/MenuPanel_Feedback";
import { emitLeaveSession } from "../../misc/leave-session";
import { loadLocalVoice } from "../../misc/local-voice";
import { socket } from "../../misc/socket";
import { Layer } from "../../misc/ui-constants";

import "../../style/components/HostMenu.css";

// in the same order as they appear in the menu
export enum HostMenuSection {
    Sound,
    Display,
    CustomGame,
    Feedback,
    Credits,
    Debug
}

interface HostMenuProps {
    // the menu is closed when there isn't one
    section: HostMenuSection | undefined;
    setSection: (section: HostMenuSection | undefined) => void;
}

export default function HostMenu({ section, setSection }: HostMenuProps) {
    const context = useContext(LayoutContext);
    const [voiceType, setVoiceType] = useState(VoiceType.ModernMasculine);
    const [voiceSpeed, setVoiceSpeed] = useState(DEFAULT_VOICE_SPEED);
    const [modernVoicesDisabled, setModernVoicesDisabled] = useState(true);
    const [isConfirmingLeave, setIsConfirmingLeave] = useState(false);

    useEffect(() => {
        socket.on(HostServerSocket.UpdateVoiceType, handleUpdateVoiceType);
        socket.on(HostServerSocket.UpdateVoiceSpeed, setVoiceSpeed);

        return () => {
            socket.off(HostServerSocket.UpdateVoiceType, handleUpdateVoiceType);
            socket.off(HostServerSocket.UpdateVoiceSpeed, setVoiceSpeed);
        };
    }, []);

    const handleUpdateVoiceType = (voiceType: VoiceType, modernVoicesDisabled: boolean) => {
        setVoiceType(voiceType);

        // download the local voice ahead of time so that it's ready for its first line
        if (voiceType === VoiceType.LocalFeminine) {
            loadLocalVoice().catch(console.error);
        }

        setModernVoicesDisabled(modernVoicesDisabled);
    }

    const handleClose = () => {
        setSection(undefined);
        setIsConfirmingLeave(false);
    }

    const isLobby = context.sessionState === SessionState.Lobby;

    return (
        <>
            {/* the menu should always be within reach without getting in the way. the top of the screen belongs to the board while a game is in progress */}
            <Button id={"host-menu-button"} className={isLobby ? "in-lobby" : ""} onClick={() => setSection(HostMenuSection.Sound)}
                leftIcon={<GoGear size={"1.2em"} />} zIndex={context.debugMode ? Layer.Fixed : Layer.Middle}>
                Menu
            </Button>

            <Modal motionPreset={"none"} isOpen={section !== undefined} onClose={handleClose} isCentered>
                <ModalOverlay />
                <ModalContent className={"host-panel host-menu"} aria-label={"Menu"}>
                    <Tabs orientation={"vertical"} variant={"unstyled"} isLazy index={section ?? HostMenuSection.Sound} onChange={setSection}>
                        <Flex id={"host-menu-sidebar"}>
                            <Heading className={"title-text"} fontSize={"1.6em"}>Menu</Heading>

                            <TabList>
                                <Tab>Sound</Tab>
                                <Tab>Display</Tab>
                                <Tab>Custom game</Tab>
                                <Tab>Feedback</Tab>
                                <Tab>Credits</Tab>
                                {context.debugMode && <Tab>Debug</Tab>}
                            </TabList>

                            {/* as far away from everything else as possible */}
                            {context.sessionName && (
                                <Box id={"host-menu-leave"}>
                                    {isConfirmingLeave ? (
                                        <>
                                            <Text marginBottom={"0.6em"}>{context.isSpectator ? "Stop watching?" : "End this game for everyone?"}</Text>
                                            <Flex gap={"0.5em"}>
                                                <Button onClick={() => setIsConfirmingLeave(false)} className={"secondary-button"} size={"sm"} flex={1}>Stay</Button>
                                                <Button onClick={() => emitLeaveSession(false)} className={"danger-button"} size={"sm"} flex={1}>Leave</Button>
                                            </Flex>
                                        </>
                                    ) : (
                                        <>
                                            <Text className={"muted-text"} marginBottom={"0.6em"}>Game <b>{context.sessionName.toUpperCase()}</b></Text>
                                            <Button onClick={() => setIsConfirmingLeave(true)} className={"secondary-button"} size={"sm"} width={"100%"}>Leave game</Button>
                                        </>
                                    )}
                                </Box>
                            )}
                        </Flex>

                        <TabPanels>
                            <TabPanel><HostSoundSettings voiceType={voiceType} voiceSpeed={voiceSpeed} modernVoicesDisabled={modernVoicesDisabled} /></TabPanel>
                            <TabPanel><HostDisplaySettings /></TabPanel>
                            <TabPanel><GameSettings onCloseHostMenu={handleClose} /></TabPanel>
                            <TabPanel><Flex className={"setting-group"}><MenuPanel_Feedback /></Flex></TabPanel>
                            <TabPanel><MenuPanel_Credits /></TabPanel>
                            {context.debugMode && <TabPanel className={"debug-panel"}><Tabs><TabPanels><MenuPanel_Debug /></TabPanels></Tabs></TabPanel>}
                        </TabPanels>
                    </Tabs>

                    <button id={"host-menu-close"} aria-label={"Close menu"} onClick={handleClose}><GoX size={"1.6em"} /></button>
                </ModalContent>
            </Modal>
        </>
    );
}
