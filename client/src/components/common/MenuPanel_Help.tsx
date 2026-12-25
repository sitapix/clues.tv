import { Box, Heading, Text } from "@chakra-ui/react";
import { SessionState } from "clues-shared";
import { type SyntheticEvent, useState } from "react";
import { GoChevronDown } from "react-icons/go";

import MenuPanel_Credits from "./MenuPanel_Credits";
import { getCurrentHelpTopicID, getHelpSections } from "../../misc/help-topics";
import { useClueView, useSession } from "../../session/session-context";

import "../../style/components/MenuPanel_Help.css";

// the one that was open before might've been above it, and closing that moves everything else. this also happens for the one that starts out open
function scrollToOpenTopic({ currentTarget: topic }: SyntheticEvent<HTMLDetailsElement>) {
    if (topic.open) {
        topic.scrollIntoView({ block: "nearest" });
    }
}

interface MenuPanelHelpProps {
    // a phone doesn't have room for a tab that hardly anyone needs
    hasCredits?: boolean;
}

export default function MenuPanel_Help({ hasCredits = false }: MenuPanelHelpProps) {
    const context = useSession();
    const { sessionState, sessionName, isPlayer, isSpectator, isPhoneHost, hasBigScreen, isSettingUpSolo } = context;
    const clueView = useClueView();

    // the game keeps going while they're reading, and that shouldn't open something else
    const [initialTopicID] = useState(() => getCurrentHelpTopicID(sessionState, clueView));

    const isInGame = sessionState !== SessionState.Lobby && sessionState !== SessionState.GameOver;

    const sections = getHelpSections({
        isPlayer: isPlayer || isSettingUpSolo,
        isJoined: !!sessionName,
        isSolo: context.isSolo || isSettingUpSolo,
        hasBigScreen,
        isInCharge: isPhoneHost || (!isPlayer && !isSpectator)
    });

    return (
        <Box className={"help"}>
            {isInGame && !context.pauseReason && <Text className={"muted-text"}>The game keeps going while you read this</Text>}

            {sections.map(({ title, topics }) => (
                <Box key={title} as={"section"} className={"help-section"}>
                    <Heading as={"h2"} className={"help-section-title"}>
                        {title}
                    </Heading>

                    {topics.map(topic => (
                        // only one of these is open at a time, because they all have the same name
                        <details key={topic.id} name={"help"} className={"help-topic"} open={topic.id === initialTopicID} onToggle={scrollToOpenTopic}>
                            <summary>
                                {topic.title}
                                <GoChevronDown aria-hidden />
                            </summary>
                            {topic.details.map(detail => (
                                <p key={detail}>{detail}</p>
                            ))}
                        </details>
                    ))}
                </Box>
            ))}

            {hasCredits && (
                <Box className={"help-section"}>
                    <details name={"help"} className={"help-topic"} onToggle={scrollToOpenTopic}>
                        <summary>
                            Credits
                            <GoChevronDown aria-hidden />
                        </summary>
                        <MenuPanel_Credits />
                    </details>
                </Box>
            )}
        </Box>
    );
}
