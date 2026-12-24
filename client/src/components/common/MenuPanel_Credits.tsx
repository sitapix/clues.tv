import { Box, Link, Text } from "@chakra-ui/react";

import { JARCHIVE_LINK, PATCH_NOTES_LINK, SOURCE_CODE_LINK } from "../../misc/ui-constants";

interface Credit {
    label: string;
    names: string[];
    link?: string;
}

const CREDITS: Credit[] = [
    { label: "Programming and UI", names: ["Isaac Redlon"] },
    { label: "Additional programming", names: ["Theodore Redlon"] },
    { label: "Trivia clues", names: ["J! Archive"], link: JARCHIVE_LINK },
    { label: "Clue decisions", names: ["OpenAI gpt-5.4-nano"] },
    {
        label: "Host voices",
        names: ["OpenAI tts-1", "mesm-tts Heart v3 (mesmer.tools)"]
    },
    {
        label: "Music",
        names: ["Jeopardy Theme Song Remix - Attic Stein", "Music by Alex Morgan from Pixabay"]
    },
    {
        label: "Fonts",
        names: [
            "Caprasimo (The DocRepair Project, Phaedra Charles, Flavia Zimbardi)",
            "Merriweather (Sorkin Type)",
            "Archivo (Omnibus-Type)",
            "Anton (Vernon Adams)",
            "Oswald (Vernon Adams)"
        ]
    }
];

const DISCLAIMER =
    "Clues! is fan-made. It is not affiliated with, endorsed by, or sponsored by Jeopardy Productions, Inc. or Sony Pictures Entertainment. Jeopardy! is a registered trademark of Jeopardy Productions, Inc.";

export default function MenuPanel_Credits() {
    return (
        <Box textAlign={"left"} fontSize={"0.95em"}>
            {CREDITS.map(({ label, names, link }) => (
                <Box key={label} className={"credit"}>
                    <Text className={"muted-text"} fontSize={"0.85em"}>
                        {label}
                    </Text>
                    {link ? (
                        <Link href={link} isExternal textDecoration={"underline"}>
                            {names.join(", ")}
                        </Link>
                    ) : (
                        <Text>{names.join(", ")}</Text>
                    )}
                </Box>
            ))}

            <Text className={"muted-text"} fontSize={"0.8em"} marginTop={"1em"}>
                {DISCLAIMER}
            </Text>
            <Link href={SOURCE_CODE_LINK} isExternal display={"inline-block"} textDecoration={"underline"} padding={"0.6em 0"}>
                Source code
            </Link>
            <Link href={PATCH_NOTES_LINK} isExternal display={"inline-block"} textDecoration={"underline"} padding={"0.6em 0"} marginLeft={"1.5em"}>
                Patch notes
            </Link>
        </Box>
    );
}
