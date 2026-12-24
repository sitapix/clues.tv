import { Box, Text } from "@chakra-ui/react";
import { SessionAnnouncement } from "clues-shared";

import { SESSION_ANNOUNCEMENT_DETAILS, SESSION_ANNOUNCEMENT_MESSAGES } from "../../misc/ui-constants";

import "../../style/components/HostAnnouncement.css";

interface HostAnnouncementProps {
    announcement: SessionAnnouncement;
}

export default function HostAnnouncement({ announcement }: HostAnnouncementProps) {
    const isWagerBonus = announcement === SessionAnnouncement.ClueBonusWager;
    const message = SESSION_ANNOUNCEMENT_MESSAGES[announcement];
    const detail = SESSION_ANNOUNCEMENT_DETAILS[announcement];

    return (
        <Box className={"announcement monitor screen"}>
            <Text className={`title-text show-text announcement-text${isWagerBonus ? " spin" : ""}`} fontSize={"10em"} maxWidth={"7em"}>
                {message}
            </Text>
            {detail && <Text className={"announcement-detail"}>{detail}</Text>}
        </Box>
    );
}
