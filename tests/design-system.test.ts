import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

// see documentation/design-system.md. the TV isn't here, because its board copies the proportions of a real one
const STYLE_PATH = "client/src/style/components";
const STYLE_SHEETS = [
    "HostMenu",
    "LoadingLights",
    "MenuPanel_Help",
    "PhoneLobby",
    "PlayerBuzzer",
    "PlayerClueSelection",
    "PlayerLayout",
    "PlayerScoreboard",
    "PlayerScoreTiles",
    "PlayerWager"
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
const TV_COMPONENTS = ["Background.tsx", "MenuPanel_Debug.tsx", "CoverScreen.tsx", "Timer.tsx"];

const SIZE_PROPERTY =
    /^(--[\w-]+|(row-|column-)?gap|padding[\w-]*|margin[\w-]*|(min-|max-)?(height|width)|inset[\w-]*|border[\w-]*|outline[\w-]*|box-shadow|font-size|line-height)$/;
const SIZE_PROP =
    /\b((?:row|column)?[gG]ap|spacing|padding\w*|margin\w*|(?:min|max)?[hH]eight|(?:min|max)?[wW]idth|fontSize|lineHeight|borderRadius)=\{("[^"]*"|[\d.]+)\}/g;

// a color that isn't in tokens.css wouldn't change along with the rest of them. black and white are always the same, so those can go anywhere
const COLOR = /#[\da-f]{3,8}\b|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;
// every other color in here is part of the rainbow, which has a list of its own
const RAINBOW_STYLE_SHEET = "client/src/style/anim.css";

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

const COLOR_HELP =
    '\nuse one of the colors in client/src/style/tokens.css, or say why it can\'t in a comment that starts with "one-off:" (see documentation/design-system.md)\n';

test("every color comes from the design system", () => {
    const styleSheetProblems = [...ALL_STYLE_SHEETS, "client/src/style/high-contrast.css"]
        .filter(path => path !== RAINBOW_STYLE_SHEET)
        .flatMap(path => getStyleSheetProblems(path, (_property, value) => COLOR.test(value)));

    const componentProblems = [...COMPONENT_PATHS, "client/src/components/host"].flatMap(path =>
        readdirSync(path)
            .filter(name => name.endsWith(".tsx"))
            .flatMap(name => {
                const lines = readFileSync(`${path}/${name}`, "utf8").split("\n");
                return lines.flatMap((line, i) => (COLOR.test(line) && !lines[i - 1]?.includes(ONE_OFF) ? [`${path}/${name}:${i + 1} ${line.trim()}`] : []));
            })
    );

    assert.deepEqual([...styleSheetProblems, ...componentProblems], [], COLOR_HELP);
});

test("the page is already the right color while it's loading", () => {
    const page = readFileSync("client/index.html", "utf8");
    const themes = readFileSync("client/src/misc/background-theme.ts", "utf8");

    const getPageColors = (name: string) =>
        [...(page.match(new RegExp(`${name} = {(.*)}`))?.[1] ?? "").matchAll(/(\w+): "(#\w+)"/g)].map(match => match.slice(1));
    const getThemeColors = (name: string) =>
        [
            ...(themes.match(new RegExp(`const ${name}:[^=]*= {([\\s\\S]*?)\\n};`))?.[1] ?? "").matchAll(
                /BackgroundTheme\.(\w+)\]: { backgroundColor: "(#\w+)"/g
            )
        ].map(([, theme = "", color]) => [theme.toLowerCase(), color]);

    assert.equal(getThemeColors("PHONE_BACKGROUND_THEME_COLORS").length, 4);
    assert.deepEqual(getPageColors("PHONE_COLORS"), getThemeColors("PHONE_BACKGROUND_THEME_COLORS"));
    assert.deepEqual(getPageColors("BIG_SCREEN_COLORS"), getThemeColors("BACKGROUND_THEME_COLORS"));

    // an installed app shows this before it has even opened the page
    const manifest = JSON.parse(readFileSync("client/public/site.webmanifest", "utf8"));
    const phoneBlue = Object.fromEntries(getThemeColors("PHONE_BACKGROUND_THEME_COLORS")).blue;
    assert.deepEqual([manifest.background_color, manifest.theme_color], [phoneBlue, phoneBlue]);
});

test("anything that's in front of the whole screen has a layer", () => {
    // the parts of one thing can still go in front of each other
    const isProblem = (property: string, value: string) => property === "z-index" && !/^(-1|1|2|var\(--layer-[\w-]+\))$/.test(value);
    assert.deepEqual(
        ALL_STYLE_SHEETS.flatMap(path => getStyleSheetProblems(path, isProblem)),
        [],
        "\nuse one of the layers in client/src/style/tokens.css (see documentation/design-system.md)\n"
    );
});

test("nothing in the design system is left over", () => {
    const tokens = new Set(readFileSync("client/src/style/tokens.css", "utf8").match(/--[\w-]+(?=:)/g));
    const code = readdirSync("client/src", { recursive: true, encoding: "utf8" })
        .filter(name => /\.(css|tsx?)$/.test(name))
        .map(name => readFileSync(`client/src/${name}`, "utf8"))
        .join("\n");

    assert.ok(tokens.size > 0);
    assert.deepEqual(
        [...tokens].filter(name => !new RegExp(`var\\(${name}\\b(?!-)`).test(code)),
        []
    );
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
