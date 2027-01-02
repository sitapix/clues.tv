import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const previous = "00000000-0000-4000-8000-000000000001";
const current = "00000000-0000-4000-8000-000000000002";
const unpublished = "00000000-0000-4000-8000-000000000003";

// nothing reaches cloudflare. let the pinned cli itself tell us exactly what the last step would have sent
function preview(...args: string[]) {
    const dir = mkdtempSync(path.join(tmpdir(), "clues-deploy-"));
    try {
        writeFileSync(
            path.join(dir, "npx"),
            `#!/usr/bin/env bash
set -euo pipefail
case "$*" in
    "cf workers versions create --prebuilt --tag v1") echo "uploaded" >&2 ;;
    "cf workers versions list --worker example-offline --per-page 100")
        echo '[{"number":2,"id":"${current}","annotations":{"workers/tag":"v1"}},{"number":1,"id":"${previous}","annotations":{"workers/tag":"v1"}},{"id":"${unpublished}"}]' ;;
    "cf workers deployments list --worker example-offline --per-page 100")
        echo '{"deployments":[{"versions":[{"version_id":"${previous}","percentage":100}]}]}' ;;
    "cf workers deployments create --worker example-offline "*)
        shift
        exec "$PWD/node_modules/.bin/cf" "$@" --dry-run ;;
    *) exit 1 ;;
esac
`,
            { mode: 0o700 }
        );

        return spawnSync("bash", ["tools/deploy-version.sh", "example-offline", ...args], {
            encoding: "utf8",
            env: { PATH: `${dir}:${process.env.PATH}`, HOME: dir, CF_SEND_TELEMETRY: "false", CLOUDFLARE_ACCOUNT_ID: "0".repeat(32) }
        });
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

test("a routine update defers active rooms and an urgent repair can skip the delay", () => {
    for (const restore of [false, true]) {
        const result = restore ? preview("--restore", previous, "immediate") : preview("v1");
        assert.equal(result.status, 0, result.stderr);
        assert.equal(result.stderr.includes("uploaded"), !restore);
        assert.ok(result.stderr.includes(previous));
        assert.deepEqual(JSON.parse(result.stdout).body, {
            code_update_strategy: restore ? { mode: "immediate" } : { mode: "deferred", max_delay: 7200 },
            strategy: "percentage",
            versions: [{ version_id: restore ? previous : current, percentage: 100 }]
        });
    }
});

test("unknown modes and versions that never served this worker can't ship", () => {
    for (const args of [
        ["v1", "typo"],
        ["--restore", unpublished],
        ["--restore", "missing"]
    ]) {
        const result = preview(...args);
        assert.notEqual(result.status, 0);
        assert.doesNotMatch(result.stderr, /uploaded/);
        assert.equal(result.stdout, "");
    }
});
