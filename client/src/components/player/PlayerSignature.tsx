import { Box, Button, Flex, Heading, IconButton } from "@chakra-ui/react";
import { type Player, PlayerSocket } from "jparty-shared";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FaRedo, FaTrash, FaUndo } from "react-icons/fa";
import { ReactSketchCanvas, type ReactSketchCanvasRef } from "react-sketch-canvas";

import { useBackButton } from "../../misc/back-button";
import { socket } from "../../misc/socket";

const INK_COLOR = "#f2f6ff";

// strokes are saved in pixels, so everyone draws on a canvas of the same size. it's only scaled up to fill the screen, which means that
// a signature still looks the same if it's edited on a different screen, or if the phone gets turned around
const CANVAS_WIDTH_PX = 288;
const CANVAS_HEIGHT_PX = 192;

interface PlayerSignatureProps {
    player: Player;
    setIsEditingSignature: (isEditingSignature: boolean) => void;
}

export default function PlayerSignature({ player, setIsEditingSignature }: PlayerSignatureProps) {
    useBackButton(true, () => setIsEditingSignature(false));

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

    const [hasChanges, setHasChanges] = useState(false);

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
        for (const path of player.signatureCanvasPath) {
            canvasRef.current?.loadPaths([path]);
        }

        setNumUndos(player.signatureCanvasPath.length);
    }, [player.signatureCanvasPath]);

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

        socket.emit(PlayerSocket.UpdateSignature, imageBase64, canvasPath);
        setIsEditingSignature(false);
    };

    return (
        <Box className={"signature-editor"}>
            <Heading className={"title-text"} fontSize={"1.6em"}>
                {player.signatureImageBase64 ? "Edit" : "Draw"} your signature
            </Heading>

            <Box ref={spaceRef} className={"signature-space"}>
                {/* there's nothing to redo as soon as a new stroke begins */}
                <Box
                    onPointerDownCapture={() => setNumRedos(0)}
                    className={"signature-tile signature-screen"}
                    style={{ height: CANVAS_HEIGHT_PX * scale, width: CANVAS_WIDTH_PX * scale }}
                >
                    <Box className={"signature-canvas"} style={{ height: CANVAS_HEIGHT_PX, width: CANVAS_WIDTH_PX, transform: `scale(${scale})` }}>
                        <ReactSketchCanvas ref={canvasRef} style={{}} onStroke={onStroke} strokeWidth={6} strokeColor={INK_COLOR} canvasColor={"transparent"} />
                    </Box>
                </Box>
            </Box>

            <Flex className={"signature-buttons"}>
                <IconButton className={"secondary-button"} aria-label={"Undo"} icon={<FaUndo />} isDisabled={!numUndos} onClick={undo} />
                <IconButton className={"secondary-button"} aria-label={"Redo"} icon={<FaRedo />} isDisabled={!numRedos} onClick={redo} />
                <IconButton className={"secondary-button"} aria-label={"Start over"} icon={<FaTrash />} onClick={clearCanvas} />
            </Flex>

            <Flex className={"signature-buttons"}>
                <Button onClick={() => setIsEditingSignature(false)} className={"secondary-button"} size={"lg"}>
                    Cancel
                </Button>
                <Button isDisabled={!hasChanges} onClick={saveSignature} className={"primary-button"} size={"lg"} flex={1}>
                    Save
                </Button>
            </Flex>
        </Box>
    );
}
