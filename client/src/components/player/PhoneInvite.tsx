import { Box, Button, Flex, Heading, Text } from "@chakra-ui/react";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";

import { useJoinOrigin } from "../../misc/join-origin";
import { useSession } from "../../session/session-context";

export function PhoneGameCode() {
    const { sessionName } = useSession();

    return (
        <Box>
            <Text className={"muted-text"}>Game code</Text>
            <Heading as={"h1"} className={"phone-lobby-code"} fontSize={"var(--text-huge)"}>
                {sessionName.toUpperCase()}
            </Heading>
        </Box>
    );
}

interface PhoneInviteProps {
    // the lobby needs room for everything else, so the game code goes next to the qr code instead of having its own heading
    isInLobby?: boolean;
}

// every way to get someone else into this game. there's no big screen to scan, so it has to come from someone's phone
export default function PhoneInvite({ isInLobby = false }: PhoneInviteProps) {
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
                await navigator.share({ title: "Clues!", text: `Join my game with the code ${sessionName.toUpperCase()}`, url: joinURL });
            } else {
                await navigator.clipboard.writeText(joinURL);
                setDidCopy(true);
            }
        } catch {
            // they changed their mind, and the code is still right there
        }
    };

    const joinAddress = <b>{joinOrigin.replace(/^https?:\/\//, "")}</b>;
    const qrCode = (
        <Box className={"phone-invite-code"}>
            <QRCodeSVG value={joinURL} marginSize={1} title={"Scan to join this game"} />
        </Box>
    );

    return (
        <Box className={"phone-invite"}>
            {isInLobby ? (
                <Flex className={"phone-invite-row"} alignItems={"center"} gap={"var(--space-edge)"} width={"100%"}>
                    {qrCode}
                    <Box className={"phone-invite-details"} flex={1} minWidth={0}>
                        <PhoneGameCode />
                        <Text marginTop={"var(--space-together)"} overflowWrap={"anywhere"}>
                            Scan to join or enter this code at {joinAddress}
                        </Text>
                    </Box>
                </Flex>
            ) : (
                <>
                    {qrCode}
                    <Text>
                        Scan this, or go to {joinAddress} and enter <b>{sessionName.toUpperCase()}</b>
                    </Text>
                </>
            )}

            {(canShare || canCopy) && (
                <Button onClick={share} className={"secondary-button"} width={"100%"}>
                    {canShare ? "Send a link" : didCopy ? "Copied!" : "Copy the link"}
                </Button>
            )}
        </Box>
    );
}
