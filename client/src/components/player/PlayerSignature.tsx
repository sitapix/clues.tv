import { Box, Button, Heading, IconButton, Stack } from "@chakra-ui/react";
import { type Player, PlayerSocket } from "jparty-shared";
import { useEffect, useRef, useState } from "react";
import { FaRedo, FaTrash, FaUndo } from "react-icons/fa";
import { ReactSketchCanvas, type ReactSketchCanvasRef } from "react-sketch-canvas";

import { socket } from "../../misc/socket";

const INK_COLOR = "#f2f6ff";

interface PlayerSignatureProps {
    player: Player;
    setIsEditingSignature: (isEditingSignature: boolean) => void;
}

export default function PlayerSignature({ player, setIsEditingSignature }: PlayerSignatureProps) {
    const canvasRef = useRef<ReactSketchCanvasRef>(null);
    const didLoadSignatureRef = useRef(false);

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
        <Box>
            <Heading className={"title-text"} fontSize={"2em"}>
                {player.signatureImageBase64 ? "Edit" : "Draw"} your signature
            </Heading>
            <Button onClick={() => setIsEditingSignature(false)} className={"secondary-button"} margin={"0.5em"}>
                Cancel
            </Button>

            {/* there's nothing to redo as soon as a new stroke begins */}
            <Box
                onPointerDownCapture={() => setNumRedos(0)}
                className={"signature-tile signature-screen"}
                height={"12em"}
                width={"18em"}
                maxWidth={"100%"}
                marginLeft={"auto"}
                marginRight={"auto"}
                marginTop={"1em"}
            >
                <ReactSketchCanvas ref={canvasRef} style={{}} onStroke={onStroke} strokeWidth={6} strokeColor={INK_COLOR} canvasColor={"transparent"} />
            </Box>

            <Stack direction={"row"} justifyContent={"center"} marginTop={"1em"} paddingLeft={"1em"} paddingRight={"1em"}>
                <IconButton className={"secondary-button"} aria-label={"Undo"} icon={<FaUndo />} isDisabled={!numUndos} onClick={undo} />
                <IconButton className={"secondary-button"} aria-label={"Redo"} icon={<FaRedo />} isDisabled={!numRedos} onClick={redo} />
                <IconButton className={"secondary-button"} aria-label={"Start over"} icon={<FaTrash />} onClick={clearCanvas} />
            </Stack>

            <Button isDisabled={!hasChanges} onClick={saveSignature} className={"primary-button"} size={"lg"} width={"100%"} marginTop={"1em"}>
                Save
            </Button>
        </Box>
    );
}
