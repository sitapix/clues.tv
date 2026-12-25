import { Flex, IconButton, Modal, ModalContent } from "@chakra-ui/react";
import { type ReactNode, useRef } from "react";
import { FaTimes } from "react-icons/fa";

import { useBackButton } from "../../misc/back-button";

interface PlayerSheetProps {
    label: string;
    header: ReactNode;
    isOpen: boolean;
    onClose: () => void;
    children: ReactNode;
}

// covers the whole phone, because a window inside of a screen this small only wastes space
export default function PlayerSheet({ label, header, isOpen, onClose, children }: PlayerSheetProps) {
    useBackButton(isOpen, onClose);

    // otherwise it'd be the last button, which usually erases something or leaves the game
    const closeButtonRef = useRef<HTMLButtonElement>(null);

    return (
        <Modal motionPreset={"none"} size={"full"} isOpen={isOpen} onClose={onClose} initialFocusRef={closeButtonRef}>
            <ModalContent aria-label={label} className={"player-screen player-sheet"}>
                <Flex className={"player-sheet-header"}>
                    {header}
                    <IconButton ref={closeButtonRef} className={"secondary-button close-button"} aria-label={"Close"} icon={<FaTimes />} onClick={onClose} />
                </Flex>

                {children}
            </ModalContent>
        </Modal>
    );
}
