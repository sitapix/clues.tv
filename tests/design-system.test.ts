import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

// see documentation/design-system.md. the TV isn't here, because its board copies the proportions of a real one
const STYLE_PATH = "client/src/style/components";
const STYLE_SHEETS = [
    "HostMenu",
    "MenuPanel_Help",
    "PhoneLobby",
    "PlayerBuzzer",
    "PlayerClueSelection",
    "PlayerLayout",
    "PlayerScoreboard",
    "PlayerScoreTiles"
];
// corners, shadows and speeds are the same everywhere, even on the TV
const ALL_STYLE_SHEETS = [
    "client/src/style/anim.css",
    "client/src/style/index.css",
    ...readdirSync(STYLE_PATH)
        .filter(name => name.endsWith(".css"))
        .map(name => `${STYLE_PATH}/${name}`)
];

const COMPONENT_PATHS = ["client/src/components/player", "client/src/components/common"];

// some of these are on the TV as well, where there's a lot more room
const TV_COMPONENTS = ["Background.tsx", "MenuPanel_Debug.tsx", "PauseScreen.tsx", "Timer.tsx"];

const SIZE_PROPERTY =
    /^(--[\w-]+|(row-|column-)?gap|padding[\w-]*|margin[\w-]*|(min-|max-)?(height|width)|inset[\w-]*|border[\w-]*|outline[\w-]*|box-shadow|font-size|line-height)$/;
const SIZE_PROP =
    /\b((?:row|column)?[gG]ap|spacing|padding\w*|margin\w*|(?:min|max)?[hH]eight|(?:min|max)?[wW]idth|fontSize|lineHeight|borderRadius)=\{("[^"]*"|[\d.]+)\}/g;

const ONE_OFF = "one-off:";

// this is only about sizes that someone picked. a line between two rows is always 1px, and 1em of text is however large it already was
function hasOwnSize(property: string, value: string) {
    let rest = value;
    while (/var\([^()]*\)/.test(rest)) {
        rest = rest.replace(/var\([^()]*\)/g, "");
    }

    if (property === "line-height" || property === "lineHeight") {
        return /\d/.test(rest);
    }

    const sizes = rest.match(/\d*\.?\d+(em|rem|px)\b/g) ?? [];
    return sizes.some(size => parseFloat(size) !== 0 && size !== "1px" && !(size === "1em" && /^font-?size$/i.test(property)));
}

function getLine(text: string, index: number) {
    return text.slice(0, index).split("\n").length;
}

// "0s" and a percentage aren't a speed that someone picked
function hasOwnSpeed(value: string) {
    return /(^|[\s,(])\d*\.?\d*[1-9]\d*m?s\b/.test(value) || /cubic-bezier|\bease(-in|-out)?\b(?!\))|\blinear\b/.test(value.replace(/var\([^()]*\)/g, ""));
}

const isShared = (property: string, value: string) =>
    /^(animation|transition)/.test(property) ? hasOwnSpeed(value) : /^(border[\w-]*radius|box-shadow)$/.test(property) && hasOwnSize(property, value);

function getStyleSheetProblems(path: string, isProblem = (property: string, value: string) => SIZE_PROPERTY.test(property) && hasOwnSize(property, value)) {
    const text = readFileSync(path, "utf8");
    const problems: string[] = [];

    // a comment only excuses whatever is right after it
    let isOneOff = false;
    for (const match of text.matchAll(/\/\*([\s\S]*?)\*\/|([\w-]+):\s*([^;{}]+);/g)) {
        const [, comment, property, value] = match;

        if (comment !== undefined) {
            isOneOff = comment.includes(ONE_OFF);
            continue;
        }

        if (property && value && !isOneOff && isProblem(property, value)) {
            problems.push(`${path}:${getLine(text, match.index)} ${property}: ${value}`);
        }

        isOneOff = false;
    }

    return problems;
}

function getComponentProblems(path: string) {
    const text = readFileSync(path, "utf8");
    const lines = text.split("\n");

    return [...text.matchAll(SIZE_PROP)].flatMap(match => {
        const [, prop = "", quotedValue = ""] = match;
        const line = getLine(text, match.index);
        const isOneOff = lines[line - 2]?.includes(ONE_OFF);

        return !isOneOff && hasOwnSize(prop, quotedValue.replaceAll('"', "")) ? [`${path}:${line} ${prop}: ${quotedValue}`] : [];
    });
}

const HELP =
    '\nuse one of the sizes in client/src/style/tokens.css, or say why it can\'t in a comment that starts with "one-off:" (see documentation/design-system.md)\n';

test("every size on a phone comes from the design system", () => {
    const problems = STYLE_SHEETS.flatMap(name => getStyleSheetProblems(`${STYLE_PATH}/${name}.css`));
    assert.deepEqual(problems, [], HELP);
});

test("everything moves at one of the same few speeds, and has the same corners and shadows", () => {
    // turning movement off isn't a speed
    const problems = ALL_STYLE_SHEETS.flatMap(path => getStyleSheetProblems(path, isShared)).filter(problem => !problem.includes("!important"));
    assert.deepEqual(problems, [], HELP);
});

test("components don't pick their own sizes", () => {
    const paths = COMPONENT_PATHS.flatMap(path =>
        readdirSync(path)
            .filter(name => name.endsWith(".tsx") && !TV_COMPONENTS.includes(name))
            .map(name => `${path}/${name}`)
    );

    assert.ok(paths.length > 0);
    assert.deepEqual(paths.flatMap(getComponentProblems), [], HELP);
});

test("everything that the design system mentions is real", () => {
    const tokens = new Set(readFileSync("client/src/style/tokens.css", "utf8").match(/--[\w-]+(?=:)/g));
    const mentioned = readFileSync("documentation/design-system.md", "utf8").match(/`--[\w-]+`/g) ?? [];

    assert.ok(mentioned.length > 0);
    assert.deepEqual(
        mentioned.map(name => name.replaceAll("`", "")).filter(name => !tokens.has(name)),
        []
    );
});
