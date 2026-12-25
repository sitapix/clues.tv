import { Center } from "@chakra-ui/react";
import type { Player } from "clues-shared";

import BotSignature from "./BotSignature";

interface SignatureProps {
    player: Pick<Player, "name" | "signatureImageBase64" | "botLevel">;
}

// written in white on a blue screen, like the front of a quiz show podium. this fills up whatever it's inside of.
// not everyone takes the time to draw a signature. the first letter of their name works well enough until they do
export default function Signature({ player }: SignatureProps) {
    return (
        <Center height={"100%"} width={"100%"} className={"signature-screen"} aria-hidden={true}>
            {player.signatureImageBase64 ? (
                <img src={player.signatureImageBase64} alt={""} draggable={false} />
            ) : player.botLevel ? (
                <BotSignature name={player.name} />
            ) : (
                <span className={"empty-signature"}>{player.name.charAt(0)}</span>
            )}
        </Center>
    );
}
