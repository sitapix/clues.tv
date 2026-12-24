import { extendTheme } from "@chakra-ui/react";

// this is how the app talks to everyone. anything that's part of the game board has fonts of its own, see font.css
const FONT_FAMILY = '"Archivo Variable", Arial, sans-serif';

// the same blues that are used on the board (see the variables in index.css)
export const theme = extendTheme({
    styles: {
        // otherwise this would be white, and an iphone shows it behind its bars and the keyboard
        global: { body: { bg: "var(--page-background)" } }
    },
    fonts: {
        heading: FONT_FAMILY,
        body: FONT_FAMILY
    },
    colors: {
        blue: {
            50: "#ebedff",
            100: "#cdd1ff",
            200: "#9ca3ff",
            300: "#5f87f9",
            400: "#115ff4",
            500: "#060ce9",
            600: "#0b0b9a",
            700: "#08087a",
            800: "#06065c",
            900: "#04043d"
        }
    }
});
