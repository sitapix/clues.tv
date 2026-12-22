// what's left of a type once it's been sent as JSON: all of the data, but none of the methods
export type Serialized<T> = T extends (infer Item)[]
    ? Serialized<Item>[]
    : T extends object
      ? { [K in keyof T as T[K] extends (...args: never[]) => unknown ? never : K]: Serialized<T[K]> }
      : T;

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
