import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

import { convertWorkflowTemplate, NoOperationTraceWriter, parseWorkflow } from "@actions/workflow-parser";

const directory = ".github/workflows";
const read = (name: string) => ({ name, content: readFileSync(name, "utf8") });

// include the called workflows so a change to their inputs gets checked too
async function workflow(name: string) {
    const { context, value } = parseWorkflow(read(`${directory}/${name}`), new NoOperationTraceWriter());
    assert.ok(value);
    const result = await convertWorkflowTemplate(context, value, { getFileContent: async ref => read(ref.path) }, { fetchReusableWorkflowDepth: 1 });
    assert.deepEqual(result.errors ?? [], []);
    return result;
}

for (const name of readdirSync(directory).filter(file => /\.ya?ml$/.test(file))) {
    test(`github can parse ${name}`, async () => {
        await workflow(name);
    });
}

test("the production queue and release tag check apply to restores too", async () => {
    for (const name of ["release.yml", "restore.yml"]) {
        const { jobs, concurrency } = await workflow(name);
        const queue = concurrency.assertMapping("production queue");
        assert.equal(queue.find("group")?.toString(), "production");
        assert.equal(queue.find("queue")?.toString(), "max");

        const check = jobs.find(job => job.type === "reusableWorkflowJob" && job.ref.value === "./.github/workflows/check-release.yml");
        const deploy = jobs.find(job => job.type === "job" && job.environment?.toString() === "production");
        assert.ok(check && deploy);
        // a condition that only allows main would skip every ref allowed by the environment
        assert.equal(deploy.if.expression, "success()");
        const dependencies = jobs.filter(job => deploy.needs?.some(id => id.value === job.id.value));
        assert.ok(dependencies.some(job => job === check || job.needs?.some(id => id.value === check.id.value)));
    }
});

test("only release tags can request approval, even when a branch looks like a version", async () => {
    const { jobs } = await workflow("check-release.yml");
    const job = jobs[0];
    assert.ok(job.type === "job");
    const validate = job.steps.find(step => step.id === "validate");
    assert.ok(validate && "run" in validate);
    const check = (ref: string, version = "") => spawnSync("bash", ["-ec", validate.run.toString()], { env: { GITHUB_REF: ref, VERSION: version } }).status;

    const tag = "refs/tags/v1.2.3";
    assert.equal(check(tag), 0);
    assert.equal(check(tag, "00000000-0000-4000-8000-000000000001"), 0);
    assert.equal(check("refs/heads/main"), 1);
    assert.equal(check("refs/heads/v1.2.3"), 1);
    assert.equal(check("refs/tags/v1"), 1);
    assert.equal(check(tag, "v1.0.0"), 1);
});
