import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { after, before, describe, test } from "node:test";

import { type RoomServer, startRoomServer } from "./room-server";

// "npm test" only builds the worker. our checks on github build the site first, so this never gets skipped over there
const isSiteBuilt = existsSync(new URL("../client/dist/index.html", import.meta.url));

describe("files on the worker", () => {
    let server: RoomServer;
    let url = "";

    before(async () => {
        server = await startRoomServer();
        url = server.url.replace("ws:", "http:");
    });

    after(() => server.close());

    const get = (path: string) => fetch(url + path, { redirect: "manual" });

    test("browsers keep our code, but always check for a new page", { skip: !isSiteBuilt && "the site isn't built" }, async () => {
        const page = await get("/?join=abcd");
        assert.equal(page.status, 200);
        assert.match(page.headers.get("Cache-Control")!, /must-revalidate/);

        const scriptPath = /\/assets\/index-[^"]+\.js/.exec(await page.text())![0];
        const script = await get(scriptPath);
        assert.equal(script.status, 200);
        assert.match(script.headers.get("Content-Type")!, /javascript/);
        assert.match(script.headers.get("Cache-Control")!, /immutable/);
    });

    test("nobody gets to keep a file that isn't there", async () => {
        for (const path of ["/assets/index-missing.js", "/voices/missing.wasm", "/api/missing"]) {
            const response = await get(path);
            assert.equal(response.status, 404, path);
            assert.doesNotMatch(response.headers.get("Cache-Control") ?? "", /immutable/, path);
        }
    });

    test("any other page leads to the only one", async () => {
        const response = await get("/some/page?join=abcd");
        assert.equal(response.status, 302);
        assert.equal(response.headers.get("Location"), "/?join=abcd");
    });
});
