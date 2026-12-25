import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { MAX_SIGNATURE_IMAGE_LENGTH, MAX_SIGNATURE_PATHS } from "clues-shared";

import type { SavedSignature } from "../client/src/misc/saved-signature";

const stroke = { drawMode: true, strokeColor: "white", strokeWidth: 6, paths: [{ x: 1, y: 2 }] };
const signature: SavedSignature = { imageBase64: "data:image/png;base64,AAAA", canvasPath: [stroke] };

const storage = new Map<string, string>();
let isFull = false;

Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => {
            if (isFull) {
                throw new Error("there's no room left");
            }

            storage.set(key, value);
        },
        removeItem: (key: string) => storage.delete(key)
    }
});

let numPages = 0;

// it only reads what's saved once, so every page needs its own copy
const openPage = (): Promise<typeof import("../client/src/misc/saved-signature")> => import(`../client/src/misc/saved-signature?page=${++numPages}`);

beforeEach(() => {
    storage.clear();
    isFull = false;
});

test("a signature is still there the next time, until it's erased", async () => {
    (await openPage()).setSavedSignature(signature);
    assert.deepEqual((await openPage()).getSavedSignature(), signature);

    (await openPage()).setSavedSignature({ imageBase64: "", canvasPath: [] });
    assert.deepEqual((await openPage()).getSavedSignature(), { imageBase64: "", canvasPath: [] });
    assert.equal(storage.size, 0);
});

test("a saved signature that doesn't make sense is ignored", async () => {
    for (const saved of [
        "",
        "nope",
        "null",
        "{}",
        '{"imageBase64":"https://example.com/image.png","canvasPath":[]}',
        '{"imageBase64":"data:image/png;base64,AAAA"}'
    ]) {
        storage.set("signature", saved);
        assert.deepEqual((await openPage()).getSavedSignature(), { imageBase64: "", canvasPath: [] }, saved);
    }
});

test("a signature still works when there's no room to save it", async context => {
    context.mock.method(console, "error", () => {});
    isFull = true;

    const page = await openPage();
    page.setSavedSignature(signature);
    assert.deepEqual(page.getSavedSignature(), signature);
});

test("a signature can't be larger than what the server accepts", async () => {
    const { isSignatureTooDetailed } = await openPage();

    assert.ok(!isSignatureTooDetailed(signature));
    assert.ok(isSignatureTooDetailed({ ...signature, imageBase64: "a".repeat(MAX_SIGNATURE_IMAGE_LENGTH + 1) }));
    assert.ok(isSignatureTooDetailed({ ...signature, canvasPath: Array(MAX_SIGNATURE_PATHS + 1).fill(stroke) }));
});
