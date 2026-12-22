
import { Box, Button, Heading, Stack } from "@chakra-ui/react";
import { AudioType, HostSocket } from "jparty-shared";
import { useContext } from "react";

import HostScoreboard from "./HostScoreboard";
import { LayoutContext } from "../common/Layout";
import { emitLeaveSession } from "../common/MenuPanel_Settings";
import { stopAudio } from "../../misc/audio";
import { socket } from "../../misc/socket";

import "../../style/components/HostGameOver.css";

export default function HostGameOver() {
    const context = useContext(LayoutContext);

    const emitPlayAgain = () => {
        socket.emit(HostSocket.PlayAgain);
        stopAudio(AudioType.LongApplause);
    }

    return (
        <Box id={"game-over-box"} className={"box"} padding={"1em"}>
            <Heading fontSize={"3em"} className={"title-text"}>Game over!</Heading>
            <Heading fontSize={"1.5em"} className={"title-text"} marginBottom={"1em"}>Thanks for playing</Heading>

            <HostScoreboard />

            <Stack direction={"row"} marginTop={"1em"} justifyContent={"center"}>
                {!context.isSpectator && <Button onClick={emitPlayAgain} colorScheme={"blue"} size={"lg"} margin={"0.1em"}>Play again</Button>}
                <Button onClick={() => emitLeaveSession(false)} variant={"outline"} colorScheme={"blue"} size={"lg"} margin={"0.1em"}>Leave</Button>
            </Stack>
        </Box>
    );
}