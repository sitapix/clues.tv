import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

// "prepare 1.2.0" gives everything a new version, and moves the unreleased patch notes into it
// "notes v1.2.0" prints the patch notes of the version that we're on, and fails if that's a different one
//
// workflows run this without installing anything, so it can only use what comes with node

const ROOT = path.resolve(import.meta.dirname, "..");
const PATCH_NOTES = path.join(ROOT, "documentation/patch-notes.md");
const UNRELEASED = "## _Unreleased_";

const PACKAGES = ["package.json", "client/package.json", "shared/package.json"];
const LOCKFILES = ["package-lock.json", "client/package-lock.json"];
// the packages in a lockfile that are ours
const OWN_PACKAGES = ["", "shared", "../shared"];

interface Package {
    version?: string;
}

function readJSON<T>(file: string): T {
    return JSON.parse(readFileSync(path.join(ROOT, file), "utf8"));
}

function writeJSON(file: string, content: unknown) {
    writeFileSync(path.join(ROOT, file), `${JSON.stringify(content, null, 4)}\n`);
}

function getNotes(heading: string) {
    const [, afterHeading] = `\n${readFileSync(PATCH_NOTES, "utf8")}`.split(`\n${heading}\n`);
    return afterHeading
        ?.split(/^## /m)[0]
        ?.trim()
        .replace(/\n+---$/, "");
}

function prepare(version: string) {
    if (!getNotes(UNRELEASED)) {
        throw new Error("there's nothing in the unreleased patch notes");
    }

    for (const file of PACKAGES) {
        writeJSON(file, { ...readJSON<Package>(file), version });
    }

    for (const file of LOCKFILES) {
        const lockfile = readJSON<Package & { packages: Record<string, Package> }>(file);
        lockfile.version = version;

        for (const name of OWN_PACKAGES) {
            const ownPackage = lockfile.packages[name];
            if (ownPackage?.version) {
                ownPackage.version = version;
            }
        }

        writeJSON(file, lockfile);
    }

    writeFileSync(PATCH_NOTES, readFileSync(PATCH_NOTES, "utf8").replace(UNRELEASED, `${UNRELEASED}\n\n## _Version ${version}_`));
}

function printNotes(version: string) {
    for (const file of PACKAGES) {
        const packageVersion = readJSON<Package>(file).version;
        if (packageVersion !== version) {
            throw new Error(`${file} is version ${packageVersion}, not ${version}`);
        }
    }

    const notes = getNotes(`## _Version ${version}_`);
    if (!notes) {
        throw new Error(`there aren't any patch notes for version ${version}`);
    }

    console.log(notes);
}

const [command, tag = ""] = process.argv.slice(2);
const version = tag.replace(/^v/, "");

if (!/^\d+\.\d+\.\d+$/.test(version) || (command !== "prepare" && command !== "notes")) {
    console.error("usage: node tools/release.ts prepare|notes 1.2.0");
    process.exit(1);
}

if (command === "prepare") {
    prepare(version);
} else {
    printNotes(version);
}
