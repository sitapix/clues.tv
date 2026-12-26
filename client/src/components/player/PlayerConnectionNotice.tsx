import { Box, Text } from "@chakra-ui/react";

// two short lines, just like the score that it takes the place of. so it's easy to notice, and the clue and the menu are never behind it
export default function PlayerConnectionNotice() {
    return (
        <Box className={"connection-notice"} role={"status"}>
            <Text fontWeight={"bold"}>Connection lost</Text>
            <Text className={"muted-text"}>Reconnecting…</Text>
        </Box>
    );
}
