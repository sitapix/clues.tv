import { Box, Button, Flex, Text } from "@chakra-ui/react";
import type { ReactNode } from "react";

import FitScreen from "./FitScreen";
import { Layer } from "../../misc/ui-constants";
import PlayerStatus from "../player/PlayerStatus";

import "../../style/components/CoverScreen.css";

interface CoverScreenProps {
    isPlayer: boolean;
    title: string;
    detail: string;
    // the only thing there is to do about it, if there's anything
    action?: { label: string; onClick: () => void } | undefined;
    // whatever else a phone has room for
    children?: ReactNode;
}

// takes the place of the whole game, and says why it's not there
export default function CoverScreen({ isPlayer, title, detail, action, children }: CoverScreenProps) {
    const button = action && (
        <Button onClick={action.onClick} className={isPlayer ? "primary-button" : "cover-screen-button"} {...(!isPlayer && { size: "lg" })} autoFocus>
            {action.label}
        </Button>
    );

    // it's in the same places as the rest of the game
    if (isPlayer) {
        return (
            <Flex id={"cover-screen"} className={"player-screen"}>
                <FitScreen>
                    <Flex className={"buzzer-screen"}>
                        <Box className={"live-scoreboard"}>{children}</Box>

                        <Box className={"buzzer-space message-space"}>
                            <PlayerStatus status={{ title, detail }} variant={"panel"}>
                                {button}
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

            {button}
        </Flex>
    );
}
