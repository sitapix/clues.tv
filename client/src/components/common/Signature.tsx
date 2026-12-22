
import { Center } from "@chakra-ui/react";
import { Player } from "jparty-shared";

// not everyone takes the time to draw a signature. the first letter of their name works well enough until they do
export default function Signature({ player }: { player: Player }) {
    if (player.signatureImageBase64) {
        return <img src={player.signatureImageBase64} alt={""} draggable={false} />;
    }

    return (
        <Center height={"100%"} width={"100%"} className={"empty-signature"} aria-hidden={true}>
            {player.name.charAt(0)}
        </Center>
    );
}
