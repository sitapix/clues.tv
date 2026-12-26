import { Box, Button, Flex, Heading, IconButton, Text } from "@chakra-ui/react";
import type { SignaturePath } from "clues-shared";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FaRedo, FaTrash, FaUndo } from "react-icons/fa";
import { ReactSketchCanvas, type ReactSketchCanvasRef } from "react-sketch-canvas";

import PlayerSheet from "./PlayerSheet";
import FitScreen from "../common/FitScreen";
import { isSignatureTooDetailed, useSavedSignature } from "../../misc/saved-signature";
import { useSession } from "../../session/session-context";
import { updateSignature } from "../../session/session-store";

// one-off: this gets saved with the drawing, so it can't be the name of a color. it's the same one as --signature-ink
const INK_COLOR = "#f2f6ff";

// strokes are saved in pixels, so everyone draws on a canvas of the same size. it's only scaled up to fill the screen, which means that
// a signature still looks the same if it's edited on a different screen, or if the phone gets turned around
const CANVAS_WIDTH_PX = 288;
const CANVAS_HEIGHT_PX = 192;

interface SignatureEditorProps {
    initialPaths: SignaturePath[];
    hasDraft: boolean;
    onDraw: (paths: SignaturePath[]) => void;
    onSave: () => void;
}

function SignatureEditor({ initialPaths, hasDraft, onDraw, onSave }: SignatureEditorProps) {
    const canvasRef = useRef<ReactSketchCanvasRef>(null);
    const didLoadSignatureRef = useRef(false);

    const spaceRef = useRef<HTMLDivElement>(null);
    const [scale, setScale] = useState(1);

    useLayoutEffect(() => {
        const space = spaceRef.current;
        if (!space) {
            return;
        }

        const measure = () => setScale(Math.min(space.clientWidth / CANVAS_WIDTH_PX, space.clientHeight / CANVAS_HEIGHT_PX));
        measure();

        const resizeObserver = new ResizeObserver(measure);
        resizeObserver.observe(space);
        return () => resizeObserver.disconnect();
    }, []);

    const [hasChanges, setHasChanges] = useState(hasDraft);
    const [isTooDetailed, setIsTooDetailed] = useState(false);

    // the canvas has its own history, but it doesn't tell us where we are in it.
    // it also breaks if we redo when there's nothing to redo, so these have to match it exactly
    const [numUndos, setNumUndos] = useState(0);
    const [numRedos, setNumRedos] = useState(0);

    useEffect(() => {
        if (didLoadSignatureRef.current) {
            return;
        }

        didLoadSignatureRef.current = true;

        // load one stroke at a time, so that each of them can be undone separately
        for (const path of initialPaths) {
            canvasRef.current?.loadPaths([path]);
        }

        setNumUndos(initialPaths.length);
    }, [initialPaths]);

    const onStroke = () => {
        setNumUndos(numUndos => numUndos + 1);
        setHasChanges(true);
    };

    const undo = () => {
        canvasRef.current?.undo();
        setNumUndos(numUndos - 1);
        setNumRedos(numRedos + 1);
        setHasChanges(true);
    };

    const redo = () => {
        canvasRef.current?.redo();
        setNumUndos(numUndos + 1);
        setNumRedos(numRedos - 1);
        setHasChanges(true);
    };

    // this is just another step in the history, in case it was an accident
    const clearCanvas = () => {
        canvasRef.current?.clearCanvas();
        setNumUndos(numUndos + 1);
        setNumRedos(0);
        setHasChanges(true);
    };

    const saveSignature = async () => {
        const canvas = canvasRef.current;
        if (!canvas) {
            return;
        }

        const canvasPath = await canvas.exportPaths();

        // a blank image would look like a mistake. without one, we'll go back to showing the first letter of their name
        const imageBase64 = canvasPath.length ? await canvas.exportImage("png") : "";

        const signature = { imageBase64, canvasPath };

        if (isSignatureTooDetailed(signature)) {
            setIsTooDetailed(true);
            return;
        }

        updateSignature(signature);
        onSave();
    };

    return (
        <Box className={"signature-editor"}>
            <Box ref={spaceRef} className={"signature-space"}>
                {/* there's nothing to redo as soon as a new stroke begins */}
                <Box
                    onPointerDownCapture={() => setNumRedos(0)}
                    className={"signature-tile signature-screen"}
                    style={{ height: CANVAS_HEIGHT_PX * scale, width: CANVAS_WIDTH_PX * scale }}
                >
                    <Box className={"signature-canvas"} style={{ height: CANVAS_HEIGHT_PX, width: CANVAS_WIDTH_PX, transform: `scale(${scale})` }}>
                        <ReactSketchCanvas
                            ref={canvasRef}
                            style={{}}
                            onStroke={onStroke}
                            onChange={onDraw}
                            strokeWidth={6}
                            strokeColor={INK_COLOR}
                            canvasColor={"transparent"}
                        />
                    </Box>
                </Box>
            </Box>

            <Flex className={"signature-buttons"}>
                <IconButton className={"secondary-button"} aria-label={"Undo"} icon={<FaUndo />} isDisabled={!numUndos} onClick={undo} />
                <IconButton className={"secondary-button"} aria-label={"Redo"} icon={<FaRedo />} isDisabled={!numRedos} onClick={redo} />
                <IconButton className={"secondary-button"} aria-label={"Start over"} icon={<FaTrash />} onClick={clearCanvas} />
            </Flex>

            {isTooDetailed && (
                <Text role={"alert"} className={"error-text"}>
                    That drawing is too detailed to save. Try something simpler
                </Text>
            )}

            <Button isDisabled={!hasChanges} onClick={saveSignature} className={"primary-button"} flexShrink={0}>
                Save
            </Button>
        </Box>
    );
}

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
            </Box>
        </PlayerSheet>
    );
}
