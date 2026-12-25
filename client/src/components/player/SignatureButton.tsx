import { Box, Button } from "@chakra-ui/react";
import { FaPen } from "react-icons/fa";

import Signature from "../common/Signature";
import { useSavedSignature } from "../../misc/saved-signature";
import { useSession } from "../../session/session-context";

interface SignatureButtonProps {
    onClick: () => void;
    // there might not be a player yet
    playerName?: string;
    // some screens only have room for part of the label, or for none of it
    size?: "full" | "short" | "tile";
}

// shows them what they'd be changing
export default function SignatureButton({ onClick, playerName = "", size = "full" }: SignatureButtonProps) {
    const { sessionPlayers, ownPlayerID } = useSession();
    const player = sessionPlayers[ownPlayerID];
    const savedSignature = useSavedSignature();

    const name = playerName.trim() || player?.name || "";
    const signatureImageBase64 = player?.signatureImageBase64 || savedSignature.imageBase64;
    const label = `${signatureImageBase64 ? "Edit" : "Draw"} ${size === "short" ? "" : "your "}signature`;

    return (
        <Button
            onClick={onClick}
            className={`secondary-button signature-button ${size === "tile" ? "only-tile" : ""}`}
            aria-label={size === "tile" ? label : undefined}
            title={size === "tile" ? label : undefined}
        >
            <Box as={"span"} className={"signature-button-tile signature-tile"}>
                <Signature player={{ name, signatureImageBase64 }} />
                <FaPen className={"signature-button-pen"} aria-hidden />
            </Box>
            {size !== "tile" && <span>{label}</span>}
        </Button>
    );
}
