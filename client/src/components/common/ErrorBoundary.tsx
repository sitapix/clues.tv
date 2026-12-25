import { Box, Button, Center, Heading, Text } from "@chakra-ui/react";
import { Component, type ReactNode } from "react";

// without this, an unexpected error in any component would leave the user staring at a blank screen. reloading puts them right back in their game
export default class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
    override state = { hasError: false };

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    override render() {
        if (!this.state.hasError) {
            return this.props.children;
        }

        return (
            <Center height={"100dvh"} position={"relative"}>
                <Box className={"box"} padding={"var(--space-apart)"} margin={"var(--space-edge)"}>
                    <Heading className={"title-text"}>Oops!</Heading>
                    <Text marginTop={"var(--space-together)"} marginBottom={"var(--space-between)"}>
                        Something went wrong on this screen, but your game is still going
                    </Text>
                    <Button colorScheme={"blue"} onClick={() => location.reload()}>
                        Get back in the game
                    </Button>
                </Box>
            </Center>
        );
    }
}
