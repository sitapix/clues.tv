import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const previous = "00000000-0000-4000-8000-000000000001";
const current = "00000000-0000-4000-8000-000000000002";
const unpublished = "00000000-0000-4000-8000-000000000003";
const unused = "00000000-0000-4000-8000-000000000004";
const expired = "00000000-0000-4000-8000-000000000005";

// nothing reaches cloudflare. let the pinned cli itself tell us exactly what the last step would have sent
function preview(...args: string[]) {
    const dir = mkdtempSync(path.join(tmpdir(), "clues-deploy-"));
    try {
        writeFileSync(
            path.join(dir, "npx"),
            `#!/usr/bin/env bash
set -euo pipefail
case "$*" in
    "cf workers versions create --prebuilt --worker example-offline --tag v1") echo "uploaded" >&2 ;;
    "cf workers versions list --worker example-offline --per-page 100")
        echo '[{"number":2,"id":"${current}","annotations":{"workers/tag":"v1"}},{"number":1,"id":"${previous}","annotations":{"workers/tag":"v1"}},{"id":"${unpublished}"},{"id":"${unused}"}]' ;;
    "cf workers deployments list --worker example-offline --per-page 100")
        echo '{"deployments":[{"versions":[{"version_id":"${previous}","percentage":100},{"version_id":"${unused}","percentage":0}]},{"versions":[{"version_id":"${expired}","percentage":100}]}]}' ;;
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

for (const restore of [false, true]) {
    test(`a ${restore ? "restore" : "release"} defers active rooms unless the update is urgent`, () => {
        for (const immediate of [false, true]) {
            const args = restore ? ["--restore", previous] : ["v1"];
            const result = preview(...args, ...(immediate ? ["immediate"] : []));
            assert.equal(result.status, 0, result.stderr);
            assert.equal(result.stderr.includes("uploaded"), !restore);
            assert.ok(result.stderr.includes(previous));
            assert.deepEqual(JSON.parse(result.stdout).body, {
                code_update_strategy: immediate ? { mode: "immediate" } : { mode: "deferred", max_delay: 7200 },
                strategy: "percentage",
                versions: [{ version_id: restore ? previous : current, percentage: 100 }]
            });
        }
    });
}

test("unknown modes and versions that never served this worker can't ship", () => {
    for (const args of [
        ["v1", "typo"],
        ["--restore", previous, "typo"],
        ["--restore", unpublished],
        ["--restore", unused],
        ["--restore", expired],
        ["--restore", "missing"]
    ]) {
        const result = preview(...args);
        assert.notEqual(result.status, 0);
        assert.doesNotMatch(result.stderr, /uploaded/);
        assert.equal(result.stdout, "");
    }
});
