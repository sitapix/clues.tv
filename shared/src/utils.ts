// what's left of a type once it's been sent as JSON: all of the data, but none of the methods
export type Serialized<T> =
    T extends (infer Item)[] ? Serialized<Item>[] :
    T extends object ? { [K in keyof T as T[K] extends (...args: never[]) => unknown ? never : K]: Serialized<T[K]> } :
    T;


export function getRandomNum(maxValue: number) {
    return Math.floor(Math.random() * maxValue);
}

export function getRandomChoice<Type>(a: readonly Type[]): Type {
    if (!a.length) {
        throw new Error("getRandomChoice: empty input");
    }

    return a[Math.floor(Math.random() * a.length)]!;
}

const lastChoiceIndices = new WeakMap<readonly unknown[], number>();

export function getRandomChoiceNoRepeat<Type>(a: readonly Type[]): Type {
    if (!a.length) {
        throw new Error("getRandomChoiceNoRepeat: empty input");
    }

    const lastIndex = lastChoiceIndices.get(a);

    let index = Math.floor(Math.random() * a.length);
    if (a.length > 1 && lastIndex !== undefined) {
        index = Math.floor(Math.random() * (a.length - 1));
        if (index >= lastIndex) {
            index++;
        }
    }

    lastChoiceIndices.set(a, index);
    return a[index]!;
}

export function getWeightedRandomNum<Key extends number>(distribution: Readonly<Record<Key, number>>): Key {
    return parseInt(getWeightedRandomKey(distribution)) as Key;
}

export function getWeightedRandomKey(distribution: Readonly<Record<string, number>>): string {
    // ignore entries that can't be picked, so rounding error can never land us on one of them
    const entries = Object.entries(distribution).filter(([_, weight]) => weight > 0);
    const lastEntry = entries.at(-1);

    if (!lastEntry) {
        throw new Error("getWeightedRandomKey: no valid output");
    }

    let remaining = Math.random() * entries.reduce((total, [_, weight]) => total + weight, 0);

    for (const [key, weight] of entries) {
        remaining -= weight;

        if (remaining < 0) {
            return key;
        }
    }

    return lastEntry[0];
}

// numeric enums also map each value back to its name, so leave those out
export function getEnumValues<Value extends number>(e: Readonly<Record<string, Value | string>>): Value[] {
    return Object.values(e).filter((value): value is Value => typeof value === "number");
}

export function getEnumSize(e: Readonly<Record<string, number | string>>) {
    return getEnumValues(e).length;
}

function pad(n: number, length: number = 2) {
    return `${n}`.padStart(length, "0").slice(-length);
}

// for anything that says it's one of an enum's values, but can't be trusted
export function isEnumValue<Enum extends Readonly<Record<string, string | number>>>(e: Enum, value: unknown): value is Enum[keyof Enum] {
    // a numeric enum also has all of its own names in here. it's the only kind that has a number for each of them
    const isName = (typeof value === "string") && (typeof e[value] === "number");
    return !isName && Object.values<unknown>(e).includes(value);
}

export function getDateStamp() {
    const d = new Date();

    return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function getTimeStamp() {
    const d = new Date();

    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}:${pad(d.getMilliseconds())}`;
}

export function getOrdinalString(n: number) {
    const ones = n % 10;
    const tens = n % 100;

    if (ones === 1 && tens !== 11) return `${n}st`;
    if (ones === 2 && tens !== 12) return `${n}nd`;
    if (ones === 3 && tens !== 13) return `${n}rd`;
    
    return `${n}th`;
}