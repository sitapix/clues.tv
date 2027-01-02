import { Box, Button, Flex, Heading, Text } from "@chakra-ui/react";
import type { ReactNode } from "react";

import FitScreen from "./FitScreen";
import { Layer } from "../../misc/ui-constants";
import PlayerStatus from "../player/PlayerStatus";

import "../../style/components/CoverScreen.css";

interface CoverScreenAction {
    label: string;
    onClick: () => void;
    isSecondary?: boolean;
}

interface CoverScreenProps {
    isPlayer: boolean;
    title: string;
    detail: string;
    // what there is to do about it, if there's anything
    actions?: CoverScreenAction[];
    // whatever else a phone has room for
    children?: ReactNode;
}

// takes the place of the whole game, and says why it's not there
export default function CoverScreen({ isPlayer, title, detail, actions = [], children }: CoverScreenProps) {
    // someone who's still trying to buzz with their keyboard shouldn't end up leaving
    const buttons = actions.length > 0 && (
        <Box className={"button-row"}>
            {actions.map(({ label, onClick, isSecondary = false }) => (
                <Button
                    key={label}
                    onClick={onClick}
                    className={`${isSecondary ? "secondary-button" : "primary-button"} ${isPlayer ? "" : "cover-screen-button"}`}
                    {...(!isPlayer && { size: "lg" })}
                    autoFocus={!isSecondary}
                >
                    {label}
                </Button>
            ))}
        </Box>
    );

    // it's in the same places as the rest of the game
    if (isPlayer) {
        return (
            <Flex id={"cover-screen"} className={"player-screen"}>
                <FitScreen>
                    <Flex className={"buzzer-screen"}>
                        {children ? (
                            <Box className={"live-scoreboard"}>{children}</Box>
                        ) : (
                            <Heading className={"live-scoreboard cover-logo logo-text"} fontSize={"var(--text-huge)"}>
                                Clues!
                            </Heading>
                        )}

                        <Box className={"buzzer-space message-space"}>
                            <PlayerStatus status={{ title, detail }} variant={"panel"}>
                                {buttons}
                            </PlayerStatus>
                        </Box>
                    </Flex>
                </FitScreen>
            </Flex>
        );
    }

    return (
        <Flex id={"cover-screen"} className={"monitor screen"} zIndex={Layer.Top} role={"status"}>
            <Text className={"title-text"} fontSize={"4.5em"} lineHeight={1.2}>
                {title}
            </Text>
            <Text fontSize={"1.5em"}>{detail}</Text>

            {buttons}
        </Flex>
    );
}
