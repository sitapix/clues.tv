import { BOT_NAMES } from "clues-shared";

import { formatPlayerName } from "../../misc/client-utils";

// the same shape as the canvas that everyone else gets to draw on
const WIDTH = 288;
const HEIGHT = 192;

const MAX_TEXT_WIDTH = 240;

// they shouldn't all look like the same person wrote them. each letter is about this wide, compared to its height, and a short name has to stop
// growing before it's too tall
const HANDWRITING = [
    { fontFamily: "Just Another Hand", letterWidth: 0.26, maxFontSize: 135 },
    { fontFamily: "Gochi Hand", letterWidth: 0.46, maxFontSize: 120 },
    { fontFamily: "Permanent Marker", letterWidth: 0.58, maxFontSize: 110 },
    { fontFamily: "Covered By Your Grace", letterWidth: 0.42, maxFontSize: 130 }
] as const;

const TILTS = [-9, -5, 4] as const;

interface BotSignatureProps {
    name: string;
}

// bots can't draw, but they can still sign their name. it looks the same every time, just like a real one
export default function BotSignature({ name }: BotSignatureProps) {
    // two bots next to each other in the list never match
    const index = Math.max(0, BOT_NAMES.indexOf(name.toLowerCase()));
    const { fontFamily, letterWidth, maxFontSize } = HANDWRITING[index % HANDWRITING.length] ?? HANDWRITING[0];
    const tilt = TILTS[index % TILTS.length];
    const fontSize = Math.min(maxFontSize, MAX_TEXT_WIDTH / (name.length * letterWidth));

    return (
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} height={"100%"} width={"100%"} aria-hidden={true}>
            <text
                className={"bot-signature"}
                transform={`rotate(${tilt} ${WIDTH / 2} ${HEIGHT / 2})`}
                x={"50%"}
                y={"50%"}
                dy={"0.27em"}
                textAnchor={"middle"}
                style={{ fontFamily: `"${fontFamily}", cursive`, fontSize }}
            >
                {formatPlayerName(name)}
            </text>
        </svg>
    );
}
