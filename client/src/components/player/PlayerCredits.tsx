import { Box, Link, Text } from "@chakra-ui/react";

import { CREDITS, DISCLAIMER } from "../common/MenuPanel_Credits";
import { SOURCE_CODE_LINK } from "../../misc/ui-constants";

export default function PlayerCredits() {
    return (
        <Box textAlign={"left"} fontSize={"0.95em"}>
            {CREDITS.map(({ label, names, link }) => (
                <Box key={label} className={"credit"}>
                    <Text className={"muted-text"} fontSize={"0.85em"}>{label}</Text>
                    {link ? <Link href={link} isExternal textDecoration={"underline"}>{names.join(", ")}</Link> : <Text>{names.join(", ")}</Text>}
                </Box>
            ))}

            <Text className={"muted-text"} fontSize={"0.8em"} marginTop={"1em"}>{DISCLAIMER}</Text>
            <Link href={SOURCE_CODE_LINK} isExternal display={"inline-block"} textDecoration={"underline"} padding={"0.6em 0"}>Source code</Link>
        </Box>
    );
}
