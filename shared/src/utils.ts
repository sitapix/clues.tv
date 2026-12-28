// what's left of a type once it's been sent as JSON: all of the data, but none of the methods
export type Serialized<T> = T extends (infer Item)[]
    ? Serialized<Item>[]
    : T extends object
      ? { [K in keyof T as T[K] extends (...args: never[]) => unknown ? never : K]: Serialized<T[K]> }
      : T;

const ROMAN_DIGITS: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };

// the caller decides whether it's a numeral or just letters, like the IV in "an IV drip"
export function parseRomanNumeral(numeral: string) {
    const values = Array.from(numeral.toUpperCase(), digit => ROMAN_DIGITS[digit] ?? 0);
    return values.reduce((total, value, i) => total + (value < (values[i + 1] ?? 0) ? -value : value), 0);
}

export function getOrdinalSuffix(number: string) {
    return /1[123]$/.test(number) ? "th" : ({ "1": "st", "2": "nd", "3": "rd" }[number.at(-1) ?? ""] ?? "th");
}

export function getRandomNum(maxValue: number) {
    return Math.floor(Math.random() * maxValue);
}

export function getRandomChoice<Type>(a: readonly Type[]): Type {
    if (!a.length) {
        throw new Error("getRandomChoice: empty input");
    }

    return a[Math.floor(Math.random() * a.length)] as Type;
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
    return a[index] as Type;
}

export function getWeightedRandomNum<Key extends number>(distribution: Readonly<Record<Key, number>>): Key {
    return parseInt(getWeightedRandomKey(distribution), 10) as Key;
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

// our enums are plain objects: { Name: value } as const
type Enum = Readonly<Record<string, string | number>>;

export function getEnumValues<E extends Enum>(e: E): E[keyof E][] {
    return Object.values(e) as E[keyof E][];
}

// what a value is called in our code, for anything that a person is going to read
export function getEnumName<E extends Enum>(e: E, value: E[keyof E]): string {
    return Object.keys(e).find(name => e[name] === value) ?? `${value}`;
}

function pad(n: number, length: number = 2) {
    return `${n}`.padStart(length, "0").slice(-length);
}

// for anything that says it's one of an enum's values, but can't be trusted
export function isEnumValue<E extends Enum>(e: E, value: unknown): value is E[keyof E] {
    return Object.values<unknown>(e).includes(value);
}

export function getTimeStamp() {
    const d = new Date();

    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}:${pad(d.getMilliseconds())}`;
}
