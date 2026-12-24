import { Box, Button, Text } from "@chakra-ui/react";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";

import { useJoinOrigin } from "../../misc/join-origin";
import { useSession } from "../../session/session-context";

// every way to get someone else into this game. there's no big screen to scan, so it has to come from someone's phone
export default function PhoneInvite() {
    const { sessionName } = useSession();
    const joinOrigin = useJoinOrigin();
    const [didCopy, setDidCopy] = useState(false);

    const joinURL = `${joinOrigin}/?join=${sessionName}`;

    // browsers only have these over https, and plenty of games are hosted on a local network
    const canShare = !!navigator.share;
    const canCopy = !!navigator.clipboard;

    const share = async () => {
        try {
            if (canShare) {
                await navigator.share({ title: "jparty!", text: `Join my game with the code ${sessionName.toUpperCase()}`, url: joinURL });
            } else {
                await navigator.clipboard.writeText(joinURL);
                setDidCopy(true);
            }
        } catch {
            // they changed their mind, and the code is still right there
        }
    };

    return (
        <Box className={"phone-invite"}>
            <Box className={"phone-invite-code"}>
                <QRCodeSVG value={joinURL} marginSize={1} title={"Scan to join this game"} />
            </Box>
            <Text>
                Scan this, or go to <b>{joinOrigin.replace(/^https?:\/\//, "")}</b> and enter <b>{sessionName.toUpperCase()}</b>
            </Text>

            {(canShare || canCopy) && (
                <Button onClick={share} className={"secondary-button"} width={"100%"}>
                    {canShare ? "Send a link" : didCopy ? "Copied!" : "Copy the link"}
                </Button>
            )}
        </Box>
    );
}
