import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// guests bring whatever phone they have. this is what gives older ones a fallback for anything newer, like most kinds of colors
const OLDEST_BROWSERS = ["chrome100", "firefox100", "safari15"];

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, import.meta.dirname, "");
    const serverURL = `http://localhost:${env.SERVER_PORT || 3000}`;

    return {
        plugins: [react()],
        build: {
            outDir: mode === "worker" ? "dist" : "build",
            target: OLDEST_BROWSERS,
            cssTarget: OLDEST_BROWSERS
        },
        server: {
            host: true,
            port: parseInt(env.PORT || "5000", 10),

            // everything the client needs from the game server is proxied, so the dev client works the same way as the production one
            proxy: {
                "/api": { target: serverURL },
                "/socket.io": { target: serverURL, ws: true }
            },

            // the shared package lives next to the client rather than inside of it
            fs: { allow: [".."] }
        }
    };
});
