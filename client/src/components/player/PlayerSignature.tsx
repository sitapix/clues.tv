
import { Box, Button, Heading, IconButton, Stack } from "@chakra-ui/react";
import { Player, PlayerSocket } from "jparty-shared";
import { useEffect, useRef, useState } from "react";
import { FaRedo, FaTrash, FaUndo } from "react-icons/fa";
import { CanvasPath, ReactSketchCanvas, ReactSketchCanvasRef } from "react-sketch-canvas";

import { socket } from "../../misc/socket";

const INK_COLOR = "#f2f6ff";

interface PlayerSignatureProps {
    player: Player,
    setIsEditingSignature: Function
}

export default function PlayerSignature({ player, setIsEditingSignature }: PlayerSignatureProps) {
    const canvasRef = useRef<ReactSketchCanvasRef>(null);
    const didLoadSignatureRef = useRef(false);

    const [canUpdate, setCanUpdate] = useState(false);

    useEffect(() => {
        if (didLoadSignatureRef.current) {
            return;
        }

        didLoadSignatureRef.current = true;
        canvasRef.current?.loadPaths(player.signatureCanvasPath);
    }, []);

    const emitUpdateSignature = (imageBase64: string, canvasPath: CanvasPath[]) => {
        socket.emit(PlayerSocket.UpdateSignature, imageBase64, canvasPath);
        setIsEditingSignature(false);
    }

    const onStroke = () => {
        if (!canUpdate) {
            setCanUpdate(true);
        }
    }

    const undo = () => {
        canvasRef.current?.undo();
        onStroke();
    }

    const redo = () => {
        canvasRef.current?.redo();
        onStroke();
    }

    const clearCanvas = () => {
        canvasRef.current?.resetCanvas();
        onStroke();
    }

    const saveSignature = () => {
        canvasRef.current?.exportImage("png")
            .then(imageBase64 => {
                canvasRef.current?.exportPaths()
                    .then(canvasPath => {
                        emitUpdateSignature(imageBase64, canvasPath);
                    });
            });
    }

    return (
        <Box>
            <Heading className={"title-text"} fontSize={"2em"}>Draw your signature</Heading>
            <Button onClick={() => setIsEditingSignature(false)} className={"secondary-button"} margin={"0.5em"}>
                Cancel
            </Button>

            <Box className={"signature-tile signature-screen"} height={"12em"} width={"18em"} maxWidth={"100%"} marginLeft={"auto"} marginRight={"auto"} marginTop={"1em"}>
                <ReactSketchCanvas
                    ref={canvasRef}
                    style={{}}
                    onStroke={onStroke}
                    strokeWidth={6}
                    strokeColor={INK_COLOR}
                    canvasColor={"transparent"}
                />
            </Box>

            <Stack direction={"row"} justifyContent={"center"} marginTop={"1em"} paddingLeft={"1em"} paddingRight={"1em"}>
                <IconButton className={"secondary-button"} aria-label={"Undo"} icon={<FaUndo />} onClick={undo} />
                <IconButton className={"secondary-button"} aria-label={"Redo"} icon={<FaRedo />} onClick={redo} />
                <IconButton className={"secondary-button"} aria-label={"Start over"} icon={<FaTrash />} onClick={clearCanvas} />
            </Stack>

            <Button isDisabled={!canUpdate} onClick={saveSignature} className={"primary-button"} size={"lg"} width={"100%"} marginTop={"1em"}>Save</Button>
        </Box>
    );
}