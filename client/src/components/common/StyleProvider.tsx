import { ColorModeProvider, CSSReset, EnvironmentProvider, GlobalStyle, ThemeProvider } from "@chakra-ui/react";
import type { ReactNode } from "react";

import { theme } from "../../style/theme";

// the same as chakra's own provider, but without its toasts. we don't have any, and they come with an animation library that's larger than our own code
export default function StyleProvider({ children }: { children: ReactNode }) {
    return (
        <ThemeProvider theme={theme}>
            <ColorModeProvider options={theme.config}>
                <CSSReset />
                <GlobalStyle />
                <EnvironmentProvider>{children}</EnvironmentProvider>
            </ColorModeProvider>
        </ThemeProvider>
    );
}
