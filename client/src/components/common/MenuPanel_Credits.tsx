import { Box, Link, Text } from "@chakra-ui/react";

import { PATCH_NOTES_LINK, SOURCE_CODE_LINK } from "../../misc/ui-constants";

interface Credit {
    label: string;
    names: string[];
}

const CREDITS: Credit[] = [
    { label: "Programming and UI", names: ["Isaac Redlon"] },
    { label: "Additional programming", names: ["Theodore Redlon"] },
    { label: "Host voice", names: ["mesm-tts Heart v3 (mesmer.tools)"] },
    { label: "Game music", names: ["Music by Alex Morgan from Pixabay"] },
    {
        label: "Fonts",
        names: [
            "Caprasimo (The DocRepair Project, Phaedra Charles, Flavia Zimbardi)",
            "Merriweather (Sorkin Type)",
            "Archivo (Omnibus-Type)",
            "Anton (Vernon Adams)",
            "Oswald (Vernon Adams)",
            "Just Another Hand (Astigmatic)",
            "Gochi Hand (Huerta Tipográfica)",
            "Permanent Marker (Font Diner)",
            "Covered By Your Grace (Kimberly Geswein)"
        ]
    }
];

export default function MenuPanel_Credits() {
    return (
        <Box textAlign={"left"}>
            {CREDITS.map(({ label, names }) => (
                <Box key={label} className={"credit"}>
                    <Text className={"muted-text"} fontSize={"var(--text-small)"}>
                        {label}
                    </Text>
                    <Text>{names.join(", ")}</Text>
                </Box>
            ))}

            <Link href={SOURCE_CODE_LINK} isExternal display={"inline-block"} textDecoration={"underline"} padding={"var(--space-between) 0"}>
                Source code
            </Link>
            <Link
                href={PATCH_NOTES_LINK}
                isExternal
                display={"inline-block"}
                textDecoration={"underline"}
                padding={"var(--space-between) 0"}
                marginLeft={"var(--space-apart)"}
            >
                Patch notes
            </Link>
        </Box>
    );
}
