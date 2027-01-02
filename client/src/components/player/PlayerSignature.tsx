import { Box, Heading } from "@chakra-ui/react";
import type { SignaturePath } from "clues-shared";
import { useRef } from "react";

import PlayerSheet from "./PlayerSheet";
import { OptionalPanel } from "../common/ErrorBoundary";
import FitScreen from "../common/FitScreen";
import { lazyPart } from "../../misc/lazy-part";
import { useSavedSignature } from "../../misc/saved-signature";
import { useSession } from "../../session/session-context";

const SignatureEditor = lazyPart(() => import("./SignatureEditor"));

interface PlayerSignatureProps {
    isOpen: boolean;
    onClose: () => void;
}

// this covers up whatever they were doing instead of replacing it, so that they can go right back to it
export default function PlayerSignature({ isOpen, onClose }: PlayerSignatureProps) {
    const { sessionPlayers, ownPlayerID } = useSession();
    const player = sessionPlayers[ownPlayerID];
    const savedSignature = useSavedSignature();

    // the game doesn't wait for anyone to finish drawing. if it's their turn, they can pick this up again later
    const draftRef = useRef<SignaturePath[] | undefined>(undefined);

    const handleClose = () => {
        draftRef.current = undefined;
        onClose();
    };

    const hasSignature = !!(player?.signatureImageBase64 || savedSignature.imageBase64);

    return (
        <PlayerSheet
            label={"Your signature"}
            isOpen={isOpen}
            onClose={handleClose}
            header={
                <Heading as={"h2"} className={"title-text"} fontSize={"var(--text-title)"}>
                    {hasSignature ? "Edit" : "Draw"} your signature
                </Heading>
            }
        >
            <Box className={"player-sheet-body"}>
                <OptionalPanel>
                    <FitScreen>
                        <SignatureEditor
                            initialPaths={draftRef.current ?? (player?.signatureImageBase64 ? player.signatureCanvasPath : savedSignature.canvasPath)}
                            hasDraft={!!draftRef.current}
                            onDraw={paths => {
                                draftRef.current = paths;
                            }}
                            onSave={handleClose}
                        />
                    </FitScreen>
                </OptionalPanel>
            </Box>
        </PlayerSheet>
    );
}
