import { Box, Spinner } from "@chakra-ui/react";

import { useConnectionLost } from "../../misc/connection-lost";
import { Layer } from "../../misc/ui-constants";

import "../../style/components/ConnectionNotice.css";

// this is only for the big screen. a phone doesn't have any room to spare, so it says this in the top row (see PlayerConnectionNotice)
export default function ConnectionNotice() {
    const isConnectionLost = useConnectionLost();

    if (!isConnectionLost) {
        return null;
    }

    return (
        <Box id={"connection-notice"} role={"status"} zIndex={Layer.Message}>
            <Spinner size={"sm"} /> <b>Connection lost. Reconnecting…</b>
        </Box>
    );
}
