import { defineWranglerConfig } from "wrangler/experimental-config";

// how the worker gets built. what it is and what it needs is in cloudflare.config.ts
export default defineWranglerConfig({
    assetsDirectory: "client/dist",
    // we already have these from @cloudflare/workers-types
    types: { generate: false }
});
